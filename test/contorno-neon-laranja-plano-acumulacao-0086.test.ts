import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartHighlightX } from '../app/shared/stack-chart';

// Spec 0086: o contorno da região de 20 a 40 zonas, entre 0% e 40% de Acumulação, no Plano cartesiano da Acumulação passa de neon branco para neon laranja.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

const rule = (selector: string): string => {
  const at = css.indexOf('\n' + selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

const NEON_ORANGE = 'box-shadow: 0 0 0 2px #ff9f1c, 0 0 8px 3px rgba(255, 159, 28, 0.95), 0 0 16px 6px rgba(255, 159, 28, 0.55)';
const NEON_WHITE = 'box-shadow: 0 0 0 1.5px #fff, 0 0 6px 2px rgba(255, 255, 255, 0.9), 0 0 12px 4px rgba(255, 255, 255, 0.45)';
const scale = (start: number, end: number) => ({ start, end, step: 1, ticks: [] as number[] });

describe('spec 0086: cor do contorno', () => {
  it('usa exatamente o neon laranja de sobrevenda (.zone-aura-down)', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-down')).toContain(NEON_ORANGE);
    expect(rule('.stack-chart-highlight')).toContain(NEON_ORANGE);
  });

  it('não usa mais o neon branco', () => {
    const r = rule('.stack-chart-highlight');
    expect(r).not.toContain(NEON_WHITE);
    expect(r).not.toContain('#fff');
    expect(r).not.toContain('inset');
  });

  it('o contorno laranja do plano de zonas (spec 0084) continua igual', () => {
    expect(rule('.zone-chart-highlight--down')).toContain('#ff9f1c');
  });

  it('os contornos brancos das zonas no "Detalhe" continuam brancos', () => {
    expect(rule('.tt-path .zone-badge.zone-aura')).toContain(NEON_WHITE);
  });
});

describe('spec 0086: restante da spec 0085 preservado', () => {
  it('mantém geometria vertical, fundo transparente, camadas e ausência de interação', () => {
    const r = rule('.stack-chart-highlight');
    for (const d of ['position: absolute', 'bottom: 0%', 'height: 40%', 'box-sizing: border-box', 'background: transparent', 'pointer-events: none', 'z-index: 0']) {
      expect(r).toContain(d);
    }
    expect(rule('.stack-chart-highlight[hidden]')).toContain('display: none');
    expect(css).not.toContain('.stack-chart-highlight::');
  });

  it('mantém o cálculo na escala dinâmica, com recorte e ocultação', () => {
    expect(stackChartHighlightX(scale(0, 80))).toEqual({ left: 0.25, width: 0.75 });
    const clipped = stackChartHighlightX(scale(0, 30))!;
    expect(clipped.left + clipped.width).toBeCloseTo(1, 10);
    expect(stackChartHighlightX(scale(0, 20))).toBeUndefined();
    expect(stackChartHighlightX(scale(80, 100))).toBeUndefined();
  });

  it('mantém um único destaque no #stack-chart, preservado e atualizado no redesenho', () => {
    expect(renderer.match(/highlight\.className = 'stack-chart-highlight'/g)).toHaveLength(1);
    expect(renderer).toContain("':scope > :not(.stack-chart-circles):not(.stack-chart-highlight)'");
    expect(renderer).toContain('const hx = stackChartHighlightX(scale);');
    const zoneBuild = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));
    expect(zoneBuild).not.toContain('stack-chart-highlight');
  });
});

describe('spec 0086: documentação', () => {
  it('o README descreve o contorno neon laranja', () => {
    expect(readme).toContain('spec 0086');
    expect(readme).toMatch(/neon orange/i);
  });
});
