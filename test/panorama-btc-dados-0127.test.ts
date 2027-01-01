import { describe, it, expect } from 'vitest';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import { CandleSourceError } from '../app/candles/candle-source';
import type { Candle } from '../app/candles/candle';
import type { AppConfig } from '../app/config/app-config';
import type { Logger } from '../app/logging/logger';
import { analyzeZones } from '../app/zones/zones';
import { zoneBodyActivity, rankZoneActivity } from '../app/shared/zone-activity';
import { btcPanoramaCells, btcPanoramaDataFromRow } from '../app/shared/btc-panorama';
import { candle } from './helpers';

// Spec 0127: busca, cache e cálculo do panorama do BTCUSDT por tempo gráfico.

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };

function cfg(over: Partial<AppConfig> = {}): AppConfig {
  const symbols = over.symbols ?? ['BTCUSDT', 'ETHUSDT'];
  return {
    exchange: 'fake', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 40,
    symbols, symbol: symbols[0], pollIntervalSeconds: 3600, dailyChangeTimeZone: '0', maxConcurrentRequests: 3, ...over,
  };
}

const STEP: Record<string, number> = { '15m': 15 * 60_000, '30m': 30 * 60_000, '1h': 60 * 60_000, '4h': 4 * 60 * 60_000 };

/** Série determinística com oscilação, para que as zonas tenham atividades diferentes. */
function series(timeframe: string, n: number, from = 0): Candle[] {
  const step = STEP[timeframe] ?? STEP['15m'];
  return Array.from({ length: n }, (_, k) => {
    const i = from + k;
    const base = 100 + 12 * Math.sin(i / 3) + (timeframe === '4h' ? 5 : 0);
    const close = base + 3 * Math.cos(i / 2);
    return candle(i, {
      open: base,
      close,
      high: Math.max(base, close) + 2,
      low: Math.min(base, close) - 2,
      isClosed: k < n - 1,
    }, step);
  });
}

type Call = { symbol: string; timeframe: string; limit: number };

class FakeSource implements CandleSource {
  readonly exchange = 'fake';
  calls: Call[] = [];
  fail = new Set<string>();
  invalid = false;
  gap = new Set<string>();
  delayMs = 0;
  inFlight = 0;
  maxInFlight = 0;
  tradable: Set<string> | undefined = new Set(['BTCUSDT', 'ETHUSDT']);
  supportedTimeframes() { return ['15m', '30m', '1h', '4h']; }
  maxCandlesPerRequest() { return 1000; }
  async fetchLatest(symbol: string, timeframe: string, limit: number) {
    this.calls.push({ symbol, timeframe, limit });
    this.inFlight++;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    try {
      if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
      if (this.invalid && symbol === 'BTCUSDT') {
        throw new CandleSourceError('invalid_symbol', 'Binance: paridade inexistente');
      }
      if (symbol === 'BTCUSDT' && this.fail.has(timeframe)) throw new Error('falha simulada ' + timeframe);
      const data = series(timeframe, limit);
      if (symbol === 'BTCUSDT' && this.gap.has(timeframe) && limit === 2) {
        const step = STEP[timeframe];
        return data.map((c) => ({ ...c, openTime: c.openTime + 80 * step, closeTime: c.closeTime + 80 * step }));
      }
      return data;
    } finally {
      this.inFlight--;
    }
  }
  async fetchDailyCandle() {
    return { ...candle(0), open: 100, closeTime: Number.MAX_SAFE_INTEGER };
  }
  async listTradableSymbols() {
    return this.tradable ?? new Set<string>();
  }
}

const panoramaCalls = (src: FakeSource) => src.calls.filter((c) => c.symbol === 'BTCUSDT' && c.timeframe !== '15m');

async function settle() {
  await new Promise((r) => setTimeout(r, 30));
}

