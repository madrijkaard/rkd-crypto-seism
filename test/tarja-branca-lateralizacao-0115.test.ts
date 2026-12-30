import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { activeRepeatedZones, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights';
import { REPEATED_ZONE_PAIRS } from '../app/shared/repeated-zones';
import type { MonitorRow } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const renderer = read('app', 'renderer', 'renderer.ts');

interface Rule {
  selector: string;
  body: string;
  declarations: Record<string, string>;
}

const rules: Rule[] = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), (m) => {
  const declarations: Record<string, string> = {};
  for (const part of m[2].split(';')) {
    const i = part.indexOf(':');
    if (i >= 0) declarations[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return { selector: m[1].trim().replace(/\s+/g, ' '), body: m[2], declarations };
});

const rowRules = rules.filter((r) => r.selector.includes('.row-rep-5x'));

function rule(selector: string): Record<string, string> {
  const found = rules.filter((r) => r.selector.split(',').some((s) => s.trim() === selector));
  expect(found.length, selector).toBeGreaterThan(0);
  return Object.assign({}, ...found.map((r) => r.declarations));
}

function hex(color: string): number[] {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) throw new Error('Cor inválida: ' + color);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
}

function composed(background: string): number[] {
  const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(background);
  if (!m) throw new Error('Fundo inválido: ' + background);
  const alpha = Number(m[4]);
  return hex('#131722').map((c, i) => Number(m[i + 1]) * alpha + c * (1 - alpha));
}

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(color: string, background: string): number {
  const a = luminance(hex(color));
  const b = luminance(composed(background));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const ok = (p: number[]): MonitorRow => ({ symbol: 'AAAUSDT', status: 'ok', zone: p[p.length - 1], path: p });
const five = [2, 3, 2, 3, 2, 3, 2, 3, 2, 3];

describe('spec 0115: tarja branca da lateralização', () => {
  it('fundo branco translúcido e faixa esquerda branca de 3 px', () => {
    expect(rule('tbody tr.row-rep-5x')).toEqual({
      background: 'rgba(255, 255, 255, 0.16)',
      'box-shadow': 'inset 3px 0 0 #ffffff',
    });
  });

  it('hover branco mais forte mantém a faixa lateral e prevalece sobre o hover comum', () => {
    expect(rule('tbody tr.row-rep-5x:hover')).toEqual({ background: 'rgba(255, 255, 255, 0.26)' });
    const generic = rules.findIndex((r) => r.selector === 'tbody tr:hover');
    const white = rules.findIndex((r) => r.selector === 'tbody tr.row-rep-5x:hover');
    expect(generic).toBeGreaterThanOrEqual(0);
    expect(white).toBeGreaterThan(generic);
  });

  it('nenhuma regra da tarja usa amarelo e a variável global --yellow continua igual', () => {
    expect(rowRules.length).toBe(6);
    for (const r of rowRules) {
      const text = (r.selector + ' ' + r.body).toLowerCase();
      for (const yellow of ['240, 185, 11', '#f0b90b', 'var(--yellow)', 'yellow']) {
        expect(text).not.toContain(yellow);
      }
      for (const selector of r.selector.split(',')) {
        expect(selector.trim().startsWith('tbody tr.row-rep-5x'), selector).toBe(true);
      }
    }
    expect(rule(':root')['--yellow']).toBe('#f0b90b');
  });

  const texts: Array<[string, string]> = [
    ['tbody tr.row-rep-5x td', '#ffffff'],
    ['tbody tr.row-rep-5x td.col-index', '#e5e7eb'],
    ['tbody tr.row-rep-5x td .eye', '#e5e7eb'],
    ['tbody tr.row-rep-5x td.pos', '#5eead4'],
    ['tbody tr.row-rep-5x td .arrow.up', '#5eead4'],
    ['tbody tr.row-rep-5x td.neg', '#fecaca'],
    ['tbody tr.row-rep-5x td .arrow.down', '#fecaca'],
  ];

  it.each(texts)('%s usa %s com contraste de pelo menos 4,5:1 no estado normal e no hover', (selector, color) => {
    expect(rule(selector)).toEqual({ color });
    for (const state of ['tbody tr.row-rep-5x', 'tbody tr.row-rep-5x:hover']) {
      expect(contrast(rule(selector).color, rule(state).background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('preserva selos de zona, ícone de olho e cores globais', () => {
    for (const r of rowRules) {
      expect(r.selector).not.toMatch(/zone-badge|signal|accumulation|extreme/);
      expect(Object.keys(r.declarations).filter((k) => k !== 'background' && k !== 'box-shadow' && k !== 'color')).toEqual([]);
    }
    expect(rule('.zone-badge').color).toBe('#fff');
    expect(rule('.eye')).toMatchObject({ color: 'var(--muted)' });
    expect(rule('.eye:hover')).toEqual({ color: 'var(--text)', background: 'var(--border)' });
    expect(rule(':root')).toMatchObject({
      '--bg': '#131722',
      '--text': '#d1d4dc',
      '--muted': '#787b86',
      '--green': '#26a69a',
      '--red': '#ef5350',
    });
    expect(rule('td.pos')).toEqual({ color: 'var(--green)' });
    expect(rule('td.neg')).toEqual({ color: 'var(--red)' });
    expect(rule('td.col-index').color).toBe('var(--muted)');
  });
});

describe('spec 0115: regra de detecção preservada', () => {
  it('exige 5 pares completos', () => {
    expect(REPEATED_ZONE_PAIRS).toBe(5);
  });

  it.each<[string, number[], boolean]>([
    ['4 repetições', [2, 3, 2, 3, 2, 3, 2, 3], false],
    ['5 repetições', five, true],
    ['permanece na zona que fechou o par', [...five, 3], true],
    ['11ª entrada, par incompleto', [...five, 2], false],
    ['6 repetições', [...five, 2, 3], true],
    ['entra em outra zona', [...five, 4], false],
    ['zonas não vizinhas', [2, 4, 2, 4, 2, 4, 2, 4, 2, 4], false],
  ])('%s', (_name, p, active) => {
    expect(activeRepeatedZones(ok(p))).toBe(active);
    if (active) expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
    else expect(rowHighlightClass(ok(p))).not.toBe('row-rep-5x');
  });

  it.each(['loading', 'error', 'unavailable'] as const)('5 repetições com status %s não recebem a tarja', (status) => {
    const row: MonitorRow = { symbol: 'XXXUSDT', status, path: five };
    expect(activeRepeatedZones(row)).toBe(false);
    expect(rowHighlightClass(row)).toBe('');
  });

  it('sequências continuam com suas classes', () => {
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5]))).toBe('row-seq-up');
    expect(rowHighlightClass(ok([5, 4, 3, 2, 1]))).toBe('row-seq-down');
  });

  it('em 5 repetições, o Detalhe marca as 10 posições', () => {
    expect(zoneHighlights(five).repeated).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('spec 0115: integração e elementos preservados', () => {
  it('o renderer aplica a classe devolvida por rowHighlightClass', () => {
    const body = renderer.slice(renderer.indexOf('function updateView('), renderer.indexOf('function setSignal('));
    expect(body).toContain('const highlight = rowHighlightClass(row);');
    expect(body).toContain("v.tr.className = 'row-' + row.status + (highlight ? ' ' + highlight : '');");
  });

  it('a lateralização continua tendo precedência sobre as sequências', () => {
    const source = read('app', 'shared', 'zone-highlights.ts');
    const body = source.slice(source.indexOf('export function rowHighlightClass('));
    const rep = body.indexOf("if (activeRepeatedZones(row)) return 'row-rep-5x';");
    const up = body.indexOf("return 'row-seq-up'");
    const down = body.indexOf("return 'row-seq-down'");
    expect(rep).toBeGreaterThanOrEqual(0);
    expect(up).toBeGreaterThan(rep);
    expect(down).toBeGreaterThan(up);
  });

  it('mantém o contorno branco do Detalhe e dos gráficos, as tarjas azul e laranja e o hover comum', () => {
    const aura = '0 0 0 1.5px #fff, 0 0 6px 2px rgba(255, 255, 255, 0.9), 0 0 12px 4px rgba(255, 255, 255, 0.45)';
    expect(rule('.tt-path .zone-badge.zone-aura')['box-shadow']).toBe(aura);
    expect(rule('.stack-chart-selection-zones .zone-badge.zone-aura')['box-shadow']).toBe(aura);
    expect(rule('tbody tr.row-seq-up')).toEqual({ background: 'rgba(77, 171, 255, 0.16)', 'box-shadow': 'inset 3px 0 0 #4dabff' });
    expect(rule('tbody tr.row-seq-up:hover')).toEqual({ background: 'rgba(77, 171, 255, 0.26)' });
    expect(rule('tbody tr.row-seq-down')).toEqual({ background: 'rgba(255, 159, 28, 0.16)', 'box-shadow': 'inset 3px 0 0 #ff9f1c' });
    expect(rule('tbody tr.row-seq-down:hover')).toEqual({ background: 'rgba(255, 159, 28, 0.26)' });
    expect(rule('tbody tr:hover')).toEqual({ background: '#2a2e3966' });
  });
});
