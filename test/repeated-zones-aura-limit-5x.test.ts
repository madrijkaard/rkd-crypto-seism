import { describe, it, expect } from 'vitest';
import { activeRepeatedZones, findRepeatedZoneRuns, limitRepeatedRuns, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights.js';
import { filterRepeatedZones, hasRepeatedZones } from '../app/shared/repeated-zones.js';
import type { MonitorRow } from '../app/shared/monitor-types.js';

const ok = (p: number[], symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const alt = (a: number, b: number, entries: number) => Array.from({ length: entries }, (_, i) => (i % 2 === 0 ? a : b));

describe('spec 0033: contorno branco de "Zonas Repetidas 5x" limitado a 5 repetições', () => {
  it('caso do print (TRUMPUSDT): 6 repetições de Z7/Z6 acendem só os 10 primeiros selos', () => {
    const p = [8, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 5, 6, 7, 6, 5];
    const h = zoneHighlights(p);
    expect(h.repeated).toEqual(range(1, 10));
    expect(h.repeated).toHaveLength(10);
    expect(h.repeated).not.toContain(11);
    expect(h.repeated).not.toContain(12);
  });

  it.each([6, 7, 8, 10, 12])('trecho contínuo com %i repetições acende só as 5 primeiras, sem recomeçar colado', (reps) => {
    const p = alt(2, 3, reps * 2);
    expect(zoneHighlights(p).repeated).toEqual(range(0, 9));
  });

  it('trecho contínuo longo no meio do caminho acende só as 5 primeiras repetições do trecho', () => {
    const p = [8, 6, ...alt(2, 3, 16), 7];
    expect(zoneHighlights(p).repeated).toEqual(range(2, 11));
  });

  it('três regiões separadas (5x no início, 6x no meio, 5x no fim) recebem 10 selos cada', () => {
    const p = [...alt(1, 2, 10), 8, ...alt(5, 6, 12), 1, ...alt(3, 4, 10)];
    const h = zoneHighlights(p).repeated;
    const start = 0;
    const mid = 11;
    const end = 11 + 12 + 1;
    expect(h).toEqual([...range(start, start + 9), ...range(mid, mid + 9), ...range(end, end + 9)]);
    expect(h).toHaveLength(30);
  });

  it('regiões com pares diferentes que só se encostam são trechos separados, cada um com até 10 selos', () => {
    // Z1/Z2 × 6 seguido direto de Z3/Z4 × 5
    const p = [...alt(1, 2, 12), ...alt(3, 4, 10)];
    expect(zoneHighlights(p).repeated).toEqual([...range(0, 9), ...range(12, 21)]);
  });

  it('limitRepeatedRuns agrupa janelas sobrepostas e limita cada trecho', () => {
    const p = [8, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 5, 6, 7, 6, 5];
    expect(findRepeatedZoneRuns(p)).toEqual([[1, 10], [2, 11], [3, 12]]);
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[1, 10]]);
    expect(limitRepeatedRuns([[0, 9], [10, 19]])).toEqual([[0, 9], [10, 19]]);
    expect(limitRepeatedRuns([])).toEqual([]);
  });

  it('repetições consecutivas da mesma zona continuam juntadas dentro do limite', () => {
    const p = [2, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3];
    // juntado: 2,3 × 6; as 5 primeiras repetições cobrem as posições 0..10
    expect(zoneHighlights(p).repeated).toEqual(range(0, 10));
  });

  it('filtro continua ativo com a 6ª ou 7ª repetição na zona atual, mas o fundo amarelo apaga (spec 0034)', () => {
    for (const reps of [6, 7, 10]) {
      const p = [8, ...alt(7, 6, reps * 2)];
      expect(hasRepeatedZones(p)).toBe(true);
      expect(filterRepeatedZones([ok(p, 'TRUMPUSDT')], true).map((r) => r.symbol)).toEqual(['TRUMPUSDT']);
      expect(activeRepeatedZones(ok(p))).toBe(false);
      expect(rowHighlightClass(ok(p))).toBe('');
      expect(zoneHighlights(p).repeated).toEqual(range(1, 10));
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
    expect(h.repeated).toEqual(range(0, 9));
    expect(h.sequential).toEqual([10, 11, 12, 13]); // Z3, Z4, Z6, [Z7], Z8 cobre 6 zonas e para em Z8 (spec 0037)
    // sequência longa realça só as 5 primeiras zonas (spec 0036)
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 7]).sequential).toEqual(range(0, 4));
    // aura de repetidas numa região e sequência em outra
    const q = [...alt(2, 3, 14), 8, 1, 2, 3, 4, 5];
    const hq = zoneHighlights(q);
    expect(hq.repeated).toEqual(range(0, 9));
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
      for (const [s, e] of runs) expect(e - s + 1).toBeLessThanOrEqual(10);
    }
  });
});
