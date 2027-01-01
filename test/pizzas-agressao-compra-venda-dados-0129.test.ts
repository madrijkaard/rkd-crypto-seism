import { describe, it, expect } from 'vitest';
import { mapBinanceKline } from '../app/sources/binance/binance-candle-source';
import { CandleWindow } from '../app/candles/candle-window';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import type { Candle } from '../app/candles/candle';
import type { AppConfig } from '../app/config/app-config';
import type { Logger } from '../app/logging/logger';
import {
  summarizeTakerFlow,
  buildTakerFlowView,
  takerMarketCapGroup,
  takerReferenceOpenTime,
  takerFlowMeta,
} from '../app/shared/taker-flow';
import type { MonitorRow } from '../app/shared/monitor-types';
import { candle, series, T15 } from './helpers';

const NOW = 1797299100000;
const kline = (over: Record<number, unknown> = {}): unknown[] => {
  const item: unknown[] = [1797298200000, '45524.87', '45668.11', '45500', '45606.21', '127.84', 1797299099999, '5827813', 62319, '66.29', '3022492', '0'];
  for (const [i, v] of Object.entries(over)) item[Number(i)] = v;
  return item;
};

describe('spec 0129: leitura dos volumes em quote', () => {
  it('lê os índices 7 e 10', () => {
    const c = mapBinanceKline(kline(), NOW);
    expect(c.quoteVolume).toBe(5827813);
    expect(c.takerBuyQuoteVolume).toBe(3022492);
  });

  it('aceita volume zero', () => {
    const c = mapBinanceKline(kline({ 7: '0', 10: '0.0' }), NOW);
    expect(c.quoteVolume).toBe(0);
    expect(c.takerBuyQuoteVolume).toBe(0);
  });

  it('ignora volumes ausentes ou inválidos sem invalidar os preços', () => {
    const short = mapBinanceKline([1797298200000, '1', '2', '1', '1.5', '10', 1797299099999], NOW);
    expect(short.close).toBe(1.5);
    expect(short.quoteVolume).toBeUndefined();

    for (const over of [
      { 7: '' },
      { 10: null },
      { 7: '-1' },
      { 10: 'abc' },
      { 7: true },
      { 10: '20', 7: '10' },
    ]) {
      const c = mapBinanceKline(kline(over), NOW);
      expect(c.open).toBe(45524.87);
      expect(c.quoteVolume).toBeUndefined();
      expect(c.takerBuyQuoteVolume).toBeUndefined();
    }
  });
});

describe('spec 0129: volumes na janela de candles', () => {
  it('preserva os volumes na carga inicial e substitui na atualização do mesmo candle', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial([
      candle(0, { quoteVolume: 100, takerBuyQuoteVolume: 40 }),
      candle(1, { isClosed: false, quoteVolume: 10, takerBuyQuoteVolume: 4 }),
    ]);
    expect(w.current()).toMatchObject({ quoteVolume: 10, takerBuyQuoteVolume: 4 });
    w.apply([candle(1, { isClosed: false, close: 120, quoteVolume: 30, takerBuyQuoteVolume: 18 })]);
    expect(w.current()).toMatchObject({ close: 120, quoteVolume: 30, takerBuyQuoteVolume: 18 });
  });

  it('remove os volumes quando a atualização vem sem eles', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial([candle(1, { isClosed: false, quoteVolume: 10, takerBuyQuoteVolume: 4 })]);
    w.apply([candle(1, { isClosed: false, close: 111 })]);
    expect(w.current()?.quoteVolume).toBeUndefined();
    expect(w.current()?.takerBuyQuoteVolume).toBeUndefined();
  });

  it('na virada, o candle novo entra com os próprios volumes', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial([candle(1, { isClosed: false, quoteVolume: 50, takerBuyQuoteVolume: 20 })]);
    w.apply([
      candle(1, { isClosed: true, quoteVolume: 80, takerBuyQuoteVolume: 30 }),
      candle(2, { isClosed: false, quoteVolume: 0, takerBuyQuoteVolume: 0 }),
    ]);
    expect(w.list()[0]).toMatchObject({ quoteVolume: 80, takerBuyQuoteVolume: 30, isClosed: true });
    expect(w.current()).toMatchObject({ openTime: candle(2).openTime, quoteVolume: 0, takerBuyQuoteVolume: 0, isClosed: false });
  });
});

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };

