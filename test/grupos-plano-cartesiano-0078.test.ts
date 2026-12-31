import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  STACK_CHART_GROUPS,
  STACK_CHART_DEFAULT_GROUP,
  stackChartGroupRows,
  stackChartGroupKey,
  stackChartGroupTitle,
} from '../app/shared/stack-chart';
import { sortByMarketCap } from '../app/shared/market-cap-sort';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0078: grupos 20, 40, 60, 80 e 100+ no plano cartesiano. Spec 0118: a tela "Volatilidade por Acumulação" foi removida; os testes usam o Plano cartesiano de Zonas e Acumulação.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const rows: MonitorRow[] = Array.from({ length: 136 }, (_, i) => ({
  symbol: 'C' + String(i).padStart(3, '0') + 'USDT',
  status: 'ok',
  sinceExtremePct: 10,
  path: [1, 2, 3],
}));
const caps: Record<string, number> = {};
rows.forEach((r, i) => (caps[r.symbol] = i + 1));

describe('spec 0078: grupos', () => {
  it('os grupos e o padrão', () => {
    expect(STACK_CHART_GROUPS).toEqual([20, 40, 60, 80, 'all']);
    expect(STACK_CHART_DEFAULT_GROUP).toBe(20);
  });

  it('cada grupo devolve as primeiras N do ranking global por marketcap', () => {
    const ordered = sortByMarketCap(rows, caps).map((r) => r.symbol);
    for (const g of [20, 40, 60, 80] as const) {
      expect(stackChartGroupRows(rows, caps, g).map((r) => r.symbol)).toEqual(ordered.slice(0, g));
    }
    expect(stackChartGroupRows(rows, caps, 40).slice(0, 20)).toEqual(stackChartGroupRows(rows, caps, 20));
  });

  it("'all' devolve todas as linhas", () => {
    expect(stackChartGroupRows(rows, caps, 'all')).toHaveLength(136);
  });

  it('com menos linhas que o grupo, devolve todas', () => {
    expect(stackChartGroupRows(rows.slice(0, 5), caps, 20)).toHaveLength(5);
  });

  it('linhas sem marketcap ficam no fim do ranking', () => {
    const few: Record<string, number> = { C000USDT: 5 };
    expect(stackChartGroupRows(rows, few, 20)[0].symbol).toBe('C000USDT');
  });

  it('chaves e títulos', () => {
    expect(stackChartGroupKey('all')).toBe('100+');
    expect(stackChartGroupKey(40)).toBe('40');
    expect(stackChartGroupTitle(20)).toBe('Top 20 por Marketcap');
    expect(stackChartGroupTitle(80)).toBe('Top 80 por Marketcap');
    expect(stackChartGroupTitle('all')).toBe('Todas por Marketcap');
  });
});

describe('spec 0078: tabela de grupos', () => {
  const bar = html.slice(html.indexOf('id="zone-chart-body"'), html.indexOf('id="tooltip"'));

  it('barra com o label à esquerda e a tabela 1×5 à direita', () => {
    expect(bar).toContain('id="zone-chart-selection"');
    expect(bar.indexOf('id="zone-chart-selection"')).toBeLessThan(bar.indexOf('id="zone-chart-groups"'));
    const table = bar.slice(bar.indexOf('id="zone-chart-groups"'));
    expect(table.match(/<tr>/g)).toHaveLength(1);
    expect(table.match(/<td>/g)).toHaveLength(5);
    for (const g of ['20', '40', '60', '80', '100+']) {
      expect(table).toContain('data-group="' + g + '"');
    }
    expect(table).toContain('<button type="button" data-group="20" aria-pressed="true">20</button>');
  });

  it('CSS: label flexível, tabela fixa e destaque do grupo ativo', () => {
    expect(css).toMatch(/\.stack-chart-toolbar \{[^}]*display: flex/);
    expect(css).toMatch(/\.stack-chart-toolbar #zone-chart-selection \{ flex: 1; min-width: 0; \}/);
    expect(css).toMatch(/\.stack-chart-groups \{ flex: none/);
    expect(css).toContain('.stack-chart-groups button[aria-pressed="true"]');
    expect(css).toMatch(/\n\.stack-chart \{[^}]*flex: 1;[^}]*min-height: 0/);
  });
});

describe('spec 0078: renderer', () => {
  it('usa o grupo ativo e atualiza data-group e título', () => {
    expect(renderer).toContain('let zoneChartGroup: StackChartGroup = STACK_CHART_DEFAULT_GROUP;');
    expect(renderer).toContain('zoneChartPoints(stackChartGroupRows(snapshot.rows, marketCaps, zoneChartGroup))');
    expect(renderer).toContain('zoneChart!.dataset.group = groupKey;');
    expect(renderer).toContain("'Plano cartesiano de Zonas e Acumulação · ' + stackChartGroupTitle(zoneChartGroup)");
  });

  it('clique troca o grupo, marca só ele e redesenha', () => {
    expect(renderer).toContain("b.setAttribute('aria-pressed', String(on));");
    expect(renderer).toContain("const group: StackChartGroup = key === '100+' ? 'all' : (Number(key) as StackChartGroup);");
    expect(renderer).toContain('if (group === zoneChartGroup) return;');
  });

  it('reabrir o modal volta ao grupo 20; snapshots mantêm o grupo', () => {
    const open = renderer.slice(renderer.indexOf('function openZoneChart'), renderer.indexOf('function closeZoneChart'));
    expect(open).toContain('zoneChartGroup = STACK_CHART_DEFAULT_GROUP;');
    expect(renderer).toContain('if (zoneChartOpen) renderZoneChart();');
  });

  it('a seleção da cripto é limpa se ela sair do grupo', () => {
    expect(renderer).toContain('if (zoneSelectedSymbol !== undefined && !seen.has(zoneSelectedSymbol)) zoneSelectedSymbol = undefined;');
  });
});