describe('spec 0127: busca e cache do panorama', () => {
  it('não busca os outros tempos gráficos do panorama antes de iniciar a busca contínua', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    await m.pollOnce();
    const snap = m.getSnapshot();
    m.stop();
    expect(src.calls.filter((c) => c.timeframe !== '15m')).toEqual([]);
    expect(snap.btcPanorama?.columns.map((c) => c.timeframe)).toEqual(['15m', '30m', '1h', '4h']);
  });

  it('com 15m selecionado, reaproveita 15m e busca só BTCUSDT em 30m, 1h e 4h com candleCount', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    const before = src.calls.length;
    m.startBtcPanorama();
    const opened = m.setBtcPanoramaOpen(true);
    expect(opened.columns).toHaveLength(4);
    await settle();
    const extra = src.calls.slice(before);
    m.setBtcPanoramaOpen(false);
    const snap = m.getSnapshot().btcPanorama!;
    m.stop();
    expect(extra.map((c) => [c.symbol, c.timeframe, c.limit]).sort()).toEqual([
      ['BTCUSDT', '1h', 40],
      ['BTCUSDT', '30m', 40],
      ['BTCUSDT', '4h', 40],
    ]);
    expect(snap.columns.every((c) => c.status === 'ok' && c.data)).toBe(true);
    const row = m; // keep reference used
    void row;
  });

  it('com outro tempo gráfico selecionado, reaproveita a coluna correspondente', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    await m.setTimeframe('1h');
    const before = src.calls.length;
    m.startBtcPanorama();
    await settle();
    const extra = src.calls.slice(before).filter((c) => c.symbol === 'BTCUSDT');
    const snap = m.getSnapshot();
    m.stop();
    expect(extra.map((c) => c.timeframe).sort()).toEqual(['15m', '30m', '4h']);
    const one = snap.btcPanorama!.columns.find((c) => c.timeframe === '1h')!;
    const btc = snap.rows.find((r) => r.symbol === 'BTCUSDT')!;
    expect(one.data).toEqual(btcPanoramaDataFromRow(btc));
  });

  it('usa as mesmas funções de zonas e atividade', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    m.startBtcPanorama();
    await settle();
    const col = m.getSnapshot().btcPanorama!.columns.find((c) => c.timeframe === '30m')!;
    m.stop();
    const candles = series('30m', 40);
    const analysis = analyzeZones(candles, 40)!;
    const act = zoneBodyActivity(candles, analysis.limits, 40);
    expect(col.data?.zone).toBe(analysis.currentZone);
    expect(col.data?.mostActiveZones).toEqual(act.mostActive);
    expect(col.data?.leastActiveZones).toEqual(act.leastActive);
    expect(col.data?.zoneActivity).toEqual(act.sums);
    const cells = btcPanoramaCells(col.data!);
    expect(cells.filter((c) => c.left === 'most')).toHaveLength(3);
    expect(cells.filter((c) => c.left === 'least')).toHaveLength(2);
    expect(cells.filter((c) => c.price)).toHaveLength(1);
  });

  it('não deixa uma zona ser mais ativa e menos ativa ao mesmo tempo, mesmo com empate', () => {
    const ranked = rankZoneActivity([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(ranked.mostActive.filter((z) => ranked.leastActive.includes(z))).toEqual([]);
    expect(ranked.mostActive).toHaveLength(3);
    expect(ranked.leastActive).toHaveLength(2);
  });

  it('atualiza com 2 candles e refaz a carga quando há lacuna', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg({ pollIntervalSeconds: 3600 }), source: src, logger: silent });
    await m.start();
    m.startBtcPanorama();
    await settle();
    const before = src.calls.length;
    await (m as unknown as { panorama: { refresh: () => Promise<void> } }).panorama.refresh();
    const incremental = src.calls.slice(before).filter((c) => c.symbol === 'BTCUSDT' && c.timeframe !== '15m');
    expect(incremental.every((c) => c.limit === 2)).toBe(true);
    expect(incremental).toHaveLength(3);

    src.gap.add('30m');
    const beforeGap = src.calls.length;
    await (m as unknown as { panorama: { refresh: () => Promise<void> } }).panorama.refresh();
    const gapCalls = src.calls.slice(beforeGap).filter((c) => c.timeframe === '30m');
    m.stop();
    expect(gapCalls.map((c) => c.limit)).toEqual([2, 40]);
  });

  it('continua buscando com o modal fechado, reabre com cache e não sobrepõe rodadas', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    m.startBtcPanorama();
    await settle();
    m.setBtcPanoramaOpen(true);
    m.setBtcPanoramaOpen(false);
    const closed = src.calls.length;
    await (m as unknown as { panorama: { refresh: () => Promise<void> } }).panorama.refresh();
    expect(src.calls.slice(closed).map((c) => c.timeframe).sort()).toEqual(['1h', '30m', '4h']);
    const beforeOpen = src.calls.length;
    const cached = m.setBtcPanoramaOpen(true).columns.find((c) => c.timeframe === '4h')!;
    expect(cached.data).toBeDefined();
    expect(src.calls.length).toBe(beforeOpen);

    src.delayMs = 40;
    const pano = (m as unknown as { panorama: { refresh: () => Promise<void> } }).panorama;
    const a = pano.refresh();
    const b = pano.refresh();
    await Promise.all([a, b]);
    await settle();
    m.stop();
    expect(src.maxInFlight).toBeLessThanOrEqual(3);
  });

  it('sem BTCUSDT em symbols, busca os quatro tempos gráficos e não o adiciona à tabela', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg({ symbols: ['ETHUSDT'] }), source: src, logger: silent });
    await m.start();
    const before = src.calls.length;
    m.startBtcPanorama();
    await settle();
    const extra = src.calls.slice(before);
    const snap = m.getSnapshot();
    m.stop();
    expect(extra.map((c) => [c.symbol, c.timeframe]).sort()).toEqual([
      ['BTCUSDT', '15m'],
      ['BTCUSDT', '1h'],
      ['BTCUSDT', '30m'],
      ['BTCUSDT', '4h'],
    ]);
    expect(snap.rows.map((r) => r.symbol)).toEqual(['ETHUSDT']);
    expect(snap.btcPanorama!.columns.every((c) => c.status === 'ok')).toBe(true);
  });

  it('marca indisponível quando o BTCUSDT não está na lista de negociáveis', async () => {
    const src = new FakeSource();
    src.tradable = new Set(['ETHUSDT']);
    const m = new ZoneMonitor({ config: cfg({ symbols: ['ETHUSDT', 'BTCUSDT'] }), source: src, logger: silent });
    await m.start();
    m.startBtcPanorama();
    await settle();
    const cols = m.getSnapshot().btcPanorama!.columns;
    m.stop();
    expect(cols.every((c) => c.status === 'unavailable')).toBe(true);
  });

  it('erro em uma coluna não afeta as outras e mantém dados anteriores', async () => {
    const src = new FakeSource();
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    m.startBtcPanorama();
    await settle();
    const before = m.getSnapshot().btcPanorama!.columns.find((c) => c.timeframe === '1h')!.data;
    src.fail.add('1h');
    await (m as unknown as { panorama: { refresh: () => Promise<void> } }).panorama.refresh();
    const cols = m.getSnapshot().btcPanorama!.columns;
    const one = cols.find((c) => c.timeframe === '1h')!;
    expect(one.stale).toBe(true);
    expect(one.data).toEqual(before);
    expect(cols.find((c) => c.timeframe === '30m')!.status).toBe('ok');
    expect(cols.find((c) => c.timeframe === '4h')!.stale).not.toBe(true);
    src.fail.clear();
    await (m as unknown as { panorama: { refresh: () => Promise<void> } }).panorama.refresh();
    const recovered = m.getSnapshot().btcPanorama!.columns.find((c) => c.timeframe === '1h')!;
    m.stop();
    expect(recovered.stale).not.toBe(true);
    expect(recovered.status).toBe('ok');
  });

  it('erro sem dados anteriores aparece como erro só na coluna afetada', async () => {
    const src = new FakeSource();
    src.fail.add('4h');
    const m = new ZoneMonitor({ config: cfg(), source: src, logger: silent });
    await m.start();
    m.startBtcPanorama();
    await settle();
    const cols = m.getSnapshot().btcPanorama!.columns;
    m.stop();
    expect(cols.find((c) => c.timeframe === '4h')!.status).toBe('error');
    expect(cols.find((c) => c.timeframe === '30m')!.status).toBe('ok');
  });
});
