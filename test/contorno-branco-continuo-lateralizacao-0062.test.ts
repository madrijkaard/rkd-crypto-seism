import { describe, it, expect } from 'vitest';
import { activeRepeatedZones, findCompleteRepeatedRuns, findRepeatedZoneRuns, limitRepeatedRuns, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights.js';
import { collapseConsecutive } from '../app/shared/repeated-zones.js';
import { countRepeatedOccurrences } from '../app/shared/lateral-occurrences.js';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types.js';

const ok = (p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p?.[p.length - 1], path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const alt = (a: number, b: number, entries: number) => Array.from({ length: entries }, (_, i) => (i % 2 === 0 ? a : b));
const lastBadgeOutlined = (p: number[]) => p.length > 0 && zoneHighlights(p).repeated.includes(p.length - 1);

describe('spec 0062: contorno branco contínuo na lateralização do Detalhe além de 5x', () => {
  it('5x exatas (10 entradas): contorno branco em todas as 10 e tarja amarela ativa', () => {
    const p = alt(3, 4, 10);
    expect(zoneHighlights(p).repeated).toEqual(range(0, 9));
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 9]]);
    expect(activeRepeatedZones(ok(p))).toBe(true);
    expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
  });

  it('11 entradas (5x + 1 retorno, número ímpar): o 11º selo é um A parcial, sem contorno, e a tarja apaga (spec 0063)', () => {
    const p = alt(3, 4, 11);
    expect(zoneHighlights(p).repeated).toEqual(range(0, 9));
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 10]]); // janelas mescladas ainda incluem o A parcial
    expect(activeRepeatedZones(ok(p))).toBe(false);
    expect(rowHighlightClass(ok(p))).toBe('');
  });

  it.each([
    [6, 12],
    [7, 14],
    [8, 16],
    [10, 20],
  ])('%ix (%i entradas, número par): contorno branco contínuo em todo o trecho e tarja mantida', (_reps, entries) => {
    const p = alt(6, 7, entries);
    expect(zoneHighlights(p).repeated).toEqual(range(0, entries - 1));
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, entries - 1]]);
    expect(activeRepeatedZones(ok(p))).toBe(true);
    expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
  });

  it('a dupla pode começar pela zona maior (Z4, Z3, Z4…) e continuar além de 5x, só por pares completos (spec 0063)', () => {
    const p = alt(4, 3, 13); // 6 pares completos + Z4 parcial
    expect(zoneHighlights(p).repeated).toEqual(range(0, 11));
    expect(activeRepeatedZones(ok(p))).toBe(false);
    const q = alt(4, 3, 14);
    expect(zoneHighlights(q).repeated).toEqual(range(0, 13));
    expect(activeRepeatedZones(ok(q))).toBe(true);
  });

  it('crescimento passo a passo: a partir da 10ª entrada só os pares completos (entradas pares) têm contorno no último selo e tarja (spec 0063)', () => {
    for (let n = 10; n <= 21; n++) {
      const p = [8, ...alt(3, 4, n)];
      const complete = n % 2 === 0;
      const end = complete ? n : n - 1; // último selo do último par completo
      expect(zoneHighlights(p).repeated, p.join(',')).toEqual(range(1, end));
      expect(lastBadgeOutlined(p), p.join(',')).toBe(complete);
      expect(activeRepeatedZones(ok(p)), p.join(',')).toBe(complete);
      expect(rowHighlightClass(ok(p)), p.join(',')).toBe(complete ? 'row-rep-5x' : '');
    }
  });

  it.each([
    [[...alt(3, 4, 11), 5], 9],
    [[...alt(3, 4, 12), 5], 11],
    [[...alt(3, 4, 13), 2], 11],
    [[...alt(3, 4, 16), 1], 15],
    [[...alt(3, 4, 12), 6], 11],
  ])('terceira zona fora da dupla encerra o contorno e apaga a tarja, mantendo o contorno anterior %j', (p, end) => {
    // último selo do último par completo antes da terceira zona (um A parcial antes dela fica sem contorno, spec 0063)
    expect(zoneHighlights(p).repeated).toEqual(range(0, end));
    expect(zoneHighlights(p).repeated).not.toContain(p.length - 1);
    expect(activeRepeatedZones(ok(p))).toBe(false);
    expect(rowHighlightClass(ok(p))).not.toBe('row-rep-5x');
  });

  it('depois de sair da dupla, uma nova lateralização separada volta a acender a tarja ao completar 5x', () => {
    const base = [...alt(3, 4, 13), 7]; // 6 pares completos + Z3 parcial + Z7
    expect(activeRepeatedZones(ok(base))).toBe(false);
    const again = [...base, ...alt(6, 5, 10)];
    expect(zoneHighlights(again).repeated).toEqual([...range(0, 11), ...range(14, 23)]);
    expect(activeRepeatedZones(ok(again))).toBe(true);
    const longer = [...again, 6, 5, 6]; // termina num Z6 parcial
    expect(zoneHighlights(longer).repeated).toEqual([...range(0, 11), ...range(14, 25)]);
    expect(activeRepeatedZones(ok(longer))).toBe(false);
    expect(activeRepeatedZones(ok([...longer, 5]))).toBe(true); // o Z5 completa o par
  });

  describe('repetições consecutivas da mesma zona no path bruto', () => {
    it('repetição no meio de uma lateralização acima de 5x: todas as posições repetidas recebem o contorno', () => {
      const p = [...alt(2, 3, 10), 2, 2, 3, 2, 3]; // juntado: 2,3 × 7 (14 entradas)
      expect(collapseConsecutive(p)).toHaveLength(14);
      expect(zoneHighlights(p).repeated).toEqual(range(0, p.length - 1));
      expect(zoneHighlights(p).repeated).toContain(10);
      expect(zoneHighlights(p).repeated).toContain(11);
      expect(activeRepeatedZones(ok(p))).toBe(true);
    });

    it('repetição no fim, permanecendo em vários candles no B que fechou um par completo acima de 5x: contorno e tarja seguem', () => {
      const p = [...alt(2, 3, 12), 3, 3, 3]; // juntado: 2,3 × 6
      expect(collapseConsecutive(p)).toHaveLength(12);
      expect(zoneHighlights(p).repeated).toEqual(range(0, p.length - 1));
      expect(activeRepeatedZones(ok(p))).toBe(true);
      expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
    });

    it('repetição no fim do A parcial (6 pares completos + A): sem contorno no A e sem tarja (spec 0063)', () => {
      const p = [...alt(2, 3, 13), 2, 2, 2];
      expect(zoneHighlights(p).repeated).toEqual(range(0, 11));
      expect(activeRepeatedZones(ok(p))).toBe(false);
      expect(rowHighlightClass(ok(p))).toBe('');
    });

    it('repetição no início: as posições do primeiro selo juntado recebem o contorno, sem o A parcial final (spec 0063)', () => {
      const p = [4, 4, 4, ...alt(5, 4, 12)]; // juntado: 4,5 × 6 + 4
      expect(collapseConsecutive(p)).toHaveLength(13);
      expect(zoneHighlights(p).repeated).toEqual(range(0, 13));
      expect(zoneHighlights(p).repeated).not.toContain(14);
      expect(activeRepeatedZones(ok(p))).toBe(false);
    });
  });

  it.each([
    [alt(3, 4, 8)], // 4x
    [alt(3, 4, 9)], // 4,5x
    [[3, 3, 4, 3, 4, 3, 4, 3, 4]], // 4,5x com repetição bruta
  ])('menos de 5x %j: sem contorno branco e sem tarja', (p) => {
    expect(zoneHighlights(p).repeated).toEqual([]);
    expect(activeRepeatedZones(ok(p))).toBe(false);
    expect(rowHighlightClass(ok(p))).toBe('');
  });

  it('dois blocos separados (um com mais de 5x e outro com 5x) são contornados por inteiro e contam 2 ocorrências', () => {
    const p = [...alt(1, 2, 14), 8, ...alt(5, 6, 10)];
    expect(zoneHighlights(p).repeated).toEqual([...range(0, 13), ...range(15, 24)]);
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 13], [15, 24]]);
    expect(countRepeatedOccurrences(p)).toBe(2);
    expect(ok(p).status === 'ok' && countRepeatedOccurrences(ok(p).path) >= 1).toBe(true);
    expect(activeRepeatedZones(ok(p))).toBe(true);
  });

  it('um bloco contínuo longo (5x, 6x, 10x) continua contando 1 ocorrência no filtro de Lateralização', () => {
    for (const entries of [10, 11, 12, 15, 20, 25]) {
      const p = alt(3, 4, entries);
      expect(countRepeatedOccurrences(p), p.join(',')).toBe(1);
      expect(ok(p).status === 'ok' && countRepeatedOccurrences(ok(p).path) >= 1, p.join(',')).toBe(true); // spec 0066: 1 ocorrência já entra
    }
    const raw = [2, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 3, 2, 2, 3, 2, 3];
    expect(countRepeatedOccurrences(raw)).toBe(1);
  });

  it('limitRepeatedRuns mantém a assinatura e agrupa as janelas sobrepostas no trecho completo', () => {
    expect(limitRepeatedRuns([[0, 9], [1, 10], [2, 11]])).toEqual([[0, 11]]);
    expect(limitRepeatedRuns([[0, 9], [1, 10]], 5)).toEqual([[0, 10]]);
    expect(limitRepeatedRuns([[0, 9], [10, 19]])).toEqual([[0, 9], [10, 19]]); // só se encostam: trechos diferentes
    expect(limitRepeatedRuns([])).toEqual([]);
    const windows = findRepeatedZoneRuns(alt(3, 4, 20));
    const copy = windows.map(([s, e]) => [s, e]);
    limitRepeatedRuns(windows);
    expect(windows).toEqual(copy); // não altera as janelas recebidas
  });

  it('bordas: repetitions < 1, caminho vazio ou ausente', () => {
    expect(findRepeatedZoneRuns(alt(3, 4, 12), 0)).toEqual([]);
    expect(activeRepeatedZones(ok(alt(3, 4, 12)), 0)).toBe(false);
    expect(zoneHighlights([]).repeated).toEqual([]);
    expect(zoneHighlights(undefined).repeated).toEqual([]);
    expect(activeRepeatedZones(ok(undefined))).toBe(false);
    expect(countRepeatedOccurrences(undefined)).toBe(0);
  });

  it.each(['loading', 'error', 'unavailable'] as RowStatus[])('linha com status %s continua sem tarja mesmo acima de 5x', (status) => {
    const p = alt(3, 4, 14);
    const row: MonitorRow = { symbol: 'XXXUSDT', status, path: p };
    expect(activeRepeatedZones(row)).toBe(false);
    expect(rowHighlightClass(row)).toBe('');
  });

  it('a tarja amarela continua tendo precedência sobre a sequência de 5 zonas', () => {
    // lateralização longa ativa na zona atual (7 pares completos)
    expect(rowHighlightClass(ok(alt(2, 3, 14)))).toBe('row-rep-5x');
    // 7 pares completos + A parcial: sem tarja (spec 0063)
    expect(rowHighlightClass(ok(alt(2, 3, 15)))).toBe('');
    // sequência de sobrevenda ativa sem lateralização
    expect(rowHighlightClass(ok([6, 5, 4, 3, 2]))).toBe('row-seq-down');
  });
});

