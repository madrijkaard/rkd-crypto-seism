import { describe, it, expect } from 'vitest';
import { activeRepeatedZones, findRepeatedZoneRuns, limitRepeatedRuns, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights.js';
import { filterRepeatedZones, hasRepeatedZones } from '../app/shared/repeated-zones.js';
import type { MonitorRow } from '../app/shared/monitor-types.js';

const ok = (p: number[], symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const alt = (a: number, b: number, entries: number) => Array.from({ length: entries }, (_, i) => (i % 2 === 0 ? a : b));

describe('spec 0033 (corte substituído pela spec 0062): contorno branco de "Zonas Repetidas 5x" contínuo além de 5 repetições', () => {
  it('caso do print (TRUMPUSDT): 6 repetições de Z7/Z6 acendem todos os 12 selos da dupla (spec 0062)', () => {
    const p = [8, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 5, 6, 7, 6, 5];
    const h = zoneHighlights(p);
    expect(h.repeated).toEqual(range(1, 12));
    expect(h.repeated).toHaveLength(12);
    expect(h.repeated).toContain(11);
    expect(h.repeated).toContain(12);
    expect(h.repeated).not.toContain(13); // Z5 sai da dupla Z7/Z6
  });

  it.each([6, 7, 8, 10, 12])('trecho contínuo com %i repetições acende todas elas (spec 0062)', (reps) => {
    const p = alt(2, 3, reps * 2);
    expect(zoneHighlights(p).repeated).toEqual(range(0, reps * 2 - 1));
  });

  it('trecho contínuo longo no meio do caminho acende o trecho inteiro (spec 0062)', () => {
    const p = [8, 6, ...alt(2, 3, 16), 7];
    expect(zoneHighlights(p).repeated).toEqual(range(2, 17));
    expect(zoneHighlights(p).repeated).not.toContain(18);
  });

  it('três regiões separadas (5x no início, 6x no meio, 5x no fim) recebem o trecho inteiro cada (spec 0062)', () => {
    const p = [...alt(1, 2, 10), 8, ...alt(5, 6, 12), 1, ...alt(3, 4, 10)];
    const h = zoneHighlights(p).repeated;
    const start = 0;
    const mid = 11;
    const end = 11 + 12 + 1;
    expect(h).toEqual([...range(start, start + 9), ...range(mid, mid + 11), ...range(end, end + 9)]);
    expect(h).toHaveLength(32);
  });

  it('regiões com pares diferentes que só se encostam são trechos separados, cada um realçado por inteiro (spec 0062)', () => {
    // Z1/Z2 × 6 seguido direto de Z3/Z4 × 5
    const p = [...alt(1, 2, 12), ...alt(3, 4, 10)];
    expect(zoneHighlights(p).repeated).toEqual([...range(0, 11), ...range(12, 21)]);
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 11], [12, 21]]);
  });

  it('limitRepeatedRuns agrupa janelas sobrepostas e devolve cada trecho completo (spec 0062)', () => {
    const p = [8, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 5, 6, 7, 6, 5];
    expect(findRepeatedZoneRuns(p)).toEqual([[1, 10], [2, 11], [3, 12]]);
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[1, 12]]);
    expect(limitRepeatedRuns([[0, 9], [10, 19]])).toEqual([[0, 9], [10, 19]]);
    expect(limitRepeatedRuns([])).toEqual([]);
  });

  it('repetições consecutivas da mesma zona continuam juntadas e realçadas no trecho completo', () => {
    const p = [2, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3];
    // juntado: 2,3 × 6; o trecho completo cobre todas as posições 0..12, inclusive as duas do primeiro 2
    expect(zoneHighlights(p).repeated).toEqual(range(0, 12));
  });

  it('filtro continua ativo com a 6ª ou 7ª repetição na zona atual e o fundo amarelo continua aceso (spec 0062)', () => {
    for (const reps of [6, 7, 10]) {
      const p = [8, ...alt(7, 6, reps * 2)];
      expect(hasRepeatedZones(p)).toBe(true);
      expect(filterRepeatedZones([ok(p, 'TRUMPUSDT')], true).map((r) => r.symbol)).toEqual(['TRUMPUSDT']);
      expect(activeRepeatedZones(ok(p))).toBe(true);
      expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
      expect(zoneHighlights(p).repeated).toEqual(range(1, reps * 2));
    }
    // sai da alternância: volta ao fundo padrão
    const out = [8, ...alt(7, 6, 12), 4];
    expect(activeRepeatedZones(ok(out))).toBe(false);
    expect(rowHighlightClass(ok(out))).toBe('');
  });

  it('convive com "5 Zonas Sequenciais"', () => {
    // 6 repetições de Z3/Z4 e depois subida Z4, Z6, Z8
    const p = [...alt(3, 4, 12), 6, 8];
    const h = zoneHighlights(p);
    expect(h.repeated).toEqual(range(0, 11));
    expect(h.sequential).toEqual([10, 11, 12, 13]); // Z3, Z4, Z6, [Z7], Z8 cobre 6 zonas e para em Z8 (spec 0037)
    // sequência longa realça todas as zonas até o fim da sequência (spec 0065)
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 7]).sequential).toEqual(range(0, 6));
    // aura de repetidas numa região e sequência em outra
    const q = [...alt(2, 3, 14), 8, 1, 2, 3, 4, 5];
    const hq = zoneHighlights(q);
    expect(hq.repeated).toEqual(range(0, 13));
    expect(hq.sequential).toContain(q.length - 1);
  });

  it('continua coerente com o filtro em caminhos pseudoaleatórios', () => {
    let seed = 11;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 500; n++) {
      const len = Math.floor(rnd() * 24);
      const p = Array.from({ length: len }, () => 1 + Math.floor(rnd() * 5));
      const h = zoneHighlights(p);
      expect(h.repeated.length > 0, p.join(',')).toBe(hasRepeatedZones(p));
      const runs = limitRepeatedRuns(findRepeatedZoneRuns(p));
      for (const [s, e] of runs) expect(e - s + 1).toBeGreaterThanOrEqual(10); // mínimo de 5 repetições
    }
  });
});
