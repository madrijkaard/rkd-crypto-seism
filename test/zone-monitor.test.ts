import { describe, it, expect } from 'vitest';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import { CandleSourceError } from '../app/candles/candle-source';
import type { Candle } from '../app/candles/candle';
import type { AppConfig } from '../app/config/app-config';
import type { Logger } from '../app/logging/logger';
import { runPool } from '../app/monitor/pool';
import { candle } from './helpers';

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };
const H1 = 60 * 60_000;

function cfg(over: Partial<AppConfig> = {}): AppConfig {
  const symbols = over.symbols ?? ['BTCUSDT', 'ETHUSDT', 'XMRUSDT', '币安人生USDT'];
  return {
    exchange: 'fake', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 5,
    symbols, symbol: symbols[0], pollIntervalSeconds: 3600, dailyChangeTimeZone: '0', maxConcurrentRequests: 3, ...over,
  };
}

type Handler = (symbol: string, timeframe: string, limit: number, signal?: AbortSignal) => Promise<Candle[]>;

class FakeSource implements CandleSource {
  readonly exchange = 'fake';
  calls: { symbol: string; timeframe: string; limit: number }[] = [];
  dailyCalls: string[] = [];
  inFlight = 0;
  maxInFlight = 0;
  tradable: Set<string> | Error | undefined = new Set(['BTCUSDT', 'ETHUSDT', '币安人生USDT']);
  constructor(public handler: Handler) {}
  supportedTimeframes() { return ['15m', '30m', '1h', '4h']; }
  maxCandlesPerRequest() { return 1000; }
  async fetchLatest(symbol: string, timeframe: string, limit: number, signal?: AbortSignal) {
    this.calls.push({ symbol, timeframe, limit });
    this.inFlight++;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    try {
      return await this.handler(symbol, timeframe, limit, signal);
    } finally {
      this.inFlight--;
    }
  }
  async fetchDailyCandle(symbol: string) {
    this.dailyCalls.push(symbol);
    return { ...candle(0), open: 100, closeTime: Number.MAX_SAFE_INTEGER };
  }
  async listTradableSymbols() {
    if (this.tradable instanceof Error) throw this.tradable;
    return this.tradable ?? new Set<string>();
  }
}

/** Série de n candles com closes crescentes 101..(100+n) e o último aberto. */
function rising(n: number, from = 0, step?: number): Candle[] {
  return Array.from({ length: n }, (_, i) => candle(from + i, { open: 100 + from + i, high: 101 + from + i, low: 99 + from + i, close: 101 + from + i, isClosed: i < n - 1 }, step));
}

const sleep0 = async () => {};