describe('spec 0062: borda de duas duplas diferentes que compartilham 1 zona na emenda', () => {
  it('Z3/Z4 × 5 seguido de Z5/Z4 × 5: pela spec 0063 a segunda dupla é (Z4, Z5) a partir do Z4 compartilhado, com 5 pares completos e Z4 parcial no fim', () => {
    const p = [...alt(3, 4, 10), ...alt(5, 4, 10)];
    expect(findRepeatedZoneRuns(p)).toEqual([[0, 9], [9, 18], [10, 19]]);
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 19]]); // janelas mescladas (não usadas mais pelo contorno)
    expect(zoneHighlights(p).repeated).toEqual(range(0, 18));
    expect(countRepeatedOccurrences(p)).toBe(2); // dois trechos de pares completos (spec 0063)
    expect(activeRepeatedZones(ok(p))).toBe(false); // o Z4 final é um A parcial de (Z4, Z5)
    const closed = [...p, 5];
    expect(zoneHighlights(closed).repeated).toEqual(range(0, 20));
    expect(activeRepeatedZones(ok(closed))).toBe(true);
  });

  it('a segunda dupla só entra no contorno quando ela mesma completa 5 repetições', () => {
    for (const n of [1, 2, 5, 8]) {
      const p = [...alt(3, 4, 10), ...alt(5, 4, n)];
      expect(zoneHighlights(p).repeated, p.join(',')).toEqual(range(0, 9));
    }
    const full = [...alt(3, 4, 10), ...alt(5, 4, 9)]; // (Z4, Z5) × 5 a partir do Z4 compartilhado
    expect(zoneHighlights(full).repeated).toEqual(range(0, 18));
    expect(countRepeatedOccurrences(full)).toBe(2);
  });

  it('quando a primeira dupla termina em número ímpar, há uma zona de separação e os trechos ficam distintos', () => {
    const p = [...alt(3, 4, 11), ...alt(5, 4, 10)];
    // spec 0063: a primeira dupla tem 5 pares completos (o Z3 parcial fica fora);
    // a segunda dupla (Z5, Z4) tem 5 pares completos.
    expect(zoneHighlights(p).repeated).toEqual([...range(0, 9), ...range(11, 20)]);
    expect(countRepeatedOccurrences(p)).toBe(2);
  });
});

