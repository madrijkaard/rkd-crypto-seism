import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { zoneHighlights } from '../app/shared/zone-highlights';

// Spec 0046: contorno azul (sobrecompra) e laranja (sobrevenda), mais intenso, no balão do "Detalhe";
// a interseção entre sobrecompra e sobrevenda fica com contorno branco.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const ruleOf = (selector: string) => {
  const esc = selector.replace(/[.*+?^()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(esc + '\\s*\\{([^}]*)\\}'))?.[1] ?? '';
};
const up = ruleOf('.tt-path .zone-badge.zone-aura.zone-aura-up');
const down = ruleOf('.tt-path .zone-badge.zone-aura.zone-aura-down');
const white = ruleOf('.tt-path .zone-badge.zone-aura');

describe('spec 0046: novas cores e intensidade do contorno', () => {
  it('sobrecompra: contorno azul #4dabff com anel de 2 px e brilho reforçado', () => {
    expect(up).toContain('0 0 0 2px #4dabff');
    expect(up).toContain('rgba(77, 171, 255, 0.95)');
    expect(up).toContain('rgba(77, 171, 255, 0.55)');
  });

  it('sobrevenda: contorno laranja #ff9f1c com anel de 2 px e brilho reforçado', () => {
    expect(down).toContain('0 0 0 2px #ff9f1c');
    expect(down).toContain('rgba(255, 159, 28, 0.95)');
    expect(down).toContain('rgba(255, 159, 28, 0.55)');
  });

  it('não usa mais o verde #26a69a nem o vermelho #ef5350 nesses contornos', () => {
    expect(up).not.toContain('#26a69a');
    expect(up).not.toContain('38, 166, 154');
    expect(down).not.toContain('#ef5350');
    expect(down).not.toContain('239, 83, 80');
  });

  it('o contorno branco da Lateralização e da interseção continua igual', () => {
    expect(white).toContain('0 0 0 1.5px #fff');
    expect(white).toContain('rgba(255, 255, 255, 0.9)');
  });

  it('as regras novas usam só box-shadow', () => {
    for (const rule of [up, down]) {
      const props = rule.split(';').map((s) => s.trim().split(':')[0]).filter(Boolean);
      expect(props).toEqual(['box-shadow']);
    }
  });

  it('renderer continua aplicando as classes de direção como na spec 0045', () => {
    expect(renderer).toContain("if (up && !down) badge.classList.add('zone-aura-up');");
    expect(renderer).toContain("else if (down && !up) badge.classList.add('zone-aura-down');");
  });
});

describe('spec 0046: interseção entre sobrecompra e sobrevenda', () => {
  const p = [1, 2, 3, 4, 5, 4, 3, 2, 1];
  const h = zoneHighlights(p);

  it('Z1..Z5 da subida estão em sequentialUp (posições 0 a 4)', () => {
    expect(h.sequentialUp).toEqual(range(0, 4));
    expect(p.slice(0, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('Z5..Z1 da descida estão em sequentialDown (posições 4 a 8)', () => {
    expect(h.sequentialDown).toEqual(range(4, 8));
    expect(p.slice(4)).toEqual([5, 4, 3, 2, 1]);
  });

  it('a interseção é só o Z5 (posição 4), presente nas duas direções', () => {
    const shared = h.sequentialUp.filter((i) => h.sequentialDown.includes(i));
    expect(shared).toEqual([4]);
    expect(p[4]).toBe(5);
  });

  it('Z1..Z4 são só sobrecompra e os Z4..Z1 finais são só sobrevenda', () => {
    for (const i of range(0, 3)) {
      expect(h.sequentialUp).toContain(i);
      expect(h.sequentialDown).not.toContain(i);
    }
    for (const i of range(5, 8)) {
      expect(h.sequentialDown).toContain(i);
      expect(h.sequentialUp).not.toContain(i);
    }
  });

  it('renderer deixa a interseção só com zone-aura (branco)', () => {
    // Spec 0077: os contornos são aplicados pelo auxiliar applyZoneAura.
    const block = renderer.slice(renderer.indexOf('zoneHighlights(row.path)'), renderer.indexOf('tooltip.replaceChildren(title, path)'));
    expect(block).toContain('applyZoneAura(badge, i, highlights);');
    const helper = renderer.slice(renderer.indexOf('function applyZoneAura('));
    expect(helper).toContain("badge.classList.add('zone-aura');");
    expect(helper).toContain("if (up && !down) badge.classList.add('zone-aura-up');");
    expect(helper).toContain("else if (down && !up) badge.classList.add('zone-aura-down');");
    expect(block).not.toMatch(/if \(up && down\)/);
  });

  it('caso inverso: fim de sobrevenda e início de sobrecompra também é interseção', () => {
    const q = [8, 7, 6, 5, 4, 5, 6, 7, 8];
    const hq = zoneHighlights(q);
    const shared = hq.sequentialUp.filter((i) => hq.sequentialDown.includes(i));
    expect(shared).toEqual([4]);
    expect(q[4]).toBe(4);
  });
});
