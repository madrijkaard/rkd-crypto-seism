import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { activeRepeatedZones, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights';
import { filterRepeatedZones, hasRepeatedZones, matchesRepeatedZones, REPEATED_ZONE_PAIRS } from '../app/shared/repeated-zones';
import type { MonitorRow } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const ok = (p: number[], symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });

describe('spec 0032: regra de "Zonas Repetidas 5x"', () => {
  it('REPEATED_ZONE_PAIRS vale 5', () => {
    expect(REPEATED_ZONE_PAIRS).toBe(5);
  });

  it.each([
    [[2, 3, 2, 3, 2, 3, 2, 3]],
    [[5, 6, 5, 6, 5, 6, 5, 6]],
    [[7, 8, 7, 8, 7, 8, 7, 8, 7]],
    [[3, 2, 3, 2, 3, 2, 3, 2, 3]],
    [[2, 2, 3, 2, 3, 3, 2, 3, 2, 3]],
  ])('4 repetições (8 ou 9 entradas alternadas) %j não ativam mais filtro, aura nem fundo amarelo', (p) => {
    expect(hasRepeatedZones(p, 4)).toBe(true); // atendia com a regra antiga de 4x
    expect(hasRepeatedZones(p)).toBe(false);
    expect(matchesRepeatedZones(ok(p))).toBe(false);
    expect(filterRepeatedZones([ok(p)], true)).toEqual([]);
    expect(zoneHighlights(p).repeated).toEqual([]);
    expect(activeRepeatedZones(ok(p))).toBe(false);
    expect(rowHighlightClass(ok(p))).toBe('');
  });

  it.each([
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3]],
    [[5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5]],
    [[7, 8, 7, 8, 7, 8, 7, 8, 7, 8, 7, 8]],
    [[3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3]],
  ])('5 repetições ou mais %j ativam o filtro e a aura; aura e fundo amarelo só até o último par completo (spec 0063)', (p) => {
    expect(hasRepeatedZones(p)).toBe(true);
    expect(filterRepeatedZones([ok(p, 'REPUSDT')], true).map((r) => r.symbol)).toEqual(['REPUSDT']);
    const complete = p.length % 2 === 0;
    const end = complete ? p.length : p.length - 1;
    expect(zoneHighlights(p).repeated).toEqual(p.map((_, i) => i).slice(0, end)); // spec 0063: só pares completos
    expect(activeRepeatedZones(ok(p))).toBe(complete);
    expect(rowHighlightClass(ok(p))).toBe(complete ? 'row-rep-5x' : '');
  });

  it('5x no meio do caminho passa no filtro e ganha aura, mas não pinta a linha se a zona atual saiu', () => {
    const p = [1, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 7, 6];
    expect(hasRepeatedZones(p)).toBe(true);
    expect(zoneHighlights(p).repeated).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(activeRepeatedZones(ok(p))).toBe(false);
    expect(rowHighlightClass(ok(p))).toBe('');
  });

  it('5x ativa que sai da alternância volta ao fundo padrão e volta ao amarelo se entrar de novo', () => {
    const seq: Array<[number[], string]> = [
      [[2, 3, 2, 3, 2, 3, 2, 3], ''],
      [[2, 3, 2, 3, 2, 3, 2, 3, 2], ''],
      [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3], 'row-rep-5x'],
      [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 5], ''],
      [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 5, 6, 5, 6, 5, 6, 5, 6], ''],
      [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6], 'row-rep-5x'],
    ];
    expect(seq.map(([p]) => rowHighlightClass(ok(p)))).toEqual(seq.map(([, c]) => c));
  });

  it('zonas não vizinhas alternando 5 vezes continuam sem valer', () => {
    expect(hasRepeatedZones([2, 4, 2, 4, 2, 4, 2, 4, 2, 4])).toBe(false);
    expect(rowHighlightClass(ok([1, 3, 1, 3, 1, 3, 1, 3, 1, 3]))).toBe('');
  });
});

describe('spec 0032: textos e classes na tela', () => {
  const html = read('static', 'index.html');
  const css = read('static', 'styles.css');
  const renderer = read('app', 'renderer', 'renderer.ts');

  it('o check-box "Lateralização" saiu e virou o botão #market-lateral na linha de status (spec 0043)', () => {
    expect(html).not.toContain('repeated-zones-filter');
    const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
    expect(status).toContain('<button type="button" id="market-lateral"');
    expect(status.indexOf('id="market-lateral"')).toBeGreaterThan(status.indexOf('id="market-resistance"'));
    expect(status.indexOf('id="market-weather"')).toBeGreaterThan(status.indexOf('id="market-lateral"'));
  });

  it('"Zonas Repetidas 4x" não aparece mais no HTML, no renderer nem no CSS', () => {
    for (const s of [html, renderer, css]) {
      expect(s).not.toContain('4x');
      expect(s).not.toContain('alterna 4 vezes');
    }
  });

  it('o selo com aura no balão de "Detalhe" mostra "Lateralização" (spec 0035)', () => {
    expect(renderer).toContain("isRepeated ? 'Lateralização' : ''");
  });

  it('o CSS usa a classe row-rep-5x com o mesmo amarelo', () => {
    expect(css).toMatch(/tbody tr\.row-rep-5x \{ background: rgba\(240, 185, 11, 0\.16\); box-shadow: inset 3px 0 0 var\(--yellow\); \}/);
    expect(css).toMatch(/tbody tr\.row-rep-5x:hover \{ background: rgba\(240, 185, 11, 0\.26\); \}/);
    expect(css).not.toContain('row-rep-4x');
  });
});
