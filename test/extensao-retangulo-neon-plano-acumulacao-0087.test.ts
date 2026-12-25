import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartHighlightX, stackChartXScale, STACK_CHART_HIGHLIGHT_FROM, STACK_CHART_HIGHLIGHT_TO } from '../app/shared/stack-chart';

// Spec 0087: o retângulo neon laranja do Plano cartesiano da Acumulação é estendido horizontalmente de 20 até 80 zonas percorridas.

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

const scale = (start: number, end: number) => ({ start, end, step: 1, ticks: [] as number[] });
const NEON_ORANGE = 'box-shadow: 0 0 0 2px #ff9f1c, 0 0 8px 3px rgba(255, 159, 28, 0.95), 0 0 16px 6px rgba(255, 159, 28, 0.55)';

describe('spec 0087: limites do retângulo', () => {
  it('vai de 20 até 80 zonas percorridas', () => {
    expect(STACK_CHART_HIGHLIGHT_FROM).toBe(20);
    expect(STACK_CHART_HIGHLIGHT_TO).toBe(80);
  });
});

describe('spec 0087: escala dinâmica', () => {
  it('mostra a região completa quando scale.end >= 80 e scale.start <= 20', () => {
    expect(stackChartHighlightX(scale(0, 80))).toEqual({ left: 0.25, width: 0.75 });
    const r = stackChartHighlightX(scale(0, 120))!;
    expect(r.left).toBeCloseTo(20 / 120, 10);
    expect(r.left + r.width).toBeCloseTo(80 / 120, 10);
    const r2 = stackChartHighlightX(scale(20, 80))!;
    expect(r2.left).toBe(0);
    expect(r2.width).toBeCloseTo(1, 10);
  });

  it('recorta à direita quando 20 < scale.end < 80, inclusive entre 40 e 80', () => {
    for (const end of [30, 40, 60, 79]) {
      const r = stackChartHighlightX(scale(0, end))!;
      expect(r.left).toBeCloseTo(20 / end, 10);
      expect(r.left + r.width).toBeCloseTo(1, 10);
    }
  });

  it('fica oculto quando scale.end <= 20, inclusive sem pontos', () => {
    expect(stackChartHighlightX(scale(0, 20))).toBeUndefined();
    expect(stackChartHighlightX(scale(0, 10))).toBeUndefined();
    expect(stackChartHighlightX(stackChartXScale([]))).toBeUndefined();
  });

  it('recorta à esquerda quando 20 < scale.start < 80, inclusive entre 40 e 80', () => {
    const r = stackChartHighlightX(scale(30, 100))!;
    expect(r.left).toBe(0);
    expect(r.width).toBeCloseTo(50 / 70, 10);
    const r2 = stackChartHighlightX(scale(50, 70))!;
    expect(r2).toEqual({ left: 0, width: 1 });
    const r3 = stackChartHighlightX(scale(60, 90))!;
    expect(r3.left).toBe(0);
    expect(r3.width).toBeCloseTo(20 / 30, 10);
  });

  it('fica oculto quando scale.start >= 80', () => {
    expect(stackChartHighlightX(scale(80, 100))).toBeUndefined();
    expect(stackChartHighlightX(scale(90, 120))).toBeUndefined();
  });

  it('fica oculto com escala degenerada', () => {
    expect(stackChartHighlightX(scale(50, 50))).toBeUndefined();
  });

  it('acompanha a escala real calculada a partir dos pontos', () => {
    const sc = stackChartXScale([5, 90]);
    const r = stackChartHighlightX(sc)!;
    const span = sc.end - sc.start;
    expect(r.left).toBeCloseTo(Math.max(0, (20 - sc.start) / span), 10);
    expect(r.left + r.width).toBeCloseTo(Math.min(1, (80 - sc.start) / span), 10);
  });
});

describe('spec 0087: restante preservado', () => {
  it('mantém o eixo Y de 0% a 40% e o contorno externo neon laranja', () => {
    const r = rule('.stack-chart-highlight');
    for (const d of ['position: absolute', 'bottom: 0%', 'height: 40%', 'box-sizing: border-box', 'background: transparent', 'pointer-events: none', 'z-index: 0', NEON_ORANGE]) {
      expect(r).toContain(d);
    }
  });

  it('mantém um único destaque no #stack-chart, atualizado a cada redesenho, e nada no plano de zonas', () => {
    expect(renderer.match(/highlight\.className = 'stack-chart-highlight'/g)).toHaveLength(1);
    expect(renderer).toContain('const hx = stackChartHighlightX(scale);');
    const zoneBuild = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));
    expect(zoneBuild).not.toContain('stack-chart-highlight');
  });
});

describe('spec 0087: documentação', () => {
  it('o README descreve o intervalo de 20 a 80 zonas', () => {
    expect(readme).toContain('spec 0087');
    expect(readme).toContain('from 20 to 80 zones travelled');
    expect(readme).not.toContain('from 20 to 40 zones travelled');
  });
});
