import { describe, it, expect } from 'vitest';
import { activeRepeatedZones, findRepeatedZoneRuns, limitRepeatedRuns, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights.js';
import { collapseConsecutive } from '../app/shared/repeated-zones.js';
import { countRepeatedOccurrences, matchesLateralTwice } from '../app/shared/lateral-occurrences.js';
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

  it('11 entradas (5x + 1 retorno, número ímpar): contorno branco até o 11º selo e tarja mantida', () => {
    const p = alt(3, 4, 11);
    expect(zoneHighlights(p).repeated).toEqual(range(0, 10));
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 10]]);
    expect(activeRepeatedZones(ok(p))).toBe(true);
    expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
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

  it('a dupla pode começar pela zona maior (Z4, Z3, Z4…) e continuar além de 5x', () => {
    const p = alt(4, 3, 13);
    expect(zoneHighlights(p).repeated).toEqual(range(0, 12));
    expect(activeRepeatedZones(ok(p))).toBe(true);
  });

  it('crescimento passo a passo: a partir da 10ª entrada o contorno e a tarja seguem em cada nova entrada da dupla', () => {
    for (let n = 10; n <= 21; n++) {
      const p = [8, ...alt(3, 4, n)];
      expect(zoneHighlights(p).repeated, p.join(',')).toEqual(range(1, n));
      expect(lastBadgeOutlined(p), p.join(',')).toBe(true);
      expect(activeRepeatedZones(ok(p)), p.join(',')).toBe(true);
      expect(rowHighlightClass(ok(p)), p.join(',')).toBe('row-rep-5x');
    }
  });

  it.each([
    [[...alt(3, 4, 11), 5]],
    [[...alt(3, 4, 12), 5]],
    [[...alt(3, 4, 13), 2]],
    [[...alt(3, 4, 16), 1]],
    [[...alt(3, 4, 12), 6]],
  ])('terceira zona fora da dupla encerra o contorno e apaga a tarja, mantendo o contorno anterior %j', (p) => {
    const end = p.length - 2; // último selo da dupla
    expect(zoneHighlights(p).repeated).toEqual(range(0, end));
    expect(zoneHighlights(p).repeated).not.toContain(p.length - 1);
    expect(activeRepeatedZones(ok(p))).toBe(false);
    expect(rowHighlightClass(ok(p))).not.toBe('row-rep-5x');
  });

  it('depois de sair da dupla, uma nova lateralização separada volta a acender a tarja ao completar 5x', () => {
    const base = [...alt(3, 4, 13), 7];
    expect(activeRepeatedZones(ok(base))).toBe(false);
    const again = [...base, ...alt(6, 5, 10)];
    expect(zoneHighlights(again).repeated).toEqual([...range(0, 12), ...range(14, 23)]);
    expect(activeRepeatedZones(ok(again))).toBe(true);
    const longer = [...again, 6, 5, 6];
    expect(zoneHighlights(longer).repeated).toEqual([...range(0, 12), ...range(14, 26)]);
    expect(activeRepeatedZones(ok(longer))).toBe(true);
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

    it('repetição no fim, permanecendo em vários candles na última zona da dupla acima de 5x: contorno e tarja seguem', () => {
      const p = [...alt(2, 3, 13), 2, 2, 2];
      expect(zoneHighlights(p).repeated).toEqual(range(0, p.length - 1));
      expect(activeRepeatedZones(ok(p))).toBe(true);
      expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
    });

    it('repetição no início: as duas posições do primeiro selo juntado recebem o contorno', () => {
      const p = [4, 4, 4, ...alt(5, 4, 12)];
      expect(collapseConsecutive(p)).toHaveLength(13);
      expect(zoneHighlights(p).repeated).toEqual(range(0, p.length - 1));
      expect(activeRepeatedZones(ok(p))).toBe(true);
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
    expect(matchesLateralTwice(ok(p))).toBe(true);
    expect(activeRepeatedZones(ok(p))).toBe(true);
  });

  it('um bloco contínuo longo (5x, 6x, 10x) continua contando 1 ocorrência no filtro "Lateralização 2x"', () => {
    for (const entries of [10, 11, 12, 15, 20, 25]) {
      const p = alt(3, 4, entries);
      expect(countRepeatedOccurrences(p), p.join(',')).toBe(1);
      expect(matchesLateralTwice(ok(p)), p.join(',')).toBe(false);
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
    // lateralização longa ativa na zona atual
    expect(rowHighlightClass(ok(alt(2, 3, 15)))).toBe('row-rep-5x');
    // sequência de sobrevenda ativa sem lateralização
    expect(rowHighlightClass(ok([6, 5, 4, 3, 2]))).toBe('row-seq-down');
  });
});

describe('spec 0062: borda de duas duplas diferentes que compartilham 1 zona na emenda', () => {
  it('Z3/Z4 × 5 seguido de Z5/Z4 × 5: a janela Z4/Z5 que começa no último Z4 da primeira dupla sobrepõe as duas', () => {
    const p = [...alt(3, 4, 10), ...alt(5, 4, 10)];
    expect(findRepeatedZoneRuns(p)).toEqual([[0, 9], [9, 18], [10, 19]]);
    // mesmo agrupamento de antes (s <= último fim): um único trecho mesclado, agora devolvido por inteiro
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 19]]);
    expect(zoneHighlights(p).repeated).toEqual(range(0, 19));
    expect(countRepeatedOccurrences(p)).toBe(1); // igual a antes: continua 1 ocorrência
    expect(activeRepeatedZones(ok(p))).toBe(true); // o último selo agora tem contorno branco
  });

  it('a segunda dupla só entra no contorno quando ela mesma completa 5 repetições', () => {
    for (const n of [1, 2, 5, 8]) {
      const p = [...alt(3, 4, 10), ...alt(5, 4, n)];
      expect(zoneHighlights(p).repeated, p.join(',')).toEqual(range(0, 9));
    }
    const full = [...alt(3, 4, 10), ...alt(5, 4, 9)];
    expect(zoneHighlights(full).repeated).toEqual(range(0, 18));
  });

  it('quando a primeira dupla termina em número ímpar, há uma zona de separação e os trechos ficam distintos', () => {
    const p = [...alt(3, 4, 11), ...alt(5, 4, 10)];
    expect(limitRepeatedRuns(findRepeatedZoneRuns(p))).toEqual([[0, 10], [11, 20]]);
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
      const runs = limitRepeatedRuns(findRepeatedZoneRuns(p));
      for (const [s, e] of runs) expect(e - s + 1, p.join(',')).toBeGreaterThanOrEqual(10);
      expect(countRepeatedOccurrences(p)).toBe(runs.length);
      const active = activeRepeatedZones(ok(p));
      expect(active, p.join(',')).toBe(lastBadgeOutlined(p));
      if (active && collapseConsecutive(p).length > 0 && zoneHighlights(p).repeated.length > 10) beyond++;
    }
    expect(beyond).toBeGreaterThan(0);
  });
});