function cfg(symbols: string[]): AppConfig {
  return {
    exchange: 'fake', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 5,
    symbols, symbol: symbols[0], pollIntervalSeconds: 3600, dailyChangeTimeZone: '0', maxConcurrentRequests: 3,
  };
}

class FakeSource implements CandleSource {
  readonly exchange = 'fake';
  calls = 0;
  constructor(public data: Map<string, Candle[]>) {}
  supportedTimeframes() { return ['15m']; }
  maxCandlesPerRequest() { return 1000; }
  async fetchLatest(symbol: string) {
    this.calls++;
    return (this.data.get(symbol) ?? []).map((c) => ({ ...c }));
  }
}

describe('spec 0129: takerFlow no monitor', () => {
  it('envia somente o último candle e acompanha a atualização e a virada', async () => {
    const initial = [
      ...series(0, 4).map((c) => ({ ...c, quoteVolume: 1000, takerBuyQuoteVolume: 900 })),
      candle(4, { isClosed: false, quoteVolume: 100, takerBuyQuoteVolume: 62 }),
    ];
    const data = new Map<string, Candle[]>([['BTCUSDT', initial]]);
    const src = new FakeSource(data);
    const m = new ZoneMonitor({ config: cfg(['BTCUSDT']), source: src, logger: silent });
    await m.start();
    expect(m.getSnapshot().rows[0].takerFlow).toEqual({
      openTime: candle(4).openTime,
      closeTime: candle(4).closeTime,
      isClosed: false,
      quoteVolume: 100,
      takerBuyQuoteVolume: 62,
      complete: true,
    });

    data.set('BTCUSDT', [
      candle(4, { isClosed: false, quoteVolume: 200, takerBuyQuoteVolume: 80 }),
    ]);
    await m.pollOnce();
    expect(m.getSnapshot().rows[0].takerFlow?.quoteVolume).toBe(200);
    expect(m.getSnapshot().rows[0].takerFlow?.takerBuyQuoteVolume).toBe(80);

    data.set('BTCUSDT', [
      candle(4, { isClosed: true, quoteVolume: 220, takerBuyQuoteVolume: 90 }),
      candle(5, { isClosed: false, quoteVolume: 0, takerBuyQuoteVolume: 0 }),
    ]);
    await m.pollOnce();
    expect(m.getSnapshot().rows[0].takerFlow).toMatchObject({
      openTime: candle(5).openTime,
      quoteVolume: 0,
      takerBuyQuoteVolume: 0,
      complete: true,
    });
    const calls = src.calls;
    m.stop();
    expect(calls).toBeGreaterThan(0);
  });

  it('marca incomplete quando o último candle não tem volumes, mesmo que os anteriores tenham', () => {
    const flow = summarizeTakerFlow(candle(4, { isClosed: false }));
    expect(flow?.complete).toBe(false);
    expect(summarizeTakerFlow(undefined)).toBeUndefined();
  });
});

const flow = (openIndex: number, quote: number, buy: number, isClosed = false) => ({
  openTime: candle(openIndex).openTime,
  closeTime: candle(openIndex).closeTime,
  isClosed,
  quoteVolume: quote,
  takerBuyQuoteVolume: buy,
  complete: true,
});

const row = (symbol: string, over: Partial<MonitorRow> = {}): MonitorRow => ({
  symbol,
  status: 'ok',
  zone: 4,
  takerFlow: flow(4, 1000, 500),
  ...over,
});

