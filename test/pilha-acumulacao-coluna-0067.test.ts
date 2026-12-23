import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ACCUMULATION_STACK_EMPTY_COLOR,
  ACCUMULATION_STACK_LEVELS,
  accumulationStackIcon,
  accumulationStackLevels,
} from '../app/shared/accumulation-stack-icon';

// Spec 0067: pilha de 5 níveis em degradê (Opção 3) na coluna "Acumulação", com a porcentagem à direita.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const COLORS = ['#f97316', '#f0b90b', '#84cc16', '#22c55e', '#38bdf8'];
const YS = ['18.2', '15.1', '12.0', '8.9', '5.8'];

const levelFills = (svg: string) =>
  [...svg.matchAll(/<rect x="7\.8" y="([\d.]+)" width="8\.4" height="2\.2" rx="0\.5" fill="([^"]+)" data-level="(\d)"\/>/g)].map(
    (m) => ({ y: m[1], fill: m[2], level: Number(m[3]) }),
  );

describe('spec 0067: níveis acesos por faixas de 20%', () => {
  it.each([
    [0.5, 1],
    [18.5, 1],
    [19.9, 1],
    [20, 1],
    [20.5, 2],
    [39.5, 2],
    [40, 2],
    [40.5, 3],
    [60, 3],
    [60.5, 4],
    [80, 4],
    [80.5, 5],
    [99.5, 5],
    [100, 5],
    [120, 5],
  ])('%s%% → %s níveis', (pct, levels) => {
    expect(accumulationStackLevels(pct)).toBe(levels);
  });

  it('0%, ausente ou inválido → 0 níveis', () => {
    expect(accumulationStackLevels(0)).toBe(0);
    expect(accumulationStackLevels(-3)).toBe(0);
    expect(accumulationStackLevels(undefined)).toBe(0);
    expect(accumulationStackLevels(null)).toBe(0);
    expect(accumulationStackLevels(Number.NaN)).toBe(0);
  });

  it('segue min(5, ceil(pct / 20)) em passos de 0,5%', () => {
    for (let pct = 0.5; pct <= 100; pct += 0.5) {
      expect(accumulationStackLevels(pct), String(pct)).toBe(Math.min(5, Math.ceil(pct / 20)));
    }
  });
});

describe('spec 0067: SVG da pilha (Opção 3)', () => {
  it('é 24×24 com o terminal e o corpo da Opção 3', () => {
    const svg = accumulationStackIcon(5);
    expect(svg).toContain('width="24" height="24" viewBox="0 0 24 24"');
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('<rect x="9.5" y="1.6" width="5" height="2.2" rx="0.9" fill="#f8fafc"/>');
    expect(svg).toContain('<rect x="5.8" y="3.8" width="12.4" height="18.4" rx="2.2" fill="#111827" stroke="#d1d4dc" stroke-width="1.5"/>');
  });

  it('tem os 5 níveis nas posições e cores do degradê', () => {
    expect(ACCUMULATION_STACK_LEVELS.map((l) => l.y.toFixed(1))).toEqual(YS);
    expect(ACCUMULATION_STACK_LEVELS.map((l) => l.color)).toEqual(COLORS);
    const fills = levelFills(accumulationStackIcon(5));
    expect(fills.map((f) => f.y)).toEqual(YS);
    expect(fills.map((f) => f.fill)).toEqual(COLORS);
  });

  it.each([0, 1, 2, 3, 4, 5])('%s níveis acesos de baixo para cima, os demais apagados', (n) => {
    const fills = levelFills(accumulationStackIcon(n));
    expect(fills).toHaveLength(5);
    fills.forEach((f) => {
      expect(f.fill).toBe(f.level <= n ? COLORS[f.level - 1] : ACCUMULATION_STACK_EMPTY_COLOR);
    });
  });

  it('limita a quantidade de níveis a 0..5', () => {
    expect(levelFills(accumulationStackIcon(-1)).every((f) => f.fill === ACCUMULATION_STACK_EMPTY_COLOR)).toBe(true);
    expect(levelFills(accumulationStackIcon(9)).map((f) => f.fill)).toEqual(COLORS);
    expect(ACCUMULATION_STACK_EMPTY_COLOR).toBe('#374151');
  });
});

describe('spec 0067: pilha na coluna "Acumulação"', () => {
  it('o renderer monta a pilha à esquerda da porcentagem', () => {
    expect(renderer).toContain("from '../shared/accumulation-stack-icon.js'");
    expect(renderer).toContain('setAccumulationCell(v.since, row.sinceExtremePct);');
    const fn = renderer.slice(renderer.indexOf('function setAccumulationCell('), renderer.indexOf('/** Célula "Sinal":'));
    expect(fn).toContain('accumulationStackIcon(levels)');
    expect(fn).toContain('accumulationStackLevels(pct)');
    expect(fn).toContain('text.textContent = fmtPct(pct, 1);');
    expect(fn.indexOf('wrap.append(stack, text)')).toBeGreaterThan(fn.indexOf("text.className = 'accumulation-pct'"));
  });

  it('sem valor ou linha não ok, a célula fica sem pilha', () => {
    const fn = renderer.slice(renderer.indexOf('function setAccumulationCell('), renderer.indexOf('/** Célula "Sinal":'));
    expect(fn).toContain("setText(td, '—');");
    expect(renderer).toContain("for (const td of [v.zone, v.most, v.least, v.extreme, v.since]) setText(td, row.status === 'loading' ? '…' : '—');");
    expect(renderer).toContain("v.since.dataset.stack = '';");
  });

  it('CSS da célula e tamanho de 18×18 px', () => {
    expect(css).toMatch(/\.accumulation-cell\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*flex-end;/);
    expect(css).toMatch(/\.accumulation-stack svg\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px;/);
  });

  it('cabeçalho, alinhamento e ordenação da coluna continuam iguais', () => {
    expect(html).toContain('<th data-key="sinceExtreme" class="sortable num">Acumulação <span class="sort-ind"></span></th>');
    expect(renderer).toContain("since.className = 'num';");
  });
});
