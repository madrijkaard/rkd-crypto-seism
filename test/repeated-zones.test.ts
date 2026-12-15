import { describe, it, expect } from 'vitest';
import { collapseConsecutive, filterRepeatedZones, hasRepeatedZones, matchesRepeatedZones } from '../app/shared/repeated-zones';
import type { MonitorRow } from '../app/shared/monitor-types';

const rep = (a: number, b: number, n: number) => Array.from({ length: n }, () => [a, b]).flat();

const ok = (symbol: string, path?: number[]): MonitorRow => ({ symbol, status: 'ok', zone: 3, path });
const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);

describe('detecção de zonas repetidas 4x', () => {
  it('os três exemplos do usuário atendem', () => {
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3, 2, 3])).toBe(true);
    expect(hasRepeatedZones([5, 6, 5, 6, 5, 6, 5, 6])).toBe(true);
    expect(hasRepeatedZones([7, 8, 7, 8, 7, 8, 7, 8])).toBe(true);
  });
  it('mais de 4 repetições também atendem', () => {
    expect(hasRepeatedZones(rep(2, 3, 6))).toBe(true);
  });
  it('ordem invertida do par atende', () => {
    expect(hasRepeatedZones(rep(3, 2, 4))).toBe(true);
  });
  it('só 3 repetições não atende', () => {
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3])).toBe(false);
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3, 2])).toBe(false);
  });
  it('zonas não vizinhas (Z2/Z4) não atendem', () => {
    expect(hasRepeatedZones(rep(2, 4, 4))).toBe(false);
    expect(hasRepeatedZones(rep(1, 8, 5))).toBe(false);
  });
  it('junta entradas consecutivas iguais antes de comparar', () => {
    expect(collapseConsecutive([2, 2, 3, 2, 3, 3, 3, 2, 3, 2, 3])).toEqual([2, 3, 2, 3, 2, 3, 2, 3]);
    expect(hasRepeatedZones([2, 2, 3, 2, 3, 3, 3, 2, 3, 2, 3])).toBe(true);
    expect(hasRepeatedZones([2, 2, 2, 2, 2, 2, 2, 2])).toBe(false);
  });
  it('histórico vazio, ausente ou curto não atende', () => {
    expect(hasRepeatedZones([])).toBe(false);
    expect(hasRepeatedZones(undefined)).toBe(false);
    expect(hasRepeatedZones([2, 3])).toBe(false);
  });
  it('padrão no meio do histórico atende', () => {
    expect(hasRepeatedZones([1, 4, 5, 6, 5, 6, 5, 6, 5, 6, 8, 2])).toBe(true);
    expect(hasRepeatedZones([1, 4, 5, 6, 5, 6, 5, 6, 5, 7, 8])).toBe(false);
  });
  it('alternância entre pares diferentes não atende', () => {
    expect(hasRepeatedZones([2, 3, 2, 3, 4, 3, 4, 3, 4, 3])).toBe(false);
  });
  it('não altera o histórico recebido', () => {
    const p = [2, 2, 3, 2, 3, 2, 3, 2, 3];
    const copy = [...p];
    hasRepeatedZones(p);
    expect(p).toEqual(copy);
  });
});

describe('filtro de linhas por zonas repetidas 4x', () => {
  const rows: MonitorRow[] = [
    ok('ETHUSDT', [2, 3, 2, 3, 2, 3, 2, 3]),
    { symbol: 'XMRUSDT', status: 'unavailable' },
    ok('BTCUSDT', [1, 2, 3, 4]),
    ok('SOLUSDT', rep(7, 8, 4)),
    { symbol: 'AAAUSDT', status: 'loading' },
  ];
  it('desativado devolve todas as linhas', () => {
    expect(syms(filterRepeatedZones(rows, false))).toEqual(syms(rows));
  });
  it('ativado mantém só as linhas ok com o fenômeno, na ordem recebida', () => {
    expect(syms(filterRepeatedZones(rows, true))).toEqual(['ETHUSDT', 'SOLUSDT']);
    expect(matchesRepeatedZones({ symbol: 'ZUSDT', status: 'error', path: rep(2, 3, 4) })).toBe(false);
  });
  it('não altera a lista original', () => {
    const copy = [...rows];
    filterRepeatedZones(rows, true);
    filterRepeatedZones(rows, false);
    expect(rows).toEqual(copy);
  });
});
