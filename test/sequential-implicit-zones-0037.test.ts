import { describe, it, expect } from 'vitest';
import {
  activeSequentialDirection,
  findSequentialZoneRuns,
  limitSequentialRuns,
  rowHighlightClass,
  zoneHighlights,
} from '../app/shared/zone-highlights.js';
import { collapseConsecutive, filterSequentialZones, hasSequentialZones } from '../app/shared/repeated-zones.js';
import type { MonitorRow } from '../app/shared/monitor-types.js';

const ok = (p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p?.[p.length - 1], path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const seq = (p: number[]) => zoneHighlights(p).sequential;
/** Zonas exibidas nas posições marcadas pela aura de sequência. */
const markedZones = (p: number[]) => seq(p).map((i) => p[i]);

describe('spec 0037: aura de "Sobrecompra/Sobrevenda" conta as zonas implícitas dos saltos', () => {
  it('caso do print AWEUSDT: Z7, Z6, Z4, Z3, Z2 destaca só Z7, Z6, Z4, Z3 (Z5 implícito), sem Z2', () => {
    const p = [8, 7, 8, 7, 8, 6, 7, 6, 4, 3, 2, 3, 2];
    expect(markedZones(p)).toEqual([7, 6, 4, 3]);
    expect(seq(p)).toEqual([6, 7, 8, 9]);
    expect(seq(p)).not.toContain(10); // Z2 faria a sequência cobrir 6 zonas
  });

  it('Z1, Z5 destaca Z1, Z5; Z1, Z5, Z6 destaca só Z1, Z5', () => {
    expect(seq([1, 5])).toEqual([0, 1]);
    expect(seq([1, 5, 6])).toEqual([0, 1]);
  });

  it('Z8, Z4 destaca Z8, Z4; Z8, Z4, Z3 destaca só Z8, Z4', () => {
    expect(seq([8, 4])).toEqual([0, 1]);
    expect(seq([8, 4, 3])).toEqual([0, 1]);
  });

  it('Z1, Z6 (salto que cobre 6 zonas) destaca Z1, Z6, sem Z7 seguinte', () => {
    expect(seq([1, 6])).toEqual([0, 1]);
    expect(seq([1, 6, 7])).toEqual([0, 1]);
    expect(seq([8, 3, 2])).toEqual([0, 1]);
  });

  it('casos dos prints KAIAUSDT (Z1..Z6) e KITEUSDT (Z2..Z7) continuam destacando só 5 zonas', () => {
    const kaia = [1, 2, 3, 4, 5, 6, 5, 6, 5, 6, 5, 6, 5, 4];
    expect(markedZones(kaia)).toEqual([1, 2, 3, 4, 5]);
    const kite = [1, 2, 3, 1, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 6, 7];
    expect(seq(kite)).toEqual(range(8, 12));
    expect(markedZones(kite)).toEqual([2, 3, 4, 5, 6]);
    expect(seq([1, 2, 3, 4, 5, 6])).toEqual(range(0, 4));
    expect(seq([2, 3, 4, 5, 6, 7])).toEqual(range(0, 4));
  });

  it.each([[[1, 2, 3, 4]], [[1, 3, 4]], [[8, 6, 5]], [[4, 3, 2, 1]], [[1, 4]], [[8, 5]], [[2, 4, 5]]])(
    'trecho com amplitude menor que 5 zonas %j não destaca',
    (p) => {
      expect(seq(p as number[])).toEqual([]);
      expect(hasSequentialZones(p as number[])).toBe(false);
    },
  );

  it('repetições consecutivas da zona em que a sequência cobre 5 zonas recebem a aura; a seguinte não', () => {
    // juntada: 7,6,4,3,3,2 → posições 0, 1, 2, 3-4, 5
    expect(seq([7, 6, 4, 3, 3, 2])).toEqual([0, 1, 2, 3, 4]);
    // juntada: 1,1,5,5,6 → posições 0-1, 2-3, 4
    expect(seq([1, 1, 5, 5, 6])).toEqual([0, 1, 2, 3]);
  });

  it('limitSequentialRuns corta no primeiro índice que cobre 5 zonas contando as implícitas', () => {
    const p = [7, 6, 4, 3, 2];
    expect(limitSequentialRuns(findSequentialZoneRuns(p), collapseConsecutive(p))).toEqual([[0, 3]]);
    const q = [1, 5, 6];
    expect(limitSequentialRuns(findSequentialZoneRuns(q), collapseConsecutive(q))).toEqual([[0, 1]]);
    const r = [1, 2, 3, 4];
    expect(limitSequentialRuns(findSequentialZoneRuns(r), collapseConsecutive(r))).toEqual([]);
  });
});

describe('spec 0037: várias sequências separadas no mesmo caminho', () => {
  it('cada sequência, com ou sem saltos, para no primeiro ponto que cobre 5 zonas', () => {
    // subida 1..7 (0..6) para em Z5; descida 7..1 (6..12) para em Z3; subida 1, 3, 5 (12..14) cobre 5 com implícitas
    const p = [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 3, 5];
    expect(seq(p)).toEqual([...range(0, 4), ...range(6, 10), ...range(12, 14)]);
  });

  it('sequências separadas por saltos curtos', () => {
    // subida 2..6 (0..4); descida 6, 4 cobre 3; subida 4..8 (5..9) cobre 5 em Z8
    const p = [2, 3, 4, 5, 6, 4, 5, 6, 7, 8];
    expect(seq(p)).toEqual([...range(0, 4), ...range(5, 9)]);
    // descida 8, 3 (0..1) cobre 6; subida 3, 7 (1..2) cobre 5; descida 7, 2 (2..3) cobre 6; subida 2, 6, 7 (3..5) cobre 5 em Z6
    const q = [8, 3, 7, 2, 6, 7];
    expect(seq(q)).toEqual([0, 1, 2, 3, 4]);
  });

  it('ponto de inversão pertencente a duas sequências válidas com saltos fica marcado', () => {
    expect(seq([1, 5, 1])).toEqual([0, 1, 2]);
  });
});

describe('spec 0037: fundo verde/vermelho sincronizado com o ponto em que a sequência cobre 5 zonas', () => {
  it('acende no ponto que cobre 5 zonas, inclusive com candles repetidos nessa zona', () => {
    expect(activeSequentialDirection(ok([7, 6, 4, 3]))).toBe('down');
    expect(rowHighlightClass(ok([7, 6, 4, 3]))).toBe('row-seq-down');
    expect(activeSequentialDirection(ok([7, 6, 4, 3, 3]))).toBe('down');
    expect(activeSequentialDirection(ok([1, 5]))).toBe('up');
    expect(rowHighlightClass(ok([1, 5]))).toBe('row-seq-up');
    expect(activeSequentialDirection(ok([1, 5, 5]))).toBe('up');
    expect(activeSequentialDirection(ok([8, 4]))).toBe('down');
    expect(activeSequentialDirection(ok([1, 6]))).toBe('up');
  });

  it('apaga ao avançar além do ponto que cobriu 5 zonas', () => {
    expect(activeSequentialDirection(ok([7, 6, 4, 3, 2]))).toBeNull();
    expect(rowHighlightClass(ok([7, 6, 4, 3, 2]))).toBe('');
    expect(activeSequentialDirection(ok([1, 5, 6]))).toBeNull();
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6]))).toBeNull();
    expect(activeSequentialDirection(ok([8, 4, 3]))).toBeNull();
    expect(activeSequentialDirection(ok([1, 6, 7]))).toBeNull();
  });

  it('caso AWEUSDT: a zona atual Z2 vem depois do ponto Z3 e não acende', () => {
    expect(activeSequentialDirection(ok([8, 7, 8, 7, 8, 6, 7, 6, 4, 3]))).toBe('down');
    expect(activeSequentialDirection(ok([8, 7, 8, 7, 8, 6, 7, 6, 4, 3, 2, 3, 2]))).toBeNull();
  });

  it('apaga ao inverter depois do ponto que cobriu 5 zonas', () => {
    expect(activeSequentialDirection(ok([1, 5, 4]))).toBeNull();
    expect(activeSequentialDirection(ok([7, 6, 4, 3, 4]))).toBeNull();
  });

  it('direção ativa sse o último selo tem aura de sequência (varredura pseudoaleatória)', () => {
    let seed = 37;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 800; n++) {
      const len = Math.floor(rnd() * 24);
      const p = Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8));
      const active = activeSequentialDirection(ok(p)) !== null;
      expect(active, 'sync ' + p.join(',')).toBe(p.length > 0 && seq(p).includes(p.length - 1));
    }
  });
});

