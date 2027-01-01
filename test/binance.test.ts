import { describe, it, expect } from 'vitest';
import { BinanceCandleSource, mapBinanceKline, mapBinanceKlines } from '../app/sources/binance/binance-candle-source';
import { CandleSourceError } from '../app/candles/candle-source';
import { createSource, listExchanges } from '../app/sources/registry';

const k1 = [1797298200000, '45524.87000000', '45668.11000000', '45500.00000000', '45606.21000000', '127.84', 1797299099999, '5827813', 62319, '66.29', '3022492', '0'];
const k2 = [1797299100000, '45606.22000000', '45695.88000000', '45558.20000000', '45571.23000000', '64.10', 1797299999999, '2924715', 1, '1', '1', '0'];

function fakeFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    return { ok: status >= 200 && status < 300, status, headers: { get: (n: string) => headers[n.toLowerCase()] ?? null }, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  };
  return { fn, calls };
}

describe('mapeamento da resposta da Binance', () => {
  it('converte posições 0,1,2,3,4,6 para o modelo Candle com preços numéricos', () => {
    const c = mapBinanceKline(k1, 1797299100000);
    expect(c).toEqual({ openTime: 1797298200000, closeTime: 1797299099999, open: 45524.87, high: 45668.11, low: 45500, close: 45606.21, isClosed: true, quoteVolume: 5827813, takerBuyQuoteVolume: 3022492 });
  });

  it('marca isClosed=false para o candle ainda em formação', () => {
    expect(mapBinanceKline(k2, 1797299200000).isClosed).toBe(false);
    expect(mapBinanceKline(k2, 1797299999999).isClosed).toBe(false);
    expect(mapBinanceKline(k2, 1797300000000).isClosed).toBe(true);
  });

  it('ordena em ordem cronológica crescente', () => {
    const list = mapBinanceKlines([k2, k1], 1797299200000);
    expect(list.map((c) => c.openTime)).toEqual([1797298200000, 1797299100000]);
  });

  it('rejeita formato inesperado', () => {
    expect(() => mapBinanceKlines({ code: -1 }, 0)).toThrow(CandleSourceError);
    expect(() => mapBinanceKline([1, 2], 0)).toThrow(/formato inesperado/);
    expect(() => mapBinanceKline([1, 'x', '2', '3', '4', '5', 6], 0)).toThrow(/não numéricos/);
  });
});

describe('BinanceCandleSource', () => {
  it('monta a URL do endpoint público de klines', () => {
    const s = new BinanceCandleSource();
    expect(s.buildUrl('BTCUSDT', '15m', 200)).toBe('https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=200');
  });

  it('aceita URL base alternativa configurável', () => {
    const s = new BinanceCandleSource({ baseUrl: 'https://data-api.binance.vision/' });
    expect(s.buildUrl('BTCUSDT', '15m', 2)).toBe('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=15m&limit=2');
  });

  it('busca e converte os candles', async () => {
    const { fn, calls } = fakeFetch(200, [k1, k2]);
    const s = new BinanceCandleSource({ fetchFn: fn, now: () => 1797299200000 });
    const out = await s.fetchLatest('BTCUSDT', '15m', 2);
    expect(calls[0]).toContain('limit=2');
    expect(out).toHaveLength(2);
    expect(out[1].isClosed).toBe(false);
  });

  it.each([
    [429, 'rate_limit'],
    [418, 'banned'],
    [400, 'invalid_symbol'],
    [500, 'http'],
  ])('trata HTTP %s como erro %s', async (status, kind) => {
    const { fn } = fakeFetch(status as number, { code: -1121, msg: 'Invalid symbol.' }, { 'retry-after': '30' });
    const s = new BinanceCandleSource({ fetchFn: fn });
    const err = await s.fetchLatest('XXX', '15m', 2).catch((e) => e);
    expect(err).toBeInstanceOf(CandleSourceError);
    expect(err.kind).toBe(kind);
    expect(err.status).toBe(status);
    if (status === 429 || status === 418) expect(err.retryAfterSeconds).toBe(30);
  });

  it('trata falha de rede', async () => {
    const s = new BinanceCandleSource({ fetchFn: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); } });
    const err = await s.fetchLatest('BTCUSDT', '15m', 2).catch((e) => e);
    expect(err.kind).toBe('network');
    expect(err.message).toContain('ENOTFOUND');
  });

  it('trata cancelamento (abort)', async () => {
    const controller = new AbortController();
    const s = new BinanceCandleSource({ fetchFn: async (_u, init) => { controller.abort(); if (init?.signal?.aborted) throw new Error('aborted'); return fakeFetch(200, []).fn(''); } });
    const err = await s.fetchLatest('BTCUSDT', '15m', 2, controller.signal).catch((e) => e);
    expect(err.kind).toBe('aborted');
  });

  it('trata JSON inválido', async () => {
    const { fn } = fakeFetch(200, '<html>');
    const err = await new BinanceCandleSource({ fetchFn: fn }).fetchLatest('BTCUSDT', '15m', 2).catch((e) => e);
    expect(err.kind).toBe('invalid_response');
  });
});

describe('registro de fontes', () => {
  it('binance está registrada e cria o adaptador', () => {
    expect(listExchanges()).toContain('binance');
    expect(createSource('binance').exchange).toBe('binance');
    expect(() => createSource('kraken')).toThrow(/não tem adaptador/);
  });
});
