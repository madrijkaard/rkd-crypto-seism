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
/** Quantidade de entradas juntadas (selos distintos consecutivos) marcadas pela aura de sequência. */
const markedEntries = (p: number[]) => {
  const c = collapseConsecutive(p);
  const idx = new Map<number, number>();
  let k = -1;
  p.forEach((z, i) => {
    if (i === 0 || p[i - 1] !== z) k++;
    idx.set(i, k);
  });
  void c;
  return new Set(seq(p).map((i) => idx.get(i))).size;
};

describe('spec 0036: aura branca de exatamente 5 zonas em "Sobrecompra/Sobrevenda"', () => {
  it('sequência crescente com exatamente 5 zonas destaca as 5', () => {
    expect(seq([1, 2, 3, 4, 5])).toEqual(range(0, 4));
    expect(seq([3, 4, 5, 6, 7])).toEqual(range(0, 4));
  });

  it('sequência decrescente com exatamente 5 zonas destaca as 5', () => {
    expect(seq([6, 5, 4, 3, 2])).toEqual(range(0, 4));
    expect(seq([8, 7, 6, 5, 4])).toEqual(range(0, 4));
  });

  it('sequência com 5 selos e saltos continua além do primeiro ponto que cobre 5 zonas (spec 0065)', () => {
    expect(seq([1, 2, 3, 5, 7])).toEqual(range(0, 4)); // Z1..Z5 já cobre 5 zonas; Z7 continua a sequência
    expect(seq([8, 7, 6, 4, 2])).toEqual(range(0, 4)); // Z8..Z4 já cobre 5 zonas (Z5 implícito); Z2 continua a sequência
  });

  it.each([
    [[1, 5], [0, 1]],
    [[8, 4], [0, 1]],
    [[2, 4, 6], [0, 1, 2]],
    [[1, 3, 5, 7], [0, 1, 2, 3]],
    [[7, 5, 3, 1], [0, 1, 2, 3]],
    [[8, 6, 4, 2], [0, 1, 2, 3]],
    [[1, 2, 3, 4], []],
    [[4, 3, 2, 1], []],
  ] as const)('spec 0037: sequência %j com saltos destaca até cobrir 5 zonas contando as implícitas', (p, expected) => {
    expect(seq([...p])).toEqual([...expected]);
  });

  it('caso do print KAIAUSDT: Z1..Z6 destaca Z1..Z6 (spec 0065)', () => {
    const p = [1, 2, 3, 4, 5, 6, 5, 6, 5, 6, 5, 6, 5, 4];
    expect(seq(p)).toEqual(range(0, 5));
    expect(seq(p)).toContain(5);
  });

  it('caso do print KITEUSDT: Z2..Z7 destaca Z2..Z7 (spec 0065)', () => {
    const p = [1, 2, 3, 1, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 6, 7];
    expect(seq(p)).toEqual(range(8, 13));
    expect(seq(p)).toContain(13);
  });

  it.each([
    [[1, 2, 3, 4, 5, 6], range(0, 5)],
    [[1, 2, 3, 4, 5, 6, 7], range(0, 6)],
    [[1, 2, 3, 4, 5, 6, 7, 8], range(0, 7)],
    [[8, 7, 6, 5, 4, 3], range(0, 5)],
    [[8, 7, 6, 5, 4, 3, 2], range(0, 6)],
    [[8, 7, 6, 5, 4, 3, 2, 1], range(0, 7)],
  ] as const)('sequência com 6, 7 ou 8 zonas %j destaca todas as zonas até o fim da sequência (spec 0065)', (p, expected) => {
    expect(seq([...p])).toEqual([...expected]);
  });

  it('a aura não recomeça dentro da mesma sequência contínua', () => {
    expect(limitSequentialRuns(findSequentialZoneRuns([1, 2, 3, 4, 5, 6, 7, 8]), collapseConsecutive([1, 2, 3, 4, 5, 6, 7, 8]))).toEqual([[0, 4]]);
  });

  it('repetições consecutivas dentro das 5 primeiras zonas recebem a aura; a 6ª juntada também (spec 0065)', () => {
    // juntada: 1,2,3,4,5,6 → posições 0-1, 2, 3-4, 5, 6-7, 8; a 6ª juntada (posição 8) continua a sequência
    const p = [1, 1, 2, 3, 3, 4, 5, 5, 6];
    expect(seq(p)).toEqual(range(0, 8));
  });

  it('várias sequências distintas no mesmo caminho: cada uma vai até o fim da sequência (spec 0065)', () => {
    // subida 1..7 (posições 0..6), descida 7..1 (posições 6..12), subida 1..3 com saltos (2 selos)
    const p = [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 3, 5];
    // spec 0037: a subida final 1, 3, 5 (posições 12..14) cobre 5 zonas com implícitas e também é marcada
    expect(seq(p)).toEqual(range(0, 14));
    expect(markedEntries(p)).toBe(15);
  });

  it('sequências separadas por trechos curtos: só as que têm 5 selos marcam', () => {
    // subida 2..6 (5 selos), descida 6,4 (2 selos), subida 4..8 (5 selos)
    const p = [2, 3, 4, 5, 6, 4, 5, 6, 7, 8];
    expect(seq(p)).toEqual([...range(0, 4), ...range(5, 9)]);
  });

  it('em caminhos pseudoaleatórios, a aura de sequência existe sse o caminho passa no filtro e cada sequência marcada para ao cobrir 5 zonas', () => {
    let seed = 23;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 600; n++) {
      const len = Math.floor(rnd() * 24);
      const p = Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8));
      expect(seq(p).length > 0, p.join(',')).toBe(hasSequentialZones(p));
      const c = collapseConsecutive(p);
      for (const [s, e] of limitSequentialRuns(findSequentialZoneRuns(p), c)) {
        expect(Math.abs(c[e] - c[s])).toBeGreaterThanOrEqual(4);
        if (e - 1 > s) expect(Math.abs(c[e - 1] - c[s])).toBeLessThan(4);
      }
      // sincronização: direção ativa sse o último selo tem aura de sequência
      const active = activeSequentialDirection(ok(p)) !== null;
      expect(active, 'sync ' + p.join(',')).toBe(p.length > 0 && seq(p).includes(p.length - 1));
    }
  });
});

