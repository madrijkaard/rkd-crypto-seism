import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { zoneHighlights } from '../app/shared/zone-highlights';

// Spec 0045: contorno verde (sobrecompra, subida) e vermelho (sobrevenda, descida) no balão do "Detalhe".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('spec 0045: direção das zonas realçadas', () => {
  it('sobrecompra: subida Z1..Z5 vai para sequentialUp', () => {
    const h = zoneHighlights([1, 2, 3, 4, 5]);
    expect(h.sequentialUp).toEqual(range(0, 4));
    expect(h.sequentialDown).toEqual([]);
  });

  it('sobrevenda: descida Z8..Z4 vai para sequentialDown', () => {
    const h = zoneHighlights([8, 7, 6, 5, 4]);
    expect(h.sequentialDown).toEqual(range(0, 4));
    expect(h.sequentialUp).toEqual([]);
  });

  it('saltos com zonas implícitas seguem a direção do trecho', () => {
    const up = zoneHighlights([2, 4, 6]);
    expect(up.sequential).toEqual(range(0, 2));
    expect(up.sequentialUp).toEqual(range(0, 2));
    const down = zoneHighlights([8, 6, 4]);
    expect(down.sequential).toEqual(range(0, 2));
    expect(down.sequentialDown).toEqual(range(0, 2));
  });

  it('continua além do ponto que cobre 5 zonas (spec 0065), com a direção do trecho', () => {
    const h = zoneHighlights([7, 6, 4, 3, 2]);
    expect(h.sequential).toEqual(range(0, 4));
    expect(h.sequentialDown).toEqual(range(0, 4));
    const u = zoneHighlights([1, 2, 3, 4, 5, 6]);
    expect(u.sequential).toEqual(range(0, 5));
    expect(u.sequentialUp).toEqual(range(0, 5));
  });

  it('repetições consecutivas juntadas recebem a mesma marcação', () => {
    const h = zoneHighlights([1, 1, 2, 3, 3, 4, 5]);
    expect(h.sequentialUp).toEqual(h.sequential);
    expect(h.sequentialUp).toEqual(range(0, 6));
  });

  it('caminho com subida e descida: cada trecho na sua direção', () => {
    const h = zoneHighlights([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    // subida realçada até Z5 (índice 4); descida começa no pivô Z5 (índice 4) e vai até Z1 (índice 8)
    expect(h.sequentialUp).toEqual(range(0, 4));
    expect(h.sequentialDown).toEqual(range(4, 8));
    const shared = h.sequentialUp.filter((i) => h.sequentialDown.includes(i));
    expect(shared).toEqual([4]);
  });

  it('sequential é sempre a união de sequentialUp e sequentialDown, e repeated não muda', () => {
    const paths = [
      [1, 2, 3, 4, 5],
      [8, 7, 6, 5, 4],
      [1, 2, 3, 4, 5, 4, 3, 2, 1],
      [2, 3, 2, 3, 2, 3, 2, 3, 2, 3],
      [8, 6, 4, 5, 7, 8],
      [2, 4, 6, 4, 2],
    ];
    for (const p of paths) {
      const h = zoneHighlights(p);
      const union = [...new Set([...h.sequentialUp, ...h.sequentialDown])].sort((a, b) => a - b);
      expect(union).toEqual(h.sequential);
    }
    expect(zoneHighlights([2, 3, 2, 3, 2, 3, 2, 3, 2, 3]).repeated).toEqual(range(0, 9));
  });
});

describe('spec 0045: classes e cores no balão do Detalhe', () => {
  const block = renderer.slice(renderer.indexOf('zoneHighlights(row.path)'), renderer.indexOf('tooltip.replaceChildren(title, path)'));

  it('renderer aplica verde ou vermelho conforme a direção e mantém branco nos demais casos', () => {
    // Spec 0077: os contornos são aplicados pelo auxiliar applyZoneAura, usado também no plano cartesiano.
    expect(block).toContain('applyZoneAura(badge, i, highlights);');
    const helper = renderer.slice(renderer.indexOf('function applyZoneAura('));
    expect(helper).toContain('highlights.sequentialUp.includes(i)');
    expect(helper).toContain('highlights.sequentialDown.includes(i)');
    expect(helper).toContain("badge.classList.add('zone-aura')");
    expect(helper).toContain("if (up && !down) badge.classList.add('zone-aura-up');");
    expect(helper).toContain("else if (down && !up) badge.classList.add('zone-aura-down');");
  });

  it('CSS: azul #4dabff para sobrecompra e laranja #ff9f1c para sobrevenda (spec 0046), só com box-shadow', () => {
    const up = css.match(/\.tt-path \.zone-badge\.zone-aura\.zone-aura-up\s*\{([^}]*)\}/)?.[1] ?? '';
    const down = css.match(/\.tt-path \.zone-badge\.zone-aura\.zone-aura-down\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(up).toContain('#4dabff');
    expect(down).toContain('#ff9f1c');
    for (const rule of [up, down]) {
      const props = rule.split(';').map((s) => s.trim().split(':')[0]).filter(Boolean);
      expect(props).toEqual(['box-shadow']);
    }
  });

  it('CSS: a regra branca da aura continua para a Lateralização e a zona pivô', () => {
    const rule = css.match(/\.tt-path \.zone-badge\.zone-aura\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/#fff|rgba\(255, 255, 255/);
  });
});
