import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0084: contorno externo neon laranja de Z6 a Z8 entre 0% e 40% no Plano cartesiano de Zonas e Acumulação.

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

const build = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));
const render = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));

const NEON_ORANGE = 'box-shadow: 0 0 0 2px #ff9f1c, 0 0 8px 3px rgba(255, 159, 28, 0.95), 0 0 16px 6px rgba(255, 159, 28, 0.55)';
const NEON_BLUE = 'box-shadow: 0 0 0 2px #4dabff, 0 0 8px 3px rgba(77, 171, 255, 0.95), 0 0 16px 6px rgba(77, 171, 255, 0.55)';

describe('spec 0084: elemento de destaque laranja', () => {
  it('é criado uma única vez dentro da área de plotagem do plano de zonas', () => {
    expect(build).toContain("highlightDown.className = 'zone-chart-highlight zone-chart-highlight--down';");
    expect(build).toContain('plot.append(highlightDown);');
    expect(renderer.match(/'zone-chart-highlight zone-chart-highlight--down'/g)).toHaveLength(1);
    expect(build).toContain("plot.className = 'stack-chart-plot';");
  });

  it('é decorativo (aria-hidden)', () => {
    expect(build).toContain("highlightDown.setAttribute('aria-hidden', 'true');");
  });

  it('convive com o destaque azul da spec 0083, criado uma única vez', () => {
    expect(build).toContain("highlight.className = 'zone-chart-highlight';");
    expect(renderer.match(/highlight\.className = 'zone-chart-highlight'/g)).toHaveLength(1);
    expect(build.indexOf('plot.append(highlight);')).toBeLessThan(build.indexOf('plot.append(highlightDown);'));
  });

  it('é preservado na limpeza de cada redesenho pela classe base', () => {
    expect(render).toContain("':scope > :not(.stack-chart-circles):not(.zone-chart-highlight)'");
  });

  it('não é criado no plano cartesiano da Acumulação', () => {
    const stackBuild = renderer.slice(renderer.indexOf('function buildStackChart('), renderer.indexOf('function stackEl('));
    expect(stackBuild).not.toContain('zone-chart-highlight');
  });
});

describe('spec 0084: geometria', () => {
  it('cobre Z6 a Z8 no eixo X (62,5% a 100%)', () => {
    expect(rule('.zone-chart-highlight--down')).toContain('left: 62.5%');
    expect(5 / 8 * 100).toBe(62.5);
    expect(rule('.zone-chart-highlight')).toContain('width: 37.5%');
    expect(rule('.zone-chart-highlight--down')).not.toContain('width:');
    expect(62.5 + 37.5).toBe(100);
  });

  it('cobre 0% a 40% de Acumulação no eixo Y, herdado da classe base', () => {
    const base = rule('.zone-chart-highlight');
    expect(base).toContain('bottom: 0%');
    expect(base).toContain('height: 40%');
    expect(base).toContain('position: absolute');
    expect(base).toContain('box-sizing: border-box');
    const down = rule('.zone-chart-highlight--down');
    expect(down).not.toContain('bottom:');
    expect(down).not.toContain('height:');
  });
});

describe('spec 0084: contorno externo neon laranja', () => {
  it('usa exatamente o box-shadow do contorno de sobrevenda (.zone-aura-down)', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-down')).toContain(NEON_ORANGE);
    expect(rule('.zone-chart-highlight--down')).toContain(NEON_ORANGE);
    expect(rule('.zone-chart-highlight--down')).not.toContain('inset');
  });

  it('não tem preenchimento, borda própria nem divisórias internas', () => {
    expect(rule('.zone-chart-highlight')).toContain('background: transparent');
    const down = rule('.zone-chart-highlight--down');
    expect(down).not.toContain('background');
    expect(down).not.toMatch(/[^-]border(-[a-z]+)?:/);
    expect(css).not.toContain('.zone-chart-highlight--down::');
  });
});

describe('spec 0084: camadas e interação', () => {
  it('não recebe eventos do mouse e fica abaixo dos círculos e do painel', () => {
    const base = rule('.zone-chart-highlight');
    expect(base).toContain('pointer-events: none');
    expect(base).toContain('z-index: 0');
    expect(rule('.zone-chart-circle')).toContain('z-index: 1');
    expect(rule('#zone-chart-detail.stack-chart-detail')).toContain('z-index: 20');
  });
});

describe('spec 0084: destaque azul da spec 0083 inalterado', () => {
  it('continua em Z1 a Z3 com o neon azul', () => {
    const base = rule('.zone-chart-highlight');
    expect(base).toContain('left: 0%');
    expect(base).toContain('width: 37.5%');
    expect(base).toContain(NEON_BLUE);
  });
});

describe('spec 0084: documentação', () => {
  it('o README menciona o contorno neon laranja de Z6 a Z8 entre 0% e 40%', () => {
    expect(readme).toContain('spec 0084');
    expect(readme).toMatch(/neon orange/i);
  });
});
