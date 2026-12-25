import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { zoneHighlights } from '../app/shared/zone-highlights';

// Spec 0089: cores de contorno das zonas (azul na sobrecompra, laranja na sobrevenda, branco na lateralização)
// no painel flutuante #stack-chart-detail do Plano cartesiano da Acumulação.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const rule = (selector: string): string => {
  const at = css.indexOf('\n' + selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

const WHITE = 'box-shadow: 0 0 0 1.5px #fff, 0 0 6px 2px rgba(255, 255, 255, 0.9), 0 0 12px 4px rgba(255, 255, 255, 0.45)';
const BLUE = 'box-shadow: 0 0 0 2px #4dabff, 0 0 8px 3px rgba(77, 171, 255, 0.95), 0 0 16px 6px rgba(77, 171, 255, 0.55)';
const ORANGE = 'box-shadow: 0 0 0 2px #ff9f1c, 0 0 8px 3px rgba(255, 159, 28, 0.95), 0 0 16px 6px rgba(255, 159, 28, 0.55)';

/** Mesma escolha de classes feita por applyZoneAura. */
function auraColor(i: number, h: ReturnType<typeof zoneHighlights>): 'none' | 'white' | 'blue' | 'orange' {
  const rep = h.repeated.includes(i);
  const seq = h.sequential.includes(i);
  if (!rep && !seq) return 'none';
  const up = h.sequentialUp.includes(i);
  const down = h.sequentialDown.includes(i);
  if (up && !down) return 'blue';
  if (down && !up) return 'orange';
  return 'white';
}
const colors = (p: number[]) => p.map((_, i) => auraColor(i, zoneHighlights(p)));

describe('spec 0089: sem override por ID', () => {
  it('não existe mais a regra #stack-chart-detail .tt-path .zone-badge.zone-aura', () => {
    expect(css).not.toContain('#stack-chart-detail .tt-path .zone-badge.zone-aura');
  });

  it('nenhuma regra por ID de #stack-chart-detail ou #zone-chart-detail estiliza .zone-aura', () => {
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith('@'));
    const bad = selectors.filter((s) => /#(stack|zone)-chart-detail\b/.test(s) && /zone-aura/.test(s));
    expect(bad).toEqual([]);
  });

  it('mantém a regra de posicionamento do painel #stack-chart-detail', () => {
    const r = rule('#stack-chart-detail.stack-chart-detail');
    for (const d of ['position: absolute', 'left: 50%', 'top: 12px', 'translateX(-50%)', 'z-index: 20', 'pointer-events: auto']) expect(r).toContain(d);
  });
});

describe('spec 0089: regras canônicas de .tt-path', () => {
  it('branco na lateralização', () => {
    expect(rule('.tt-path .zone-badge.zone-aura')).toContain(WHITE);
  });

  it('azul #4dabff na sobrecompra', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-up')).toContain(BLUE);
  });

  it('laranja #ff9f1c na sobrevenda', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-down')).toContain(ORANGE);
  });
});

describe('spec 0089: mesma estrutura nos três lugares', () => {
  const stack = renderer.slice(renderer.indexOf('function renderStackDetail('), renderer.indexOf('function openStackChart('));
  const zone = renderer.slice(renderer.indexOf('function renderZoneDetail('), renderer.indexOf('function openZoneChart('));
  const tooltip = renderer.slice(renderer.indexOf("path.className = 'tt-path';"), renderer.indexOf('tooltip.replaceChildren(title, path);'));

  it('o painel do Plano cartesiano da Acumulação usa .tt-path, zoneHighlights e applyZoneAura', () => {
    expect(stack).toContain("path.className = 'tt-path';");
    expect(stack).toContain('zoneHighlights(p.countedZones)');
    expect(stack).toContain('applyZoneAura(badge, i, highlights);');
  });

  it('o painel do Plano cartesiano de Zonas e Acumulação usa .tt-path, zoneHighlights e applyZoneAura', () => {
    expect(zone).toContain("path.className = 'tt-path';");
    expect(zone).toContain('zoneHighlights(p.countedZones)');
    expect(zone).toContain('applyZoneAura(badge, i, highlights);');
  });

  it('o tooltip "Detalhe" usa .tt-path, zoneHighlights e applyZoneAura', () => {
    expect(tooltip).toContain('zoneHighlights(row.path)');
    expect(tooltip).toContain('applyZoneAura(badge, i, highlights);');
  });

  it('applyZoneAura escolhe azul só na subida e laranja só na descida; o resto fica branco', () => {
    const fn = renderer.slice(renderer.indexOf('function applyZoneAura('), renderer.indexOf('function applyZoneAura(') + 1200);
    expect(fn).toContain("if (up && !down) badge.classList.add('zone-aura-up');");
    expect(fn).toContain("else if (down && !up) badge.classList.add('zone-aura-down');");
  });
});

describe('spec 0089: classificação dos padrões reportados', () => {
  it('Z1..Z6 crescente: sobrecompra, contorno azul', () => {
    const p = [1, 2, 3, 4, 5, 6];
    const h = zoneHighlights(p);
    expect(h.sequentialUp).toEqual([0, 1, 2, 3, 4, 5]);
    expect(h.sequentialDown).toEqual([]);
    expect(colors(p)).toEqual(['blue', 'blue', 'blue', 'blue', 'blue', 'blue']);
  });

  it('Z8..Z4 decrescente: sobrevenda, contorno laranja', () => {
    const p = [8, 7, 6, 5, 4];
    const h = zoneHighlights(p);
    expect(h.sequentialDown).toEqual([0, 1, 2, 3, 4]);
    expect(h.sequentialUp).toEqual([]);
    expect(colors(p)).toEqual(['orange', 'orange', 'orange', 'orange', 'orange']);
  });

  it('Z8..Z4 seguida de repetições Z4/Z5: laranja na descida e branco na lateralização', () => {
    const p = [8, 7, 6, 5, 4, 5, 4, 5, 4, 5, 4, 5, 4];
    const h = zoneHighlights(p);
    expect(h.sequentialDown).toEqual([0, 1, 2, 3, 4]);
    expect(h.repeated.length).toBeGreaterThan(0);
    expect(h.repeated.every((i) => i >= 3)).toBe(true);
    const c = colors(p);
    expect(c.slice(0, 3)).toEqual(['orange', 'orange', 'orange']);
    // posições só de lateralização ficam brancas
    const onlyRepeated = h.repeated.filter((i) => !h.sequential.includes(i));
    expect(onlyRepeated.length).toBeGreaterThan(0);
    for (const i of onlyRepeated) expect(c[i]).toBe('white');
    expect(c).not.toContain('blue');
  });
});
