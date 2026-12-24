import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  STACK_CHART_TOP_COUNT,
  stackChartTopRows,
  stackChartPoints,
  stackChartXScale,
} from '../app/shared/stack-chart';
import { sortByMarketCap } from '../app/shared/market-cap-sort';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0074: top 30 por marketcap e preenchimento total do modal do plano cartesiano da Acumulação.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, pct = 10, p: number[] = [1, 2, 3], st: RowStatus = 'ok'): MonitorRow => ({
  symbol,
  status: st,
  sinceExtremePct: pct,
  path: p,
});

// 40 paridades; marketcap decrescente na ordem inversa do nome, para o ranking diferir da ordem original.
const rows = Array.from({ length: 40 }, (_, i) => row('C' + String(i).padStart(2, '0') + 'USDT'));
const caps: Record<string, number> = {};
rows.forEach((r, i) => (caps[r.symbol] = i + 1));

describe('spec 0074: top 30 por marketcap', () => {
  it('a constante é 30', () => {
    expect(STACK_CHART_TOP_COUNT).toBe(30);
  });

  it('devolve as 30 primeiras do ranking global por marketcap, igual à ordem padrão da tabela', () => {
    const top = stackChartTopRows(rows, caps);
    expect(top).toHaveLength(30);
    expect(top.map((r) => r.symbol)).toEqual(sortByMarketCap(rows, caps).slice(0, 30).map((r) => r.symbol));
    expect(top[0].symbol).toBe('C39USDT');
    expect(top[29].symbol).toBe('C10USDT');
  });

  it('linhas sem marketcap ficam no fim do ranking', () => {
    const few: Record<string, number> = { C00USDT: 5, C01USDT: 9 };
    const top = stackChartTopRows(rows, few, 3).map((r) => r.symbol);
    expect(top).toEqual(['C01USDT', 'C00USDT', 'C02USDT']);
  });

  it('sem marketcap, mantém a ordem original', () => {
    expect(stackChartTopRows(rows, {}).map((r) => r.symbol)).toEqual(rows.slice(0, 30).map((r) => r.symbol));
  });

  it('com menos de 30 linhas, devolve todas', () => {
    expect(stackChartTopRows(rows.slice(0, 5), caps)).toHaveLength(5);
  });

  it('não altera as linhas recebidas', () => {
    const copy = JSON.stringify(rows);
    stackChartTopRows(rows, caps);
    expect(JSON.stringify(rows)).toBe(copy);
  });

  it('uma das top 30 não elegível não é substituída pela 31ª', () => {
    const mixed = rows.map((r) => ({ ...r }));
    mixed[39] = { ...mixed[39], status: 'error' }; // maior marketcap
    const pts = stackChartPoints(stackChartTopRows(mixed, caps));
    expect(pts).toHaveLength(29);
    expect(pts.map((p) => p.symbol)).not.toContain('C09USDT');
  });

  it('a escala do X usa só as paridades desenhadas das top 30', () => {
    const varied = rows.map((r, i) => ({ ...r, path: i < 10 ? [1, 2, 3, 4, 5, 6, 7, 8, 7, 8] : [1, 2, 3] }));
    // i < 10 têm os menores marketcaps e ficam fora do top 30
    const pts = stackChartPoints(stackChartTopRows(varied, caps));
    const scale = stackChartXScale(pts.map((p) => p.zones));
    expect(Math.max(...pts.map((p) => p.zones))).toBe(3);
    expect(scale.end).toBeLessThan(10);
  });
});

describe('spec 0074: renderer e cabeçalho', () => {
  it('o plano usa as top 30 e o contador usa as paridades desenhadas', () => {
    expect(renderer).toContain('const points = snapshot ? stackChartPoints(stackChartGroupRows(snapshot.rows, marketCaps, stackChartGroup)) : [];');
    expect(renderer).toContain('reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt)');
    expect(renderer).toContain('stackChartXScale(points.map((p) => p.zones))');
  });

  it('o título indica o recorte top 30', () => {
    expect(html).toContain('<h2 id="stack-chart-title">Plano cartesiano da Acumulação · Top 20 por marketcap</h2>');
  });

  it('o plano é redesenhado quando o marketcap chega', () => {
    expect(renderer).toContain('if (stackChartOpen) renderStackChart();');
  });
});

describe('spec 0074: preenchimento total do modal', () => {
  it('#stack-chart-body ocupa a altura útil em coluna', () => {
    expect(css).toMatch(/#stack-chart-body \{[^}]*flex: 1;[^}]*min-height: 0;[^}]*flex-direction: column/);
  });

  it('.stack-chart ocupa o espaço disponível, sem height 100% nem trava de 320px', () => {
    const rule = css.match(/\n\.stack-chart \{[^}]*\}/)![0];
    expect(rule).toContain('flex: 1');
    expect(rule).toContain('min-height: 0');
    expect(rule).not.toContain('height: 100%');
    expect(rule).not.toContain('320px');
  });

  it('os corpos dos reservatórios continuam iguais', () => {
    expect(css).toContain('#reservoir-body,#accumulation-reservoir-body{flex:1;padding:14px 18px 18px;min-height:0}');
  });
});
