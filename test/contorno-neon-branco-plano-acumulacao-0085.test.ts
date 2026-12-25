import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartHighlightX, stackChartXScale, STACK_CHART_HIGHLIGHT_FROM, STACK_CHART_HIGHLIGHT_TO } from '../app/shared/stack-chart';

// Spec 0085: contorno externo neon branco de 20 a 40 zonas percorridas, entre 0% e 40% de Acumulação, no Plano cartesiano da Acumulação.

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

const build = renderer.slice(renderer.indexOf('function buildStackChart('), renderer.indexOf('function stackEl('));
const render = renderer.slice(renderer.indexOf('function renderStackChart('), renderer.indexOf('function renderStackSelection('));
const zoneBuild = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));

const scale = (start: number, end: number) => ({ start, end, step: 1, ticks: [] as number[] });
const NEON_ORANGE = 'box-shadow: 0 0 0 2px #ff9f1c, 0 0 8px 3px rgba(255, 159, 28, 0.95), 0 0 16px 6px rgba(255, 159, 28, 0.55)';

describe('spec 0085: cálculo horizontal na escala dinâmica', () => {
  it('destaca o intervalo de 20 a 80 (spec 0087)', () => {
    expect(STACK_CHART_HIGHLIGHT_FROM).toBe(20);
    expect(STACK_CHART_HIGHLIGHT_TO).toBe(80);
  });

  it('mostra a região inteira quando a escala vai de 0 (ou até 20) até 80 ou mais', () => {
    expect(stackChartHighlightX(scale(0, 80))).toEqual({ left: 0.25, width: 0.75 });
    const r = stackChartHighlightX(scale(0, 100))!;
    expect(r.left).toBeCloseTo(0.2, 10);
    expect(r.width).toBeCloseTo(0.6, 10);
    const r2 = stackChartHighlightX(scale(10, 90))!;
    expect(r2.left).toBeCloseTo(0.125, 10);
    expect(r2.width).toBeCloseTo(0.75, 10);
  });

  it('recorta à direita quando 20 < scale.end < 80', () => {
    const r = stackChartHighlightX(scale(0, 30))!;
    expect(r.left).toBeCloseTo(20 / 30, 10);
    expect(r.left + r.width).toBeCloseTo(1, 10);
  });

  it('fica oculto quando scale.end <= 20, inclusive sem pontos (escala 0 a 1)', () => {
    expect(stackChartHighlightX(scale(0, 20))).toBeUndefined();
    expect(stackChartHighlightX(scale(0, 15))).toBeUndefined();
    expect(stackChartHighlightX(stackChartXScale([]))).toBeUndefined();
  });

  it('recorta à esquerda quando scale.start > 20 e oculta quando scale.start >= 80', () => {
    const r = stackChartHighlightX(scale(25, 50))!;
    expect(r.left).toBe(0);
    expect(r.width).toBeCloseTo(1, 10);
    const r2 = stackChartHighlightX(scale(30, 35))!;
    expect(r2).toEqual({ left: 0, width: 1 });
    expect(stackChartHighlightX(scale(40, 60))).toEqual({ left: 0, width: 1 });
    expect(stackChartHighlightX(scale(80, 100))).toBeUndefined();
    expect(stackChartHighlightX(scale(85, 100))).toBeUndefined();
  });

  it('fica oculto com escala degenerada', () => {
    expect(stackChartHighlightX(scale(30, 30))).toBeUndefined();
  });

  it('acompanha a escala real calculada a partir dos pontos', () => {
    const sc = stackChartXScale([5, 45]);
    const r = stackChartHighlightX(sc)!;
    const span = sc.end - sc.start;
    expect(r.left).toBeCloseTo((20 - sc.start) / span, 10);
    expect(r.left + r.width).toBeCloseTo(Math.min(1, (80 - sc.start) / span), 10);
  });
});

describe('spec 0085: elemento de destaque', () => {
  it('é criado uma única vez dentro da área de plotagem do #stack-chart, decorativo', () => {
    expect(build).toContain("highlight.className = 'stack-chart-highlight';");
    expect(build).toContain("highlight.setAttribute('aria-hidden', 'true');");
    expect(build).toContain('plot.append(highlight);');
    expect(renderer.match(/highlight\.className = 'stack-chart-highlight'/g)).toHaveLength(1);
  });

  it('não aparece no plano de zonas (#zone-chart)', () => {
    expect(zoneBuild).not.toContain('stack-chart-highlight');
    expect(css).not.toContain('.zone-chart .stack-chart-highlight');
  });

  it('é preservado na limpeza de cada redesenho', () => {
    expect(render).toContain("':scope > :not(.stack-chart-circles):not(.stack-chart-highlight)'");
  });

  it('atualiza left, width e visibilidade a cada redesenho conforme a escala', () => {
    expect(render).toContain('const hx = stackChartHighlightX(scale);');
    expect(render).toContain('stackHighlightEl.style.left = hl;');
    expect(render).toContain('stackHighlightEl.style.width = hw;');
    expect(render).toContain('stackHighlightEl.hidden = false;');
    expect(render).toContain('stackHighlightEl.hidden = true;');
  });

  it('o plano é redesenhado em snapshots, marketcap, troca de grupo e resize', () => {
    expect(renderer.match(/renderStackChart\(\)/g)!.length).toBeGreaterThanOrEqual(5);
  });
});

describe('spec 0085: estilo', () => {
  it('vai de 0% a 40% de Acumulação, absoluto e border-box', () => {
    const r = rule('.stack-chart-highlight');
    for (const d of ['position: absolute', 'bottom: 0%', 'height: 40%', 'box-sizing: border-box']) expect(r).toContain(d);
  });

  it('usa exatamente o neon laranja de .zone-aura-down (spec 0086), sem inset', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-down')).toContain(NEON_ORANGE);
    expect(rule('.stack-chart-highlight')).toContain(NEON_ORANGE);
    expect(rule('.stack-chart-highlight')).not.toContain('#fff');
    expect(rule('.stack-chart-highlight')).not.toContain('inset');
  });

  it('não tem preenchimento, borda própria nem divisórias internas', () => {
    const r = rule('.stack-chart-highlight');
    expect(r).toContain('background: transparent');
    expect(r).not.toMatch(/[^-]border(-[a-z]+)?:/);
    expect(css).not.toContain('.stack-chart-highlight::');
  });

  it('não recebe eventos e fica abaixo dos círculos e do painel', () => {
    const r = rule('.stack-chart-highlight');
    expect(r).toContain('pointer-events: none');
    expect(r).toContain('z-index: 0');
    expect(rule('.stack-chart-circle')).toContain('z-index: 1');
    expect(rule('#stack-chart-detail.stack-chart-detail')).toContain('z-index: 20');
    expect(rule('.stack-chart-highlight[hidden]')).toContain('display: none');
  });
});

describe('spec 0085: documentação', () => {
  it('o README menciona o contorno de 20 a 80 (spec 0087), neon laranja desde a spec 0086', () => {
    expect(readme).toContain('spec 0087');
    expect(readme).toContain('from 20 to 80 zones travelled');
    expect(readme).toContain('spec 0085');
    expect(readme).toContain('spec 0086');
    expect(readme).toMatch(/neon orange/i);
  });
});