describe('spec 0037: coerência entre o filtro "Sobrecompra/Sobrevenda" e a aura branca', () => {
  it('hasSequentialZones sse existe aura de sequência, em casos fixos e pseudoaleatórios', () => {
    const cases: number[][] = [
      [8, 7, 8, 7, 8, 6, 7, 6, 4, 3, 2, 3, 2], [1, 5], [1, 5, 6], [8, 4], [8, 4, 3], [1, 6], [1, 6, 7],
      [1, 2, 3, 4], [1, 3, 4], [8, 6, 5], [1, 2, 3, 4, 5, 6], [2, 3, 4, 5, 6, 7], [1, 3, 5, 7], [7, 5, 3, 1],
      [1, 5, 1], [8, 4, 8], [], [4], [3, 7, 6, 5, 4],
    ];
    let seed = 3737;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 1500; n++) {
      const len = Math.floor(rnd() * 20);
      cases.push(Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8)));
    }
    for (const p of cases) {
      expect(seq(p).length > 0, p.join(',')).toBe(hasSequentialZones(p));
    }
  });

  it('todo par listado pelo filtro tem aura branca no Detalhe', () => {
    const rows = [ok([1, 5], 'A'), ok([8, 4], 'B'), ok([1, 2, 3, 4], 'C'), ok([1, 3, 5, 7], 'D'), ok([8, 6, 5], 'E')];
    const filtered = filterSequentialZones(rows, true);
    expect(filtered.map((r) => r.symbol)).toEqual(['A', 'B', 'D']);
    for (const r of filtered) expect(zoneHighlights(r.path).sequential.length).toBeGreaterThan(0);
  });
});
