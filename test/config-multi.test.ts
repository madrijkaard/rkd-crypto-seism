import { describe, it, expect } from 'vitest';
import { ConfigError, isValidTimeZone, validateConfig } from '../app/config/app-config';
import { capabilitiesLookup, listExchanges } from '../app/sources/registry';
import { BinanceCandleSource } from '../app/sources/binance/binance-candle-source';

const base = {
  exchange: 'binance', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 200,
  symbols: ['BTCUSDT', 'ETHUSDT'], pollIntervalSeconds: 10,
};
const v = (raw: unknown) => validateConfig(raw, capabilitiesLookup, listExchanges);
function issuesOf(raw: unknown) {
  try { v(raw); } catch (e) { return (e as ConfigError).issues; }
  throw new Error('esperava ConfigError');
}

describe('configuração multiparidade', () => {
  it('aceita lista de paridades e tempos gráficos, com padrões dos opcionais', () => {
    expect(v(base)).toEqual({ ...base, symbol: 'BTCUSDT', dailyChangeTimeZone: '0', maxConcurrentRequests: 10 });
  });
  it('normaliza paridades e aceita caracteres não ASCII', () => {
    expect(v({ ...base, symbols: [' btcusdt', '币安人生USDT'] }).symbols).toEqual(['BTCUSDT', '币安人生USDT']);
  });
  it('rejeita lista vazia, itens inválidos e repetidos (após normalizar)', () => {
    expect(issuesOf({ ...base, symbols: [] })[0].field).toBe('symbols');
    expect(issuesOf({ ...base, symbols: 'BTCUSDT' })[0].field).toBe('symbols');
    expect(issuesOf({ ...base, symbols: ['BTC USDT'] })[0].reason).toMatch(/sem espaços/);
    expect(issuesOf({ ...base, symbols: ['BTCUSDT', 3] })[0].field).toBe('symbols');
    expect(issuesOf({ ...base, symbols: ['BTCUSDT', 'btcusdt'] })[0].reason).toMatch(/repetidas: BTCUSDT/);
  });
  it('symbols tem prioridade sobre symbol', () => {
    expect(v({ ...base, symbol: 'XRPUSDT' }).symbols).toEqual(['BTCUSDT', 'ETHUSDT']);
  });
  it('timeframes: precisa ser aceito pela exchange, sem repetição e conter o padrão', () => {
    expect(issuesOf({ ...base, timeframes: ['15m', '7m'] })[0].reason).toMatch(/7m/);
    expect(issuesOf({ ...base, timeframes: ['15m', '15m'] })[0].reason).toMatch(/repetidos/);
    expect(issuesOf({ ...base, timeframes: ['30m', '1h'] })[0].reason).toMatch(/padrão "15m"/);
    expect(issuesOf({ ...base, timeframes: [] })[0].field).toBe('timeframes');
    const { timeframes: _omit, ...noList } = base;
    expect(v(noList).timeframes).toEqual(['15m']);
  });
  it('dailyChangeTimeZone e maxConcurrentRequests', () => {
    expect(v({ ...base, dailyChangeTimeZone: '-3' }).dailyChangeTimeZone).toBe('-3');
    expect(v({ ...base, maxConcurrentRequests: 5 }).maxConcurrentRequests).toBe(5);
    expect(issuesOf({ ...base, dailyChangeTimeZone: 'America/Sao_Paulo' })[0].field).toBe('dailyChangeTimeZone');
    expect(issuesOf({ ...base, maxConcurrentRequests: 0 })[0].field).toBe('maxConcurrentRequests');
    expect(issuesOf({ ...base, maxConcurrentRequests: 50 })[0].field).toBe('maxConcurrentRequests');
  });
  it.each([['0', true], ['-3', true], ['+05:30', true], ['14', true], ['-12:00', true], ['15', false], ['-12:30', false], ['5:75', false], ['abc', false]])(
    'fuso %s válido=%s', (tz, ok) => expect(isValidTimeZone(tz as string)).toBe(ok),
  );
});

function fake(status: number, body: unknown) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    return { ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
  };
  return { fn, calls };
}

describe('Binance — paridades, candle diário e codificação', () => {
  it('codifica paridades não ASCII na URL', () => {
    const url = new BinanceCandleSource().buildUrl('币安人生USDT', '15m', 200);
    expect(url).toBe('https://api.binance.com/api/v3/klines?symbol=%E5%B8%81%E5%AE%89%E4%BA%BA%E7%94%9FUSDT&interval=15m&limit=200');
  });
  it('lista paridades em negociação via exchangeInfo', async () => {
    const { fn, calls } = fake(200, { symbols: [{ symbol: 'BTCUSDT', status: 'TRADING' }, { symbol: 'OLDUSDT', status: 'BREAK' }, { symbol: 'ETHUSDT', status: 'TRADING' }] });
    const set = await new BinanceCandleSource({ fetchFn: fn }).listTradableSymbols();
    expect([...set]).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(calls[0]).toContain('/api/v3/exchangeInfo?permissions=SPOT&symbolStatus=TRADING');
  });
  it('candle diário: interval=1d, limit=1 e timeZone quando diferente de UTC', async () => {
    const k = [1797292800000, '100', '110', '90', '105', '1', 1797379199999, '0', 1, '0', '0', '0'];
    const a = fake(200, [k]);
    const d = await new BinanceCandleSource({ fetchFn: a.fn, now: () => 1797300000000 }).fetchDailyCandle('BTCUSDT', '0');
    expect(d.open).toBe(100);
    expect(d.isClosed).toBe(false);
    expect(a.calls[0]).toBe('https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=1');
    const b = fake(200, [k]);
    await new BinanceCandleSource({ fetchFn: b.fn }).fetchDailyCandle('BTCUSDT', '-3');
    expect(b.calls[0]).toContain('timeZone=-3');
  });
  it('HTTP 400 sem código -1121 continua sendo erro http', async () => {
    const { fn } = fake(400, { code: -1100, msg: 'Illegal characters' });
    const err = await new BinanceCandleSource({ fetchFn: fn }).fetchLatest('BTCUSDT', '15m', 2).catch((e) => e);
    expect(err.kind).toBe('http');
  });
});
