import { describe, it, expect } from 'vitest';
import { filterRows, normalizeFilter } from '../app/shared/table-filter';
import type { MonitorRow } from '../app/shared/monitor-types';

const ok = (symbol: string): MonitorRow => ({ symbol, status: 'ok', dailyChangePct: 1, zone: 3, lastExtreme: 'top', sinceExtremePct: 10, path: [3] });

const rows: MonitorRow[] = [
  ok('ETHUSDT'),
  { symbol: 'XMRUSDT', status: 'unavailable' },
  ok('BTCUSDT'),
  { symbol: 'AAAUSDT', status: 'loading' },
  ok('SOLUSDT'),
  ok('币安人生USDT'),
];
const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);

describe('filtro de paridades', () => {
  it('texto vazio ou só com espaços devolve todas as linhas', () => {
    expect(syms(filterRows(rows, ''))).toEqual(syms(rows));
    expect(syms(filterRows(rows, '   '))).toEqual(syms(rows));
    expect(syms(filterRows(rows, undefined))).toEqual(syms(rows));
  });
  it('busca por substring sem diferenciar maiúsculas', () => {
    expect(syms(filterRows(rows, 'sol'))).toEqual(['SOLUSDT']);
    expect(syms(filterRows(rows, 'eth'))).toEqual(['ETHUSDT']);
    expect(syms(filterRows(rows, 'usdt'))).toHaveLength(rows.length);
    expect(syms(filterRows(rows, 'AA'))).toEqual(['AAAUSDT']);
  });
  it('ignora espaços nas pontas', () => {
    expect(normalizeFilter('  sol ')).toBe('SOL');
    expect(syms(filterRows(rows, '  btc  '))).toEqual(['BTCUSDT']);
  });
  it('paridades indisponíveis e carregando também são filtradas', () => {
    expect(syms(filterRows(rows, 'xmr'))).toEqual(['XMRUSDT']);
    expect(syms(filterRows(rows, 'aaa'))).toEqual(['AAAUSDT']);
  });
  it('funciona com paridades de caracteres não latinos', () => {
    expect(syms(filterRows(rows, '币安'))).toEqual(['币安人生USDT']);
  });
  it('preserva a ordem recebida', () => {
    const reversed = [...rows].reverse();
    expect(syms(filterRows(reversed, 'usdt'))).toEqual(syms(reversed));
  });
  it('texto sem correspondência devolve lista vazia', () => {
    expect(filterRows(rows, 'zzz')).toEqual([]);
  });
  it('não altera a lista original', () => {
    const copy = syms(rows);
    const out = filterRows(rows, '');
    expect(out).not.toBe(rows);
    filterRows(rows, 'sol');
    expect(syms(rows)).toEqual(copy);
  });
});