describe('ZoneMonitor — carga inicial', () => {
  it('carrega todas as paridades, marca indisponíveis pela lista da exchange e conta o progresso', async () => {
    const src = new FakeSource(async (_s, _t, limit) => rising(limit));
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    const progress: number[] = [];
    m.onChange(() => progress.push(m.getSnapshot().progress.done));
    await m.start();
    const snap = m.getSnapshot();
    m.stop();
    expect(snap.loading).toBe(false);
    expect(snap.progress).toEqual({ done: 4, total: 4 });
    expect(Math.max(...progress)).toBe(4);
    expect(snap.rows.map((r) => [r.symbol, r.status])).toEqual([
      ['BTCUSDT', 'ok'], ['ETHUSDT', 'ok'], ['XMRUSDT', 'unavailable'], ['币安人生USDT', 'ok'],
    ]);
    expect(src.calls.some((c) => c.symbol === 'XMRUSDT')).toBe(false);
    expect(src.calls.every((c) => c.limit === 5 && c.timeframe === '15m')).toBe(true);
    const btc = snap.rows[0];
    expect(btc.zone).toBe(8); // subindo: preço atual na máxima
    expect(btc.lastExtreme).toBe('top');
    expect(btc.candlesSinceExtreme).toBe(0);
    expect(btc.sinceExtremePct).toBe(20); // (0+1)/5
    expect(btc.path).toEqual([8]);
    expect(btc.dailyChangePct).toBeCloseTo(5, 9); // close 105 vs abertura do dia 100
  });

  it('sem lista da exchange, HTTP 400 "Invalid symbol" marca a paridade como indisponível', async () => {
    const src = new FakeSource(async (s, _t, limit) => {
      if (s === 'XMRUSDT') throw new CandleSourceError('invalid_symbol', 'Invalid symbol', { status: 400 });
      return rising(limit);
    });
    src.tradable = new Error('exchangeInfo fora do ar');
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    const snap = m.getSnapshot();
    m.stop();
    expect(snap.rows.find((r) => r.symbol === 'XMRUSDT')!.status).toBe('unavailable');
    expect(snap.progress.done).toBe(4);
  });

  it('erro de rede marca erro, conta no progresso e é tentado de novo no ciclo seguinte', async () => {
    let fail = true;
    const src = new FakeSource(async (s, _t, limit) => {
      if (s === 'ETHUSDT' && fail) throw new CandleSourceError('network', 'sem rede');
      return rising(limit);
    });
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    expect(m.getSnapshot().rows[1].status).toBe('error');
    expect(m.getSnapshot().progress.done).toBe(4);
    fail = false;
    await m.pollOnce();
    expect(m.getSnapshot().rows[1].status).toBe('ok');
    m.stop();
  });

  it('respeita o limite de requisições simultâneas', async () => {
    const symbols = Array.from({ length: 20 }, (_, i) => 'S' + i + 'USDT');
    const src = new FakeSource(async (_s, _t, limit) => {
      await new Promise((r) => setTimeout(r, 2));
      return rising(limit);
    });
    src.tradable = new Set(symbols);
    const m = new ZoneMonitor({ config: cfg({ symbols, maxConcurrentRequests: 4 }), source: src, logger: silent });
    await m.start();
    m.stop();
    expect(src.maxInFlight).toBeLessThanOrEqual(4);
    expect(m.getSnapshot().progress.done).toBe(20);
  });
});

describe('ZoneMonitor — atualização periódica', () => {
  it('atualiza o candle aberto e, na virada, entra o novo e sai o mais antigo (sempre candleCount)', async () => {
    let phase = 0;
    const src = new FakeSource(async (_s, _t, limit) => {
      if (limit === 5) return rising(5);
      if (phase === 0) return [candle(3, { isClosed: true }), candle(4, { open: 104, high: 120, low: 103, close: 119, isClosed: false })];
      return [candle(4, { open: 104, high: 120, low: 103, close: 110, isClosed: true }), candle(5, { open: 110, high: 111, low: 90, close: 91, isClosed: false })];
    });
    const m = new ZoneMonitor({ config: cfg({ symbols: ['BTCUSDT'] }), source: src, logger: silent });
    src.tradable = new Set(['BTCUSDT']);
    await m.start();
    await m.pollOnce();
    let w = m.windowOf('BTCUSDT')!;
    expect(w).toHaveLength(5);
    expect(w[4].close).toBe(119);
    expect(m.getSnapshot().rows[0].price).toBe(119);
    phase = 1;
    await m.pollOnce();
    w = m.windowOf('BTCUSDT')!;
    expect(w).toHaveLength(5);
    expect(w[0].openTime).toBe(candle(1).openTime);
    expect(w[4].openTime).toBe(candle(5).openTime);
    const row = m.getSnapshot().rows[0];
    expect(row.lastExtreme).toBe('bottom'); // nova mínima 90 no candle atual
    expect(row.zone).toBe(1);
    expect(row.candlesSinceExtreme).toBe(0);
    expect(src.calls.filter((c) => c.limit === 2)).toHaveLength(2);
    m.stop();
  });

  it('buraco na sequência refaz a carga da paridade', async () => {
    let loads = 0;
    const src = new FakeSource(async (_s, _t, limit) => {
      if (limit === 5) { loads++; return loads === 1 ? rising(5) : rising(5, 10); }
      return [candle(9, { isClosed: false })]; // pula do 4 para o 9
    });
    src.tradable = new Set(['BTCUSDT']);
    const m = new ZoneMonitor({ config: cfg({ symbols: ['BTCUSDT'] }), source: src, logger: silent });
    await m.start();
    await m.pollOnce();
    expect(loads).toBe(2);
    expect(m.windowOf('BTCUSDT')![0].openTime).toBe(candle(10).openTime);
    m.stop();
  });

  it('não sobrepõe ciclos', async () => {
    let release!: () => void;
    const src = new FakeSource(async (_s, _t, limit) => {
      if (limit === 2) await new Promise<void>((r) => (release = r));
      return limit === 5 ? rising(5) : [candle(4, { isClosed: false })];
    });
    src.tradable = new Set(['BTCUSDT']);
    const m = new ZoneMonitor({ config: cfg({ symbols: ['BTCUSDT'] }), source: src, logger: silent });
    await m.start();
    const first = m.pollOnce();
    await new Promise((r) => setTimeout(r, 5));
    await m.pollOnce(); // ignorado
    release();
    await first;
    expect(src.calls.filter((c) => c.limit === 2)).toHaveLength(1);
    m.stop();
  });
});