describe('spec 0036: fundo verde/vermelho sincronizado com a 5ª zona da sequência', () => {
  it('crescente: acende na 5ª zona, fica com repetição da 5ª e continua acesa na 6ª e na 7ª (spec 0065)', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4]))).toBeNull();
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5]))).toBe('up');
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5]))).toBe('row-seq-up');
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 5]))).toBe('up');
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 5, 5]))).toBe('up');
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6]))).toBe('up');
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5, 6]))).toBe('row-seq-up');
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6, 6]))).toBe('up');
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6, 7]))).toBe('up');
  });

  it('decrescente: acende na 5ª zona, fica com repetição da 5ª e continua acesa na 6ª e até a 8ª (spec 0065)', () => {
    expect(activeSequentialDirection(ok([7, 6, 5, 4]))).toBeNull();
    expect(activeSequentialDirection(ok([7, 6, 5, 4, 3]))).toBe('down');
    expect(rowHighlightClass(ok([7, 6, 5, 4, 3]))).toBe('row-seq-down');
    expect(activeSequentialDirection(ok([7, 6, 5, 4, 3, 3]))).toBe('down');
    expect(activeSequentialDirection(ok([7, 6, 5, 4, 3, 2]))).toBe('down');
    expect(rowHighlightClass(ok([7, 6, 5, 4, 3, 2]))).toBe('row-seq-down');
    expect(activeSequentialDirection(ok([8, 7, 6, 5, 4, 3, 2, 1]))).toBe('down');
  });

  it('apaga ao sair da sequência por inversão depois da 5ª zona', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 4]))).toBeNull();
    expect(activeSequentialDirection(ok([6, 5, 4, 3, 2, 3]))).toBeNull();
  });

  it('nova sequência na direção oposta acende só quando chega à sua própria 5ª zona', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 4, 3, 2]))).toBeNull();
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 4, 3, 2, 1]))).toBe('down');
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 4, 3, 2, 1, 1]))).toBe('down');
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5, 4, 3, 2, 1]))).toBe('row-seq-down');
  });

  it('spec 0037/0065: trechos com saltos acendem o fundo no ponto em que cobrem 5 zonas e seguem acesos depois', () => {
    expect(activeSequentialDirection(ok([1, 5]))).toBe('up');
    expect(activeSequentialDirection(ok([1, 3, 5, 7]))).toBe('up'); // cobriu 5 zonas em Z5; Z7 continua a sequência (spec 0065)
    expect(activeSequentialDirection(ok([8, 4]))).toBe('down');
    expect(rowHighlightClass(ok([1, 5]))).toBe('row-seq-up');
  });
});

describe('spec 0036: filtro "Sobrecompra/Sobrevenda" preservado (regra da spec 0017; coerente com a aura pela spec 0037)', () => {
  it('continua listando pares com sequência de 5 zonas em qualquer ponto e não lista trechos com menos de 5 zonas', () => {
    const rows: MonitorRow[] = [
      ok([1, 2, 3, 4, 5], 'A'),
      ok([8, 2, 3, 4, 5, 6, 7, 2], 'B'),
      ok([1, 5], 'C'),
      ok([1, 2, 3, 4], 'D'),
      ok([1, 3, 5, 7], 'E'),
      ok([3, 4, 5, 6], 'F'),
    ];
    expect(filterSequentialZones(rows, true).map((r) => r.symbol)).toEqual(['A', 'B', 'C', 'E']);
    expect(filterSequentialZones(rows, false)).toHaveLength(rows.length);
  });
});
