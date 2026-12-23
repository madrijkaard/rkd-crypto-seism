import { describe, it, expect } from 'vitest';
import { activeRepeatedZones, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights.js';
import { collapseConsecutive, filterRepeatedZones, hasRepeatedZones } from '../app/shared/repeated-zones.js';
import type { MonitorRow } from '../app/shared/monitor-types.js';

const ok = (p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p?.[p.length - 1], path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const alt = (a: number, b: number, entries: number) => Array.from({ length: entries }, (_, i) => (i % 2 === 0 ? a : b));

/** O último selo do balão de "Detalhe" (última posição do caminho) tem o contorno branco de "Zonas Repetidas 5x". */
const lastBadgeOutlined = (p: number[]) => p.length > 0 && zoneHighlights(p).repeated.includes(p.length - 1);

describe('spec 0034 (corte substituído pela spec 0062): tarja amarela a partir de 5 repetições enquanto a dupla seguir repetindo', () => {
  const ckb = [8, 7, 6, 7, 6, 5, 4, 5, 4, 5, 4, 5, 4, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6];

  it('caso do print (CKBUSDT): com o Z5 final (11ª entrada, A parcial) a tarja amarela apaga e o Z5 fica sem contorno (spec 0063)', () => {
    const p = [...ckb, 5];
    expect(zoneHighlights(p).repeated).toEqual(range(13, 22)); // só os 5 pares completos da dupla Z6/Z5
    expect(zoneHighlights(p).repeated).not.toContain(23);
    expect(hasRepeatedZones(p)).toBe(true);
    expect(filterRepeatedZones([ok(p, 'CKBUSDT')], true).map((r) => r.symbol)).toEqual(['CKBUSDT']);
    expect(activeRepeatedZones(ok(p, 'CKBUSDT'))).toBe(false);
    expect(rowHighlightClass(ok(p, 'CKBUSDT'))).not.toBe('row-rep-5x');
    // o Z6 seguinte completa o 6º par: contorno e tarja voltam
    const closed = [...p, 6];
    expect(zoneHighlights(closed).repeated).toEqual(range(13, 24));
    expect(activeRepeatedZones(ok(closed, 'CKBUSDT'))).toBe(true);
    // sai da dupla para uma terceira zona: a tarja apaga e o contorno anterior permanece
    const out = [...p, 7]; // o Z5 parcial continua fora do contorno
    expect(zoneHighlights(out).repeated).toEqual(range(13, 22));
    expect(activeRepeatedZones(ok(out, 'CKBUSDT'))).toBe(false);
    expect(rowHighlightClass(ok(out, 'CKBUSDT'))).not.toBe('row-rep-5x');
  });

  it('caso do print (CKBUSDT): sem o Z5 final (10ª entrada) a tarja amarela está acesa', () => {
    expect(zoneHighlights(ckb).repeated).toEqual(range(13, 22));
    expect(lastBadgeOutlined(ckb)).toBe(true);
    expect(activeRepeatedZones(ok(ckb, 'CKBUSDT'))).toBe(true);
    expect(rowHighlightClass(ok(ckb, 'CKBUSDT'))).toBe('row-rep-5x');
  });

  it('continuação na mesma 10ª zona (vários candles repetindo a 10ª zona) mantém a tarja acesa', () => {
    for (const extra of [1, 2, 5]) {
      const p = [...ckb, ...Array(extra).fill(6)];
      expect(collapseConsecutive(p)).toHaveLength(ckb.length);
      expect(lastBadgeOutlined(p)).toBe(true);
      expect(activeRepeatedZones(ok(p, 'CKBUSDT'))).toBe(true);
      expect(rowHighlightClass(ok(p, 'CKBUSDT'))).toBe('row-rep-5x');
    }
    const q = [2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 3, 3, 3];
    expect(activeRepeatedZones(ok(q))).toBe(true);
  });

  it('transição completa: acende na 10ª, apaga na 11ª, acende de novo em região separada e apaga de novo', () => {
    const base = [8, 7, 6, 7, 6, 5, 4, 5, 4, 5, 4, 5, 4];
    const region = alt(5, 6, 12); // 5,6,5,6,... com 12 entradas
    const steps: Array<[number[], boolean, string]> = [
      [[...base, ...region.slice(0, 9)], false, '9ª entrada'],
      [[...base, ...region.slice(0, 10)], true, '10ª entrada: tarja amarela acende'],
      [[...base, ...region.slice(0, 11)], false, '11ª entrada alternada (A parcial): tarja apaga (spec 0063)'],
      [[...base, ...region.slice(0, 12)], true, '12ª entrada: tarja continua acesa (spec 0062)'],
      [[...base, ...region, 8, ...alt(2, 3, 9)], false, 'nova região separada com 9 entradas'],
      [[...base, ...region, 8, ...alt(2, 3, 10)], true, 'nova região separada completa 5x na zona atual'],
      [[...base, ...region, 8, ...alt(2, 3, 10), 3, 3], true, 'continua na mesma 10ª zona da nova região'],
      [[...base, ...region, 8, ...alt(2, 3, 11)], false, '11ª entrada da nova região (A parcial): tarja apaga (spec 0063)'],
      [[...base, ...region, 8, ...alt(2, 3, 11), 8], false, 'saída da nova região: apaga de novo'],
      [[...base, ...region, 8, ...alt(2, 3, 10), 7], false, 'saída para uma terceira zona: apaga de novo'],
    ];
    const got = steps.map(([p]) => [activeRepeatedZones(ok(p)), rowHighlightClass(ok(p)) === 'row-rep-5x']);
    expect(got).toEqual(steps.map(([, on]) => [on, on]));
    for (const [p, on] of steps) expect(lastBadgeOutlined(p), p.join(',')).toBe(on);
  });

  it('filtro continua listando a paridade com 6 ou mais repetições na zona atual', () => {
    for (const reps of [6, 7, 10]) {
      const p = alt(2, 3, reps * 2);
      expect(filterRepeatedZones([ok(p, 'REPUSDT')], true).map((r) => r.symbol)).toEqual(['REPUSDT']);
      expect(activeRepeatedZones(ok(p))).toBe(true); // spec 0062: a tarja segue enquanto a dupla repetir
    }
  });

  it('invariante de sincronia: tarja amarela acesa se e somente se o último selo tiver o contorno de repetidas', () => {
    let seed = 34;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    let on = 0;
    for (let n = 0; n < 6000; n++) {
      const len = Math.floor(rnd() * 30);
      const zones = 2 + Math.floor(rnd() * 3); // poucas zonas para gerar alternâncias longas
      const p: number[] = [];
      for (let i = 0; i < len; i++) {
        // às vezes repete a zona anterior para exercitar as repetições consecutivas
        if (i > 0 && rnd() < 0.2) p.push(p[i - 1]);
        else p.push(1 + Math.floor(rnd() * zones));
      }
      const active = activeRepeatedZones(ok(p));
      if (active) on++;
      expect(active, p.join(',')).toBe(lastBadgeOutlined(p));
    }
    expect(on).toBeGreaterThan(0);
    expect(activeRepeatedZones(ok(undefined))).toBe(false);
    expect(activeRepeatedZones(ok([]))).toBe(false);
  });
});
