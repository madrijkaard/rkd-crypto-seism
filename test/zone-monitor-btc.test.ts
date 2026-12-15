import { describe, it, expect } from 'vitest';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import { CandleSourceError } from '../app/candles/candle-source';
import type { Candle } from '../app/candles/candle';
import type { AppConfig } from '../app/config/app-config';
import type { Logger } from '../app/logging/logger';
import { candle } from './helpers';

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };

function cfg(symbols: string[]): AppConfig {
  return {
    exchange: 'fake', timeframe: '15m', timeframes: ['15m', '1h'], candleCount: 5,
    symbols, symbol: symbols[0], pollIntervalSeconds: 3600, dailyChangeTimeZone: '0', maxConcurrentRequests: 3,
  };
}

/** Série com o último fechamento em 105 (candle aberto). */
function rising(n: number): Candle[] {
  return Array.from({ length: n }, (_, i) => candle(i, { open: 100 + i, high: 101 + i, low: 99 + i, close: 101 + i, isClosed: i < n - 1 }));
}

/** Abertura do dia por paridade: BTCUSDT 100 (+5%), ETHUSDT 100 (+5%), SOLUSDT 84 (+25%), ETHBTC 0.05. */
const OPENS: Record<string, number> = { BTCUSDT: 100, ETHUSDT: 100, SOLUSDT: 84, ETHBTC: 0.05, XMRUSDT: 100 };

class FakeSource implements CandleSource {
  readonly exchange = 'fake';
  klineCalls: string[] = [];
  dailyCalls: string[] = [];
  priceCalls: string[][] = [];
  prices = new Map<string, number>([['ETHBTC', 0.055], ['BTCUSDT', 105]]);
  priceError: Error | undefined;
  constructor(public tradable: Set<string>) {}
  supportedTimeframes() { return ['15m', '1h']; }
  maxCandlesPerRequest() { return 1000; }
  async fetchLatest(symbol: string, _tf: string, limit: number) {
    this.klineCalls.push(symbol);
    return rising(limit);
  }
  async fetchDailyCandle(symbol: string) {
    this.dailyCalls.push(symbol);
    return { ...candle(0), open: OPENS[symbol] ?? 100, closeTime: Number.MAX_SAFE_INTEGER };
  }
  async listTradableSymbols() { return this.tradable; }
  async fetchPrices(symbols: readonly string[]) {
    this.priceCalls.push([...symbols]);
    if (this.priceError) {
      const e = this.priceError;
      this.priceError = undefined;
      throw e;
    }
    return new Map(symbols.filter((s) => this.prices.has(s)).map((s) => [s, this.prices.get(s)!] as [string, number]));
  }
}

const row = (m: ZoneMonitor, s: string) => m.getSnapshot().rows.find((r) => r.symbol === s)!;

describe('ZoneMonitor — variação vs BTC', () => {
  it('par real (ETHBTC), sintético (SOL) e BTCUSDT como referência sem valor', async () => {
    const src = new FakeSource(new Set(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'ETHBTC']));
    const m = new ZoneMonitor({ config: cfg(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XMRUSDT']), source: src, logger: silent });
    await m.start();
    const eth = row(m, 'ETHUSDT');
    expect(eth.btcChangeSource).toBe('pair');
    expect(eth.btcPair).toBe('ETHBTC');
    expect(eth.btcChangePct).toBeCloseTo(10, 8);
    const sol = row(m, 'SOLUSDT');
    expect(sol.btcChangeSource).toBe('synthetic');
    expect(sol.btcChangePct).toBeCloseTo((1.25 / 1.05 - 1) * 100, 8);
    const btc = row(m, 'BTCUSDT');
    expect(btc.btcChangeSource).toBe('reference');
    expect(btc.btcChangePct).toBeUndefined();
    const xmr = row(m, 'XMRUSDT');
    expect(xmr.status).toBe('unavailable');
    expect(xmr.btcChangePct).toBeUndefined();
    // uma única requisição de preços na carga, só com os pares reais (BTCUSDT já é monitorado)
    expect(src.priceCalls).toEqual([['ETHBTC']]);
    expect(src.klineCalls).not.toContain('ETHBTC');
    await m.pollOnce();
    await m.pollOnce();
    m.stop();
    // +1 requisição de preços por ciclo; candle diário do par só uma vez (cache do dia)
    expect(src.priceCalls).toHaveLength(3);
    expect(src.dailyCalls.filter((s) => s === 'ETHBTC')).toHaveLength(1);
  });

  it('acompanha o preço do par a cada ciclo', async () => {
    const src = new FakeSource(new Set(['BTCUSDT', 'ETHUSDT', 'ETHBTC']));
    const m = new ZoneMonitor({ config: cfg(['BTCUSDT', 'ETHUSDT']), source: src, logger: silent });
    await m.start();
    src.prices.set('ETHBTC', 0.045);
    await m.pollOnce();
    m.stop();
    expect(row(m, 'ETHUSDT').btcChangePct).toBeCloseTo(-10, 8);
  });

  it('sem BTCUSDT na lista: busca a referência à parte (candle diário + preço), sem candles do tempo gráfico', async () => {
    const src = new FakeSource(new Set(['SOLUSDT', 'BTCUSDT']));
    const m = new ZoneMonitor({ config: cfg(['SOLUSDT']), source: src, logger: silent });
    await m.start();
    m.stop();
    expect(src.klineCalls).toEqual(['SOLUSDT']);
    expect(src.dailyCalls).toContain('BTCUSDT');
    expect(src.priceCalls).toEqual([['BTCUSDT']]);
    const sol = row(m, 'SOLUSDT');
    expect(sol.btcChangeSource).toBe('synthetic');
    expect(sol.btcChangePct).toBeCloseTo((1.25 / 1.05 - 1) * 100, 8);
  });

  it('falha nos preços: usa o sintético e volta ao par real no ciclo seguinte', async () => {
    const src = new FakeSource(new Set(['BTCUSDT', 'ETHUSDT', 'ETHBTC']));
    src.priceError = new CandleSourceError('network', 'sem rede');
    const m = new ZoneMonitor({ config: cfg(['BTCUSDT', 'ETHUSDT']), source: src, logger: silent });
    await m.start();
    expect(row(m, 'ETHUSDT').btcChangeSource).toBe('synthetic');
    expect(row(m, 'ETHUSDT').btcChangePct).toBeCloseTo(0, 8);
    await m.pollOnce();
    m.stop();
    expect(row(m, 'ETHUSDT').btcChangeSource).toBe('pair');
    expect(row(m, 'ETHUSDT').btcChangePct).toBeCloseTo(10, 8);
  });

  it('429 nos preços passa pela trava de limite e é repetido', async () => {
    const src = new FakeSource(new Set(['BTCUSDT', 'ETHUSDT', 'ETHBTC']));
    src.priceError = new CandleSourceError('rate_limit', 'limite', { status: 429, retryAfterSeconds: 1 });
    const pauses: number[] = [];
    const m = new ZoneMonitor({
      config: cfg(['BTCUSDT', 'ETHUSDT']), source: src, logger: silent,
      sleep: async (ms: number) => { pauses.push(ms); },
    });
    await m.start();
    m.stop();
    expect(src.priceCalls).toHaveLength(2);
    expect(pauses.length).toBeGreaterThan(0);
    expect(row(m, 'ETHUSDT').btcChangeSource).toBe('pair');
  });
});
