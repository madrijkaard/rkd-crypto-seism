import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0083: contorno externo neon azul de Z1 a Z3 entre 0% e 40% no Plano cartesiano de Zonas e Acumulação.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

const rule = (selector: string): string => {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

const build = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));
const render = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));

const NEON = 'box-shadow: 0 0 0 2px #4dabff, 0 0 8px 3px rgba(77, 171, 255, 0.95), 0 0 16px 6px rgba(77, 171, 255, 0.55)';

describe('spec 0083: elemento de destaque', () => {
  it('é criado uma única vez dentro da área de plotagem do plano de zonas', () => {
    expect(build).toContain("highlight.className = 'zone-chart-highlight';");
    expect(build).toContain('plot.append(highlight);');
    expect(renderer.match(/highlight\.className = 'zone-chart-highlight'/g)).toHaveLength(1);
    expect(build).toContain("plot.className = 'stack-chart-plot';");
  });

  it('é decorativo (aria-hidden)', () => {
    expect(build).toContain("highlight.setAttribute('aria-hidden', 'true');");
  });

  it('é preservado na limpeza de cada redesenho, junto com os círculos', () => {
    expect(render).toContain("':scope > :not(.stack-chart-circles):not(.zone-chart-highlight)'");
    expect(render).not.toContain('zone-chart-highlight\').remove');
  });

  it('não é criado no plano cartesiano da Acumulação', () => {
    const stackBuild = renderer.slice(renderer.indexOf('function buildStackChart('), renderer.indexOf('function stackEl('));
    expect(stackBuild).not.toContain('zone-chart-highlight');
  });
});

describe('spec 0083: geometria', () => {
  const r = () => rule('.zone-chart-highlight');

  it('cobre Z1 a Z3 no eixo X (0% a 37,5%)', () => {
    expect(r()).toContain('left: 0%');
    expect(r()).toContain('width: 37.5%');
    expect(3 / 8 * 100).toBe(37.5);
  });

  it('cobre 0% a 40% de Acumulação no eixo Y', () => {
    expect(r()).toContain('bottom: 0%');
    expect(r()).toContain('height: 40%');
  });

  it('usa posição absoluta e border-box, em porcentagens da área de plotagem', () => {
    expect(r()).toContain('position: absolute');
    expect(r()).toContain('box-sizing: border-box');
    expect(r()).not.toMatch(/(left|width|bottom|height): \d+px/);
  });
});

describe('spec 0083: contorno externo neon azul', () => {
  it('usa exatamente o box-shadow do contorno de sobrecompra (.zone-aura-up)', () => {
    expect(rule('.tt-path .zone-badge.zone-aura.zone-aura-up')).toContain(NEON);
    expect(rule('.zone-chart-highlight')).toContain(NEON);
    expect(rule('.zone-chart-highlight')).not.toContain('inset');
  });

  it('não tem preenchimento, borda própria nem divisórias internas', () => {
    const r = rule('.zone-chart-highlight');
    expect(r).toContain('background: transparent');
    expect(r).not.toMatch(/[^-]border(-[a-z]+)?:/);
    expect(css).not.toContain('.zone-chart-highlight::');
  });
});

describe('spec 0083: camadas e interação', () => {
  it('não recebe eventos do mouse', () => {
    expect(rule('.zone-chart-highlight')).toContain('pointer-events: none');
  });

  it('fica abaixo dos círculos e do painel de zonas', () => {
    expect(rule('.zone-chart-highlight')).toContain('z-index: 0');
    expect(rule('.zone-chart-circle')).toContain('z-index: 1');
    expect(rule('#zone-chart-detail.stack-chart-detail')).toContain('z-index: 20');
  });
});

describe('spec 0083: documentação', () => {
  it('o README menciona o contorno neon azul de Z1 a Z3 entre 0% e 40%', () => {
    expect(readme).toContain('spec 0083');
    expect(readme).toMatch(/neon blue/i);
  });
});
