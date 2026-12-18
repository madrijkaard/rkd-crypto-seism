import { describe, it, expect } from 'vitest';
import { marketSignal } from '../app/shared/market-signal';
import { marketSignalShare } from '../app/shared/market-signal-share';
import { sortRows } from '../app/shared/table-sort';
import { hasAdjacentTopZones } from '../app/shared/zone-activity';
import type { MonitorRow } from '../app/shared/monitor-types';

const row = (symbol: string, zone: number, mostActiveZones: number[], leastActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone,
  mostActiveZones,
  leastActiveZones,
});

// Casos das capturas enviadas pelo usuário (spec 0039).
const bch = row('BCHUSDT', 1, [7, 3, 2], [8, 1]);
const kite = row('KITEUSDT', 8, [6, 2, 5], [1, 8]);
const ff = row('FFUSDT', 8, [7, 6, 5], [1, 8]);

describe('sinal somente com as 3 mais ativas vizinhas imediatas (spec 0039)', () => {
  it('BCHUSDT: Z7 Z3 Z2 não são vizinhas imediatas, fica sem sinal (antes mostrava Urso)', () => {
    expect(hasAdjacentTopZones(bch.mostActiveZones)).toBe(false);
    expect(marketSignal(bch)).toBeUndefined();
  });
  it('KITEUSDT: Z6 Z2 Z5 não são vizinhas imediatas, fica sem sinal (antes mostrava Touro)', () => {
    expect(hasAdjacentTopZones(kite.mostActiveZones)).toBe(false);
    expect(marketSignal(kite)).toBeUndefined();
  });
  it('FFUSDT: Z7 Z6 Z5 são vizinhas imediatas, zona Z8 entre as menos ativas e acima, Touro', () => {
    expect(hasAdjacentTopZones(ff.mostActiveZones)).toBe(true);
    expect(marketSignal(ff)).toBe('bull');
  });
  it('Urso válido: 3 mais ativas vizinhas, zona entre as menos ativas e abaixo', () => {
    expect(marketSignal(row('BEARUSDT', 1, [5, 4, 3], [8, 1]))).toBe('bear');
    expect(marketSignal(row('BEAR2USDT', 2, [4, 6, 5], [2, 8]))).toBe('bear');
  });
  it('a ordem de exibição das 3 mais ativas vizinhas não importa', () => {
    for (const top of [[4, 5, 6], [6, 5, 4], [5, 6, 4], [6, 4, 5], [4, 6, 5], [5, 4, 6]]) {
      expect(hasAdjacentTopZones(top)).toBe(true);
      expect(marketSignal(row('T', 8, top, [1, 8]))).toBe('bull');
      expect(marketSignal(row('B', 1, top, [8, 1]))).toBe('bear');
    }
  });
  it('3 mais ativas vizinhas, mas zona atual fora das 2 menos ativas, fica sem sinal', () => {
    expect(marketSignal(row('X', 8, [5, 6, 7], [1, 2]))).toBeUndefined();
    expect(marketSignal(row('Y', 1, [5, 6, 7], [2, 3]))).toBeUndefined();
  });
  it('3 mais ativas vizinhas e zona atual dentro do bloco ou igual a uma delas, fica sem sinal', () => {
    expect(marketSignal(row('X', 6, [5, 6, 7], [6, 1]))).toBeUndefined();
  });
  it('outros blocos não contíguos também ficam sem sinal', () => {
    expect(marketSignal(row('A', 8, [1, 3, 2], [7, 8]))).toBe('bull');
    expect(marketSignal(row('B', 8, [1, 4, 2], [7, 8]))).toBeUndefined();
    expect(marketSignal(row('C', 1, [3, 8, 2], [1, 7]))).toBeUndefined();
    expect(marketSignal(row('D', 1, [5, 5, 6], [1, 7]))).toBeUndefined();
  });
  it('a linha não é alterada', () => {
    const copy = JSON.parse(JSON.stringify(kite));
    marketSignal(kite);
    expect(kite).toEqual(copy);
  });
});

describe('derivados do sinal seguem a nova regra (spec 0039)', () => {
  it('percentuais de Touro e Urso não contam linhas com 3 mais ativas não vizinhas', () => {
    const s = marketSignalShare([bch, kite, ff, row('BEARUSDT', 1, [5, 4, 3], [8, 1])]);
    expect(s.total).toBe(4);
    expect(s.bullCount).toBe(1);
    expect(s.bearCount).toBe(1);
    expect(s.bullPct).toBe(25);
    expect(s.bearPct).toBe(25);
  });
  it('ordenação por "Sinal": BCHUSDT e KITEUSDT vão para o fim, junto com as sem sinal', () => {
    const bear = row('BEARUSDT', 1, [5, 4, 3], [8, 1]);
    const asc = sortRows([bch, ff, kite, bear], 'signal', 'asc').map((r) => r.symbol);
    expect(asc.slice(0, 2)).toEqual(['BEARUSDT', 'FFUSDT']);
    expect(asc.slice(2).sort()).toEqual(['BCHUSDT', 'KITEUSDT']);
  });
});