describe('spec 0062: invariantes em caminhos pseudoaleatórios', () => {
  it('cada trecho mesclado tem pelo menos 10 entradas, a quantidade de trechos não muda e a tarja acompanha o último selo', () => {
    let seed = 62;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    let beyond = 0;
    for (let n = 0; n < 4000; n++) {
      const len = Math.floor(rnd() * 32);
      const zones = 2 + Math.floor(rnd() * 3);
      const p: number[] = [];
      for (let i = 0; i < len; i++) {
        if (i > 0 && rnd() < 0.2) p.push(p[i - 1]);
        else p.push(1 + Math.floor(rnd() * zones));
      }
      const runs = findCompleteRepeatedRuns(p);
      for (const [s, e] of runs) {
        expect(e - s + 1, p.join(',')).toBeGreaterThanOrEqual(10);
        expect((e - s + 1) % 2, p.join(',')).toBe(0); // só pares completos
      }
      expect(countRepeatedOccurrences(p)).toBe(runs.length);
      const active = activeRepeatedZones(ok(p));
      expect(active, p.join(',')).toBe(lastBadgeOutlined(p));
      if (active && collapseConsecutive(p).length > 0 && zoneHighlights(p).repeated.length > 10) beyond++;
    }
    expect(beyond).toBeGreaterThan(0);
  });
});
