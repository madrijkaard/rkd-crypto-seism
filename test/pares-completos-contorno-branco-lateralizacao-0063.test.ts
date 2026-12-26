import { describe, it, expect } from 'vitest';
import {
  activeRepeatedZones,
  findCompleteRepeatedRuns,
  rowHighlightClass,
  zoneHighlights,
} from '../app/shared/zone-highlights.js';
import { collapseConsecutive } from '../app/shared/repeated-zones.js';
import { countRepeatedOccurrences } from '../app/shared/lateral-occurrences.js';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types.js';

const ok = (p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p?.[p.length - 1], path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const alt = (a: number, b: number, entries: number) => Array.from({ length: entries }, (_, i) => (i % 2 === 0 ? a : b));

describe('spec 0063: contorno branco apenas em pares completos na lateralização do Detalhe', () => {
  const algo = [8, 7, 8, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7];

  it('caso real ALGOUSDT: 6 pares completos (Z7, Z6) com contorno nos índices 3..14; o Z7 solto final (índice 15) fica sem contorno e sem tarja', () => {
    expect(algo).toHaveLength(16);
    expect(findCompleteRepeatedRuns(algo)).toEqual([[3, 14]]);
    const h = zoneHighlights(algo).repeated;
    expect(h).toEqual(range(3, 14));
    expect(h).toHaveLength(12);
    expect(h).not.toContain(15);
    expect(activeRepeatedZones(ok(algo, 'ALGOUSDT'))).toBe(false);
    expect(rowHighlightClass(ok(algo, 'ALGOUSDT'))).toBe('');
    expect(countRepeatedOccurrences(algo)).toBe(1);
  });

  it('ALGOUSDT com um Z6 final (índice 16) completa o 7º par: contorno nos índices 3..16 e tarja acesa', () => {
    const p = [...algo, 6];
    expect(findCompleteRepeatedRuns(p)).toEqual([[3, 16]]);
    expect(zoneHighlights(p).repeated).toEqual(range(3, 16));
    expect(activeRepeatedZones(ok(p, 'ALGOUSDT'))).toBe(true);
    expect(rowHighlightClass(ok(p, 'ALGOUSDT'))).toBe('row-rep-5x');
  });

  it('alternância passo a passo da 10ª à 16ª entrada: pares completos com contorno no último selo e tarja; ímpares sem', () => {
    for (let n = 10; n <= 16; n++) {
      const p = alt(7, 6, n);
      const complete = n % 2 === 0;
      const runs = findCompleteRepeatedRuns(p);
      expect(runs, p.join(',')).toEqual([[0, complete ? n - 1 : n - 2]]);
      expect(zoneHighlights(p).repeated, p.join(',')).toEqual(range(0, complete ? n - 1 : n - 2));
      expect(zoneHighlights(p).repeated.includes(n - 1), p.join(',')).toBe(complete);
      expect(activeRepeatedZones(ok(p)), p.join(',')).toBe(complete);
      expect(rowHighlightClass(ok(p)), p.join(',')).toBe(complete ? 'row-rep-5x' : '');
    }
  });

  it('cada trecho de pares completos tem comprimento par (10, 12, 14…)', () => {
    for (let n = 10; n <= 25; n++) {
      for (const [s, e] of findCompleteRepeatedRuns(alt(2, 3, n))) {
        expect((e - s + 1) % 2).toBe(0);
        expect(e - s + 1).toBeGreaterThanOrEqual(10);
      }
    }
  });

  describe('repetições consecutivas no path bruto', () => {
    it('repetição do B que fechou um par completo (…, Z7, Z6, Z6) mantém contorno em todas as posições e tarja', () => {
      const p = [...alt(7, 6, 12), 6, 6];
      expect(collapseConsecutive(p)).toHaveLength(12);
      expect(zoneHighlights(p).repeated).toEqual(range(0, p.length - 1));
      expect(activeRepeatedZones(ok(p))).toBe(true);
      expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
    });

    it('repetição do A parcial (…, Z7, Z6, Z7, Z7) não recebe contorno nem tarja', () => {
      const p = [...alt(7, 6, 12), 7, 7];
      expect(collapseConsecutive(p)).toHaveLength(13);
      expect(zoneHighlights(p).repeated).toEqual(range(0, 11));
      expect(zoneHighlights(p).repeated).not.toContain(12);
      expect(zoneHighlights(p).repeated).not.toContain(13);
      expect(activeRepeatedZones(ok(p))).toBe(false);
      expect(rowHighlightClass(ok(p))).toBe('');
    });

    it('repetições consecutivas dentro dos pares completos continuam todas contornadas', () => {
      const p = [7, 7, 6, 7, 6, 6, 7, 6, 7, 6, 7, 6, 7, 6, 6];
      expect(collapseConsecutive(p)).toHaveLength(12);
      expect(zoneHighlights(p).repeated).toEqual(range(0, p.length - 1));
      expect(activeRepeatedZones(ok(p))).toBe(true);
    });
  });

  describe('duas duplas diferentes encostadas numa zona compartilhada', () => {
    it('(Z3, Z4) × 5 + (Z5, Z4) × 4 + Z5, começando em Z4: os dois blocos de pares completos ficam contornados sem descartar o último selo', () => {
      const p = [...alt(3, 4, 10), ...alt(5, 4, 8), 5];
      // índices 0..9: (Z3, Z4) × 5; a partir do Z4 do índice 9: (Z4, Z5) × 5, terminando no Z5 final (índice 18)
      expect(p).toHaveLength(19);
      expect(p[18]).toBe(5);
      expect(findCompleteRepeatedRuns(p)).toEqual([[0, 9], [9, 18]]);
      expect(zoneHighlights(p).repeated).toEqual(range(0, 18));
      expect(activeRepeatedZones(ok(p))).toBe(true);
      expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
      expect(countRepeatedOccurrences(p)).toBe(2);
    });

    it('a segunda dupla encostada só entra quando completa 5 pares; um A parcial dela no fim fica de fora', () => {
      const short = [...alt(3, 4, 10), ...alt(5, 4, 7)]; // (Z4, Z5) com 4 pares completos
      expect(findCompleteRepeatedRuns(short)).toEqual([[0, 9]]);
      expect(zoneHighlights(short).repeated).toEqual(range(0, 9));
      const partial = [...alt(3, 4, 10), ...alt(5, 4, 10)]; // (Z4, Z5) × 5 + Z4 parcial
      expect(findCompleteRepeatedRuns(partial)).toEqual([[0, 9], [9, 18]]);
      expect(zoneHighlights(partial).repeated).toEqual(range(0, 18));
      expect(activeRepeatedZones(ok(partial))).toBe(false);
    });

    it('duplas diferentes que só se encostam sem zona compartilhada continuam trechos separados', () => {
      const p = [...alt(1, 2, 12), ...alt(3, 4, 10)];
      expect(findCompleteRepeatedRuns(p)).toEqual([[0, 11], [12, 21]]);
      expect(countRepeatedOccurrences(p)).toBe(2);
    });
  });

  describe('contagem de ocorrências do filtro de Lateralização', () => {
    it('bloco longo com ou sem A parcial no fim conta 1 ocorrência', () => {
      for (const n of [10, 11, 12, 13, 20, 21]) {
        expect(countRepeatedOccurrences(alt(3, 4, n)), String(n)).toBe(1);
        expect(ok(alt(3, 4, n)).status === 'ok' && countRepeatedOccurrences(ok(alt(3, 4, n)).path) >= 1, String(n)).toBe(true); // spec 0066: 1 ocorrência já entra
      }
      expect(countRepeatedOccurrences(algo)).toBe(1);
    });

    it('dois blocos separados contam 2 ocorrências', () => {
      const p = [...alt(1, 2, 13), 8, ...alt(5, 6, 10)];
      expect(countRepeatedOccurrences(p)).toBe(2);
      expect(ok(p).status === 'ok' && countRepeatedOccurrences(ok(p).path) >= 1).toBe(true);
    });

    it('duplas diferentes encostadas na zona compartilhada contam 2 ocorrências (antes da spec 0063 contavam 1)', () => {
      expect(countRepeatedOccurrences([...alt(3, 4, 10), ...alt(4, 5, 10)])).toBe(2);
      expect(ok([...alt(3, 4, 10), ...alt(4, 5, 10)]).status === 'ok' && countRepeatedOccurrences(ok([...alt(3, 4, 10), ...alt(4, 5, 10)]).path) >= 1).toBe(true);
    });
  });

  it('bordas: repetitions < 1, caminho vazio ou ausente, menos de 5 pares', () => {
    expect(findCompleteRepeatedRuns(alt(3, 4, 12), 0)).toEqual([]);
    expect(findCompleteRepeatedRuns(alt(3, 4, 12), -1)).toEqual([]);
    expect(findCompleteRepeatedRuns([])).toEqual([]);
    expect(findCompleteRepeatedRuns(undefined)).toEqual([]);
    expect(findCompleteRepeatedRuns(alt(3, 4, 9))).toEqual([]);
    expect(activeRepeatedZones(ok(alt(3, 4, 12)), 0)).toBe(false);
    expect(countRepeatedOccurrences(undefined)).toBe(0);
  });

  it('repetitions diferente do padrão também exige pares completos', () => {
    expect(findCompleteRepeatedRuns(alt(3, 4, 7), 3)).toEqual([[0, 5]]);
    expect(findCompleteRepeatedRuns(alt(3, 4, 6), 3)).toEqual([[0, 5]]);
    expect(activeRepeatedZones(ok(alt(3, 4, 7)), 3)).toBe(false);
    expect(activeRepeatedZones(ok(alt(3, 4, 8)), 3)).toBe(true);
  });

  it.each(['loading', 'error', 'unavailable'] as RowStatus[])('linha com status %s continua sem tarja', (status) => {
    const row: MonitorRow = { symbol: 'XXXUSDT', status, path: alt(3, 4, 12) };
    expect(activeRepeatedZones(row)).toBe(false);
    expect(rowHighlightClass(row)).toBe('');
  });

  it('Sobrecompra/Sobrevenda seguem a spec 0065 (contorno até o fim da sequência)', () => {
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 7]).sequential).toEqual(range(0, 6));
    expect(zoneHighlights([6, 5, 4, 3, 2]).sequentialDown).toEqual(range(0, 4));
  });

  it('invariantes pseudoaleatórios: trechos pares, contagem igual ao número de trechos e tarja acompanhando o último selo', () => {
    let seed = 63;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    let partialEnds = 0;
    for (let n = 0; n < 4000; n++) {
      const len = Math.floor(rnd() * 32);
      const zones = 2 + Math.floor(rnd() * 3);
      const p: number[] = [];
      for (let i = 0; i < len; i++) {
        if (i > 0 && rnd() < 0.2) p.push(p[i - 1]);
        else p.push(1 + Math.floor(rnd() * zones));
      }
      const runs = findCompleteRepeatedRuns(p);
      for (const [s, e] of runs) expect((e - s + 1) % 2, p.join(',')).toBe(0);
      expect(countRepeatedOccurrences(p)).toBe(runs.length);
      const outlined = p.length > 0 && zoneHighlights(p).repeated.includes(p.length - 1);
      expect(activeRepeatedZones(ok(p)), p.join(',')).toBe(outlined);
      const seq = collapseConsecutive(p);
      if (seq.length % 2 === 1 && zoneHighlights(p).repeated.length >= 10 && !outlined) partialEnds++;
    }
    expect(partialEnds).toBeGreaterThan(0);
  });
});
