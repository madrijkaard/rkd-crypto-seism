import { describe, it, expect } from 'vitest';
import { sortRows } from '../app/shared/table-sort';
import type { MonitorRow } from '../app/shared/monitor-types';

const ok = (symbol: string, dailyChangePct: number | undefined, zone: number, lastExtreme: 'top' | 'bottom', sinceExtremePct: number): MonitorRow =>
  ({ symbol, status: 'ok', dailyChangePct, zone, lastExtreme, sinceExtremePct, path: [zone] });

const rows: MonitorRow[] = [
  ok('ETHUSDT', 2.5, 6, 'top', 10),
  { symbol: 'XMRUSDT', status: 'unavailable' },
  ok('BTCUSDT', -1.2, 3, 'bottom', 50),
  { symbol: 'AAAUSDT', status: 'loading' },
  ok('SOLUSDT', 0.4, 3, 'top', 99.5),
  ok('ADAUSDT', undefined, 8, 'bottom', 0.5),
];
const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);

describe('ordenação da tabela', () => {
  it('paridade em ordem alfabética (indisponíveis também têm nome e entram na ordem)', () => {
    expect(syms(sortRows(rows, 'symbol', 'asc'))).toEqual(['AAAUSDT', 'ADAUSDT', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XMRUSDT']);
    expect(syms(sortRows(rows, 'symbol', 'desc'))).toEqual(['XMRUSDT', 'SOLUSDT', 'ETHUSDT', 'BTCUSDT', 'ADAUSDT', 'AAAUSDT']);
  });
  it('variação do dia: numérica, sem valor sempre no fim', () => {
    expect(syms(sortRows(rows, 'dailyChange', 'asc'))).toEqual(['BTCUSDT', 'SOLUSDT', 'ETHUSDT', 'AAAUSDT', 'ADAUSDT', 'XMRUSDT']);
    expect(syms(sortRows(rows, 'dailyChange', 'desc'))).toEqual(['ETHUSDT', 'SOLUSDT', 'BTCUSDT', 'AAAUSDT', 'ADAUSDT', 'XMRUSDT']);
  });
  it('zona: numérica com desempate pela paridade', () => {
    expect(syms(sortRows(rows, 'zone', 'asc'))).toEqual(['BTCUSDT', 'SOLUSDT', 'ETHUSDT', 'ADAUSDT', 'AAAUSDT', 'XMRUSDT']);
    expect(syms(sortRows(rows, 'zone', 'desc'))).toEqual(['ADAUSDT', 'ETHUSDT', 'BTCUSDT', 'SOLUSDT', 'AAAUSDT', 'XMRUSDT']);
  });
  it('último extremo: fundo antes de topo no crescente', () => {
    expect(syms(sortRows(rows, 'lastExtreme', 'asc'))).toEqual(['ADAUSDT', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AAAUSDT', 'XMRUSDT']);
    expect(syms(sortRows(rows, 'lastExtreme', 'desc')).slice(0, 2)).toEqual(['ETHUSDT', 'SOLUSDT']);
  });
  it('percentual desde o extremo', () => {
    expect(syms(sortRows(rows, 'sinceExtreme', 'desc'))).toEqual(['SOLUSDT', 'BTCUSDT', 'ETHUSDT', 'ADAUSDT', 'AAAUSDT', 'XMRUSDT']);
  });
  it('não altera a lista original', () => {
    const copy = syms(rows);
    sortRows(rows, 'zone', 'asc');
    expect(syms(rows)).toEqual(copy);
  });
});