describe('spec 0129: grupos por marketcap e agregação', () => {
  it('soma os volumes em USDT do candle atual, sem média dos percentuais', () => {
    const rows = [
      row('BTCUSDT', { takerFlow: flow(4, 1000, 800) }),
      row('ETHUSDT', { takerFlow: flow(4, 9000, 3600) }),
    ];
    const caps = { BTCUSDT: 2, ETHUSDT: 1 };
    const view = buildTakerFlowView({ timeframe: '15m', loading: false, rows, lastCycleAt: Date.UTC(2026, 11, 31, 21, 43, 15) }, caps, true);
    const top = view.pies.find((p) => p.key === 'top10')!;
    expect(top.buy).toBe(4400);
    expect(top.sell).toBe(5600);
    expect(top.total).toBe(10000);
    expect(top.buyPct).toBe(44);
    expect(top.sellPct).toBe(56);
    expect(top.state).toBe('ready');
  });

  it('escolhe o grupo pelo marketcap antes de olhar o estado da linha', () => {
    const rows = [
      row('AAAUSDT', { status: 'error', takerFlow: undefined }),
      row('BBBUSDT'),
      row('CCCUSDT'),
    ];
    const caps = { AAAUSDT: 30, BBBUSDT: 20, CCCUSDT: 10 };
    expect(takerMarketCapGroup(rows, caps, 2).map((r) => r.symbol)).toEqual(['AAAUSDT', 'BBBUSDT']);
    const view = buildTakerFlowView({ timeframe: '15m', loading: false, rows }, caps, true);
    const top = view.pies.find((p) => p.key === 'top10')!;
    expect(top.partial).toBe('Parcial · 2/10 criptos');
    expect(top.considered).toEqual(['BBBUSDT', 'CCCUSDT']);
    expect(top.excluded.map((e) => e.symbol)).toContain('AAAUSDT');
  });

  it('não mistura candle anterior e mostra aguardando quando o último candle está fechado', () => {
    const rows = [
      row('BTCUSDT', { takerFlow: flow(5, 100, 60) }),
      row('ETHUSDT', { takerFlow: flow(4, 100, 10) }),
      row('BNBUSDT', { takerFlow: flow(5, 100, 10, true) }),
    ];
    expect(takerReferenceOpenTime(rows)).toBe(candle(5).openTime);
    const view = buildTakerFlowView({ timeframe: '15m', loading: false, rows }, {}, true);
    expect(view.pies.find((p) => p.key === 'BTCUSDT')?.state).toBe('ready');
    expect(view.pies.find((p) => p.key === 'ETHUSDT')?.message).toBe('Aguardando o candle atual…');
    expect(view.pies.find((p) => p.key === 'BNBUSDT')?.message).toBe('Aguardando o candle atual…');
  });

  it('mostra Sem negócios ainda quando o volume do candle atual é zero', () => {
    const rows = [row('BTCUSDT', { takerFlow: flow(4, 0, 0) })];
    const pie = buildTakerFlowView({ timeframe: '15m', loading: false, rows }, {}, true).pies[0];
    expect(pie.state).toBe('empty');
    expect(pie.message).toBe('Sem negócios ainda');
    expect(pie.cardTip).toContain('Sem negócios ainda');
    expect(pie.cardTip).toContain('Total: 0,00 USDT');
  });

  it('distingue carregamento, erro, ausência e marketcap', () => {
    const rows = [
      row('BTCUSDT', { status: 'loading', takerFlow: undefined }),
      row('ETHUSDT', { status: 'error', message: 'falhou', takerFlow: undefined }),
      row('BNBUSDT', { status: 'unavailable', takerFlow: undefined }),
    ];
    const loadingCaps = buildTakerFlowView({ timeframe: '15m', loading: true, rows }, {}, false);
    expect(loadingCaps.pies[0].message).toBe('Carregando…');
    expect(loadingCaps.pies[1].message).toBe('Erro ao carregar dados');
    expect(loadingCaps.pies[2].message).toBe('Indisponível');
    expect(loadingCaps.pies.find((p) => p.key === 'XRPUSDT')?.message).toBe('Paridade fora do monitoramento');
    expect(loadingCaps.pies.find((p) => p.key === 'top10')?.message).toBe('Carregando marketcap…');

    const noCaps = buildTakerFlowView({ timeframe: '15m', loading: false, rows }, {}, true);
    expect(noCaps.pies.find((p) => p.key === 'top20')?.message).toBe('Sem marketcap');
  });

  it('monta o cabeçalho com a abertura do candle atual', () => {
    const open = new Date(2026, 11, 31, 18, 30).getTime();
    const rows = [row('BTCUSDT', { takerFlow: { ...flow(4, 100, 62), openTime: open } })];
    const cycle = new Date(2026, 11, 31, 18, 43, 15).getTime();
    const view = buildTakerFlowView({ timeframe: '15m', loading: false, rows, lastCycleAt: cycle }, {}, true);
    expect(view.meta).toBe('15m · candle atual aberto às 18:30 · último ciclo ' + new Date(cycle).toLocaleTimeString());
    expect(takerFlowMeta(undefined)).toBe('Carregando…');
    expect(view.pies[0].cardTip).toContain('15m · candle atual aberto às 18:30');
    expect(view.pies[0].buyPct + view.pies[0].sellPct).toBe(100);
  });
});
