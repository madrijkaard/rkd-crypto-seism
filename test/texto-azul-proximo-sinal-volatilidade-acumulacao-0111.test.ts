import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartPointTooltip, type StackChartPoint } from '../app/shared/stack-chart';
import { accumulationLevel, isNearSignalInAccumulationReservoir } from '../app/shared/accumulation-reservoir';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0111: em "Volatilidade por Acumulação", o texto do círculo fica em azul claro vivo quando a cripto está
// a 1 zona de entrar em sinal de compra ou venda (mesma regra do Reservatório de Zona de Acumulação).

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const css = read('static', 'styles.css');
const shared = read('app', 'shared', 'stack-chart.ts');

const point: StackChartPoint = { symbol: 'BTCUSDT', label: 'BTC', pct: 12.5, zones: 4, countedZones: [1, 2, 3, 4] };
const base = 'BTCUSDT · Acumulação 12,5% · 4 zonas percorridas';

const row = (symbol: string, zone: number, mostActiveZones: number[], leastActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone,
  mostActiveZones,
  leastActiveZones,
});

function body(name: string): string {
  const start = renderer.indexOf('function ' + name + '(): void {');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\nfunction ', start + 1);
  return renderer.slice(start, end === -1 ? undefined : end);
}

function lastIndexOfRule(selector: string): number {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(?:^|\\n)' + esc + '\\s*\\{', 'g');
  let last = -1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null) last = m.index;
  expect(last, selector).toBeGreaterThan(-1);
  return last;
}

function lastRule(selector: string): string {
  const i = lastIndexOfRule(selector);
  return css.slice(i, css.indexOf('}', i));
}

describe('spec 0111: stackChartPointTooltip com nearSignal', () => {
  it('sem movement e sem nearSignal mantém o formato anterior', () => {
    expect(stackChartPointTooltip(point)).toBe(base);
    expect(stackChartPointTooltip(point, undefined, undefined)).toBe(base);
  });

  it("sem movement, 'buy' e 'sell' acrescentam a proximidade de sinal", () => {
    expect(stackChartPointTooltip(point, undefined, 'buy')).toBe(base + ' · A 1 zona de sinal de compra');
    expect(stackChartPointTooltip(point, undefined, 'sell')).toBe(base + ' · A 1 zona de sinal de venda');
  });

  it('com movement e sem nearSignal mantém só o rótulo do movimento', () => {
    expect(stackChartPointTooltip(point, 'up')).toBe(base + ' · subiu');
    expect(stackChartPointTooltip(point, 'down', undefined)).toBe(base + ' · caiu');
    expect(stackChartPointTooltip(point, 'neutral')).toBe(base + ' · sem movimento observado');
  });

  it('com movement, acrescenta a proximidade depois do rótulo do movimento', () => {
    expect(stackChartPointTooltip(point, 'up', 'buy')).toBe(base + ' · subiu · A 1 zona de sinal de compra');
    expect(stackChartPointTooltip(point, 'down', 'sell')).toBe(base + ' · caiu · A 1 zona de sinal de venda');
    expect(stackChartPointTooltip(point, 'neutral', 'buy')).toBe(base + ' · sem movimento observado · A 1 zona de sinal de compra');
  });

  it('declara o tipo StackChartNearSignal e o terceiro parâmetro opcional', () => {
    expect(shared).toContain("export type StackChartNearSignal = 'buy' | 'sell';");
    expect(shared).toContain('nearSignal?: StackChartNearSignal');
  });
});

describe('spec 0111: regra de proximidade de sinal reaproveitada', () => {
  it('nível 5 a 1 zona de sinal de compra', () => {
    const r = row('AUSDT', 6, [3, 4, 5], [7, 1]);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
    expect(accumulationLevel(r)).toBe(5);
  });

  it('nível 1 a 1 zona de sinal de venda', () => {
    const r = row('AUSDT', 3, [4, 5, 6], [2, 8]);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
    expect(accumulationLevel(r)).toBe(1);
  });

  it('longe das 2 menos ativas: false', () => {
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [8, 1]))).toBe(false);
  });
});

describe('spec 0111: renderStackChart()', () => {
  const stack = body('renderStackChart');

  it('indexa as linhas do snapshot por símbolo', () => {
    expect(stack).toContain('const rowOf = new Map<string, MonitorRow>((snapshot?.rows ?? []).map((r) => [r.symbol, r]));');
    expect(stack).toContain('const row = rowOf.get(p.symbol);');
  });

  it('avalia isNearSignalInAccumulationReservoir e alterna a classe --near-signal', () => {
    expect(stack).toContain('const isNearSignal = row !== undefined && isNearSignalInAccumulationReservoir(row);');
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--near-signal', isNearSignal);");
    expect(renderer).toContain('isNearSignalInAccumulationReservoir,');
  });

  it("determina 'buy' no nível 5 e 'sell' caso contrário, e passa nearSignal ao tooltip", () => {
    expect(stack).toContain("const nearSignal = isNearSignal && row !== undefined ? (accumulationLevel(row) === 5 ? 'buy' : 'sell') : undefined;");
    expect(stack).toContain('const tip = stackChartPointTooltip(p, movement, nearSignal);');
    expect(renderer).toMatch(/\n  accumulationLevel,\n/);
  });

  it('mantém as cores de movimento e a seleção da spec 0110', () => {
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--up', movement === 'up');");
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--down', movement === 'down');");
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--neutral', movement === 'neutral');");
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--selected', symbol === stackSelectedSymbol);");
  });

  it('não altera renderZoneChart()', () => {
    const zone = body('renderZoneChart');
    expect(zone).not.toContain('isNearSignalInAccumulationReservoir');
    expect(zone).not.toContain('near-signal');
    expect(zone).not.toContain('nearSignal');
    expect(zone).toContain('const tip = zoneChartPointTooltip(p);');
  });
});

describe('spec 0111: CSS', () => {
  const selector = '.stack-chart-circle.stack-chart-circle--near-signal';

  it('texto azul claro vivo, negrito e sombra escura, igual ao Reservatório de Zona de Acumulação', () => {
    const rule = lastRule(selector);
    expect(rule).toContain('color: #38bdf8;');
    expect(rule).toContain('font-weight: 700;');
    expect(rule).toContain('text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);');
    const reservoir = lastRule('.reservoir-bubble.reservoir-bubble--near-signal');
    expect(reservoir).toContain('color: #38bdf8;');
    expect(reservoir).toContain('font-weight: 700;');
  });

  it('não altera background, border nem box-shadow', () => {
    const rule = lastRule(selector);
    expect(rule).not.toContain('background');
    expect(rule).not.toContain('border');
    expect(rule).not.toContain('box-shadow');
  });

  it('vem depois das cores de movimento e antes da seleção, que continua com a borda azul', () => {
    const idx = lastIndexOfRule(selector);
    for (const s of ['.stack-chart-circle--up', '.stack-chart-circle--down', '.stack-chart-circle--neutral']) {
      expect(idx, s).toBeGreaterThan(lastIndexOfRule(s));
    }
    expect(lastIndexOfRule('.stack-chart-circle.stack-chart-circle--selected')).toBeGreaterThan(idx);
    expect(lastRule('.stack-chart-circle.stack-chart-circle--selected')).toContain('border: 2.5px solid #38bdf8');
  });
});
