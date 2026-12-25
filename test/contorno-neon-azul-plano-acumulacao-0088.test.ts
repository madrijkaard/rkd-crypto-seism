import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  stackChartHighlightX,
  STACK_CHART_UP_HIGHLIGHT_FROM,
  STACK_CHART_UP_HIGHLIGHT_TO,
  STACK_CHART_HIGHLIGHT_FROM,
  STACK_CHART_HIGHLIGHT_TO,
} from '../app/shared/stack-chart';

// Spec 0088: contorno externo neon azul de 0 a 20 zonas percorridas, entre 40% e 100% de Acumulação, no Plano cartesiano da Acumulação.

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
const up = (start: number, end: number) => stackChartHighlightX(scale(start, end), STACK_CHART_UP_HIGHLIGHT_FROM, STACK_CHART_UP_HIGHLIGHT_TO);
const NEON_BLUE = 'box-shadow: 0 0 0 2px #4dabff, 0 0 8px 3px rgba(77, 171, 255, 0.95), 0 0 16px 6px rgba(77, 171, 255, 0.55)';
const NEON_ORANGE = 'box-shadow: 0 0 0 2px #ff9f1c, 0 0 8px 3px rgba(255, 159, 28, 0.95), 0 0 16px 6px rgba(255, 159, 28, 0.55)';

const build = renderer.slice(renderer.indexOf('function buildStackChart('), renderer.indexOf('function stackEl('));
const render = renderer.slice(renderer.indexOf('function renderStackChart('), renderer.indexOf('function renderStackSelection('));

describe('spec 0088: constantes e cálculo horizontal', () => {
  it('cobre de 0 a 20 zonas, mantendo o retângulo laranja de 20 a 80', () => {
    expect(STACK_CHART_UP_HIGHLIGHT_FROM).toBe(0);
    expect(STACK_CHART_UP_HIGHLIGHT_TO).toBe(20);
    expect(STACK_CHART_HIGHLIGHT_FROM).toBe(20);
    expect(STACK_CHART_HIGHLIGHT_TO).toBe(80);
  });

  it('mostra a região completa quando scale.start <= 0 e scale.end >= 20', () => {
    expect(up(0, 20)).toEqual({ left: 0, width: 1 });
    const r = up(0, 50)!;
    expect(r.left).toBe(0);
    expect(r.width).toBeCloseTo(0.4, 10);
    const r2 = up(0, 80)!;
    expect(r2.left).toBe(0);
    expect(r2.width).toBeCloseTo(0.25, 10);
  });

  it('recorta à direita quando scale.start <= 0 e 0 < scale.end < 20', () => {
    expect(up(0, 10)).toEqual({ left: 0, width: 1 });
    expect(up(0, 19)).toEqual({ left: 0, width: 1 });
  });

  it('recorta à esquerda quando 0 < scale.start < 20 e scale.end >= 20', () => {
    const r = up(5, 45)!;
    expect(r.left).toBe(0);
    expect(r.width).toBeCloseTo(15 / 40, 10);
    const r2 = up(10, 20)!;
    expect(r2.left).toBe(0);
    expect(r2.width).toBeCloseTo(1, 10);
  });

  it('recorta dos dois lados quando 0 < scale.start < scale.end < 20', () => {
    expect(up(5, 15)).toEqual({ left: 0, width: 1 });
    expect(up(2, 18)).toEqual({ left: 0, width: 1 });
  });

  it('fica oculto quando scale.start >= 20', () => {
    expect(up(20, 40)).toBeUndefined();
    expect(up(25, 60)).toBeUndefined();
  });

  it('fica oculto com escala degenerada', () => {
    expect(up(10, 10)).toBeUndefined();
  });
});

describe('spec 0088: estilo', () => {
  it('vai de 40% a 100% de Acumulação', () => {
    const r = rule('.stack-chart-highlight--up');
    expect(r).toContain('bottom: 40%');
    expect(r).toContain('height: 60%');
  });

  it('usa exatamente o neon azul de sobrecompra (.zone-aura-up), externo', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-up')).toContain(NEON_BLUE);
    expect(rule('.stack-chart-highlight--up')).toContain(NEON_BLUE);
    expect(rule('.stack-chart-highlight--up')).not.toContain('inset');
  });

  it('herda fundo transparente, camadas e ausência de interação da classe base', () => {
    const base = rule('.stack-chart-highlight');
    for (const d of ['position: absolute', 'box-sizing: border-box', 'background: transparent', 'pointer-events: none', 'z-index: 0']) expect(base).toContain(d);
    const r = rule('.stack-chart-highlight--up');
    expect(r).not.toContain('background');
    expect(r).not.toMatch(/[^-]border(-[a-z]+)?:/);
    expect(css).not.toContain('.stack-chart-highlight--up::');
    expect(rule('.stack-chart-highlight[hidden]')).toContain('display: none');
    expect(rule('.stack-chart-circle')).toContain('z-index: 1');
    expect(rule('#stack-chart-detail.stack-chart-detail')).toContain('z-index: 20');
  });

  it('mantém o retângulo laranja intacto', () => {
    const base = rule('.stack-chart-highlight');
    expect(base).toContain('bottom: 0%');
    expect(base).toContain('height: 40%');
    expect(base).toContain(NEON_ORANGE);
  });
});

describe('spec 0088: elemento e atualização', () => {
  it('cria o destaque azul uma única vez na área de plotagem, decorativo e oculto no início', () => {
    expect(build).toContain("highlightUp.className = 'stack-chart-highlight stack-chart-highlight--up';");
    expect(build).toContain("highlightUp.setAttribute('aria-hidden', 'true');");
    expect(build).toContain('highlightUp.hidden = true;');
    expect(build).toContain('plot.append(highlightUp);');
    expect(renderer.match(/'stack-chart-highlight stack-chart-highlight--up'/g)).toHaveLength(1);
  });

  it('é preservado na limpeza de cada redesenho pela classe base', () => {
    expect(render).toContain("':scope > :not(.stack-chart-circles):not(.stack-chart-highlight)'");
  });

  it('atualiza left, width e visibilidade com o intervalo de 0 a 20', () => {
    expect(render).toContain('stackChartHighlightX(scale, STACK_CHART_UP_HIGHLIGHT_FROM, STACK_CHART_UP_HIGHLIGHT_TO)');
    expect(render).toContain('stackHighlightUpEl.style.left = hl;');
    expect(render).toContain('stackHighlightUpEl.style.width = hw;');
    expect(render).toContain('stackHighlightUpEl.hidden = false;');
    expect(render).toContain('stackHighlightUpEl.hidden = true;');
  });

  it('fica oculto quando não há pontos desenhados', () => {
    expect(render).toContain('const hxUp = points.length === 0 ? undefined : stackChartHighlightX(');
  });

  it('coexiste com o retângulo laranja', () => {
    expect(build).toContain("highlight.className = 'stack-chart-highlight';");
    expect(render).toContain('const hx = stackChartHighlightX(scale);');
    expect(renderer).toContain('let stackHighlightEl: HTMLDivElement | undefined;');
    expect(renderer).toContain('let stackHighlightUpEl: HTMLDivElement | undefined;');
  });

  it('não aparece no plano de zonas', () => {
    const zoneBuild = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));
    expect(zoneBuild).not.toContain('stack-chart-highlight');
  });
});

describe('spec 0088: documentação', () => {
  it('o README descreve o contorno neon azul de 0 a 20 zonas entre 40% e 100%', () => {
    expect(readme).toContain('spec 0088');
    expect(readme).toMatch(/neon blue/i);
    expect(readme).toContain('from 0 to 20 zones travelled');
  });
});