describe('ZoneMonitor — limite de requisições', () => {
  it('HTTP 429 pausa todas as requisições pelo Retry-After e repete', async () => {
    let n = 0;
    const slept: number[] = [];
    let clock = 1_000_000;
    const src = new FakeSource(async (_s, _t, limit) => {
      n++;
      if (n === 1) throw new CandleSourceError('rate_limit', '429', { status: 429, retryAfterSeconds: 7 });
      return rising(limit);
    });
    src.tradable = new Set(['BTCUSDT']);
    const m = new ZoneMonitor({
      config: cfg({ symbols: ['BTCUSDT'] }), source: src, logger: silent, now: () => clock,
      sleep: async (ms) => { slept.push(ms); clock += ms; },
    });
    await m.start();
    m.stop();
    expect(slept).toEqual([7000]);
    expect(m.getSnapshot().rows[0].status).toBe('ok');
  });

  it('desiste após as tentativas e marca erro', async () => {
    const src = new FakeSource(async () => { throw new CandleSourceError('banned', '418', { status: 418 }); });
    src.tradable = new Set(['BTCUSDT']);
    let clock = 0;
    const m = new ZoneMonitor({ config: cfg({ symbols: ['BTCUSDT'] }), source: src, logger: silent, now: () => clock, sleep: async (ms) => { clock += ms; } });
    await m.start();
    m.stop();
    expect(src.calls).toHaveLength(3);
    expect(m.getSnapshot().rows[0].status).toBe('error');
  });
});

describe('ZoneMonitor — troca de tempo gráfico', () => {
  it('cancela a carga em andamento e recarrega todas as paridades no novo tempo gráfico', async () => {
    const aborted: string[] = [];
    const src = new FakeSource((s, tf, limit, signal) => {
      if (tf === '15m') {
        return new Promise<Candle[]>((_res, rej) => {
          signal?.addEventListener('abort', () => { aborted.push(s); rej(new CandleSourceError('aborted', 'cancelada')); });
        });
      }
      return Promise.resolve(rising(limit, 0, H1));
    });
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    const first = m.start();
    await new Promise((r) => setTimeout(r, 5));
    expect(m.isLoading()).toBe(true);
    await m.setTimeframe('1h');
    await first;
    const snap = m.getSnapshot();
    m.stop();
    expect(aborted.length).toBeGreaterThan(0);
    expect(snap.timeframe).toBe('1h');
    expect(snap.loading).toBe(false);
    expect(snap.progress).toEqual({ done: 4, total: 4 });
    expect(snap.rows.filter((r) => r.status === 'ok')).toHaveLength(3);
    expect(m.windowOf('BTCUSDT')![1].openTime - m.windowOf('BTCUSDT')![0].openTime).toBe(H1);
    // o candle diário não depende do tempo gráfico: não é buscado de novo
    expect(src.dailyCalls.filter((s) => s === 'BTCUSDT')).toHaveLength(1);
  });

  it('rejeita tempo gráfico fora da lista configurada', async () => {
    const m = new ZoneMonitor({ config: cfg(), source: new FakeSource(async () => []), logger: silent });
    await expect(m.setTimeframe('1d')).rejects.toThrow(/não está entre/);
  });
});

describe('runPool', () => {
  it('processa todos os itens com concorrência limitada, mesmo com erros', async () => {
    let inFlight = 0;
    let max = 0;
    const seen: number[] = [];
    await runPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      seen.push(n);
      if (n === 3) throw new Error('x');
    });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(max).toBe(3);
  });
});
void sleep0;
