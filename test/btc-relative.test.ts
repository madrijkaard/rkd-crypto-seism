import { describe, it, expect } from 'vitest';
import {
  btcPairFor, changePct, isBtcReference, resolveBtcChange, splitUsdSymbol, syntheticBtcChange,
} from '../app/shared/btc-relative';
import { sortRows } from '../app/shared/table-sort';
import type { MonitorRow } from '../app/shared/monitor-types';
import { BinanceCandleSource } from '../app/sources/binance/binance-candle-source';
import { CandleSourceError } from '../app/candles/candle-source';

describe('variação vs BTC — derivação do ativo base', () => {
  it('separa ativo base e cotação em moeda estável', () => {
    expect(splitUsdSymbol('ETHUSDT')).toEqual({ base: 'ETH', quote: 'USDT' });
    expect(splitUsdSymbol('1INCHUSDT')).toEqual({ base: '1INCH', quote: 'USDT' });
    expect(splitUsdSymbol('币安人生USDT')).toEqual({ base: '币安人生', quote: 'USDT' });
    expect(splitUsdSymbol('BTCFDUSD')).toEqual({ base: 'BTC', quote: 'FDUSD' });
    expect(splitUsdSymbol('ETHBTC')).toBeUndefined();
    expect(splitUsdSymbol('USDT')).toBeUndefined();
  });
  it('reconhece o próprio Bitcoin como referência', () => {
    expect(isBtcReference('BTCUSDT')).toBe(true);
    expect(isBtcReference('WBTCUSDT')).toBe(false);
    expect(isBtcReference('ETHUSDT')).toBe(false);
  });
  it('par real só quando XXXBTC está entre as paridades negociáveis', () => {
    const tradable = new Set(['ETHUSDT', 'ETHBTC', 'LINKBTC', 'BTCUSDT']);
    expect(btcPairFor('ETHUSDT', tradable)).toBe('ETHBTC');
    expect(btcPairFor('LINKUSDT', tradable)).toBe('LINKBTC');
    expect(btcPairFor('MANAUSDT', tradable)).toBeUndefined();
    expect(btcPairFor('BTCUSDT', tradable)).toBeUndefined();
    expect(btcPairFor('ETHUSDT', null)).toBeUndefined();
    expect(btcPairFor('ETHUSDT', undefined)).toBeUndefined();
  });
});

describe('variação vs BTC — cálculo', () => {
  it('variação percentual desde a abertura', () => {
    expect(changePct(100, 105)).toBeCloseTo(5, 10);
    expect(changePct(0, 1)).toBeUndefined();
    expect(changePct(undefined, 1)).toBeUndefined();
    expect(changePct(1, Number.NaN)).toBeUndefined();
  });
  it('sintético: (1 + varXXX) / (1 + varBTC) - 1', () => {
    expect(syntheticBtcChange(25, 5)).toBeCloseTo((1.25 / 1.05 - 1) * 100, 10);
    expect(syntheticBtcChange(5, 5)).toBeCloseTo(0, 10);
    expect(syntheticBtcChange(-2, 1)).toBeCloseTo((0.98 / 1.01 - 1) * 100, 10);
    expect(syntheticBtcChange(3, undefined)).toBeUndefined();
    expect(syntheticBtcChange(undefined, 3)).toBeUndefined();
    expect(syntheticBtcChange(3, -100)).toBeUndefined();
  });
  it('escolhe par real quando há dados, senão sintético; BTC é referência sem valor', () => {
    expect(resolveBtcChange({ symbol: 'BTCUSDT', assetChangePct: 2, btcChangePct: 2 })).toEqual({ source: 'reference' });
    expect(resolveBtcChange({ symbol: 'ETHUSDT', assetChangePct: 5, btcChangePct: 1, pair: 'ETHBTC', pairChangePct: 3.9 }))
      .toEqual({ pct: 3.9, source: 'pair', pair: 'ETHBTC' });
    const fallback = resolveBtcChange({ symbol: 'ETHUSDT', assetChangePct: 5, btcChangePct: 1, pair: 'ETHBTC' });
    expect(fallback.source).toBe('synthetic');
    expect(fallback.pct).toBeCloseTo((1.05 / 1.01 - 1) * 100, 10);
    expect(resolveBtcChange({ symbol: 'MANAUSDT', assetChangePct: 5 })).toEqual({});
  });
});

describe('variação vs BTC — ordenação', () => {
  const rows: MonitorRow[] = [
    { symbol: 'ETHUSDT', status: 'ok', btcChangePct: 1.5, btcChangeSource: 'pair' },
    { symbol: 'BTCUSDT', status: 'ok', btcChangeSource: 'reference' },
    { symbol: 'SOLUSDT', status: 'ok', btcChangePct: -0.7, btcChangeSource: 'synthetic' },
    { symbol: 'XMRUSDT', status: 'unavailable' },
    { symbol: 'ADAUSDT', status: 'ok', btcChangePct: 4, btcChangeSource: 'synthetic' },
  ];
  const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);
  it('numérica nos dois sentidos, linhas sem valor (BTC e indisponíveis) no fim', () => {
    expect(syms(sortRows(rows, 'btcChange', 'desc'))).toEqual(['ADAUSDT', 'ETHUSDT', 'SOLUSDT', 'BTCUSDT', 'XMRUSDT']);
    expect(syms(sortRows(rows, 'btcChange', 'asc'))).toEqual(['SOLUSDT', 'ETHUSDT', 'ADAUSDT', 'BTCUSDT', 'XMRUSDT']);
  });
});

describe('BinanceCandleSource.fetchPrices', () => {
  function fake(status: number, body: unknown) {
    const calls: string[] = [];
    const fetchFn = async (url: string) => {
      calls.push(url);
      return { ok: status === 200, status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
    };
    return { calls, fetchFn };
  }
  it('busca vários preços numa única requisição de ticker/price', async () => {
    const f = fake(200, [{ symbol: 'ETHBTC', price: '0.03512000' }, { symbol: 'BTCUSDT', price: '87000.10' }, { symbol: 'X', price: 'abc' }]);
    const s = new BinanceCandleSource({ fetchFn: f.fetchFn });
    const prices = await s.fetchPrices(['ETHBTC', 'BTCUSDT']);
    expect(f.calls).toHaveLength(1);
    expect(decodeURIComponent(f.calls[0])).toBe('https://api.binance.com/api/v3/ticker/price?symbols=["ETHBTC","BTCUSDT"]');
    expect([...prices]).toEqual([['ETHBTC', 0.03512], ['BTCUSDT', 87000.1]]);
  });
  it('lista vazia não faz requisição; erro 429 vira rate_limit', async () => {
    const empty = fake(200, []);
    expect((await new BinanceCandleSource({ fetchFn: empty.fetchFn }).fetchPrices([])).size).toBe(0);
    expect(empty.calls).toHaveLength(0);
    const limited = fake(429, {});
    await expect(new BinanceCandleSource({ fetchFn: limited.fetchFn }).fetchPrices(['ETHBTC'])).rejects.toMatchObject({ kind: 'rate_limit' });
    await expect(new BinanceCandleSource({ fetchFn: fake(200, { a: 1 }).fetchFn }).fetchPrices(['ETHBTC'])).rejects.toBeInstanceOf(CandleSourceError);
  });
});
