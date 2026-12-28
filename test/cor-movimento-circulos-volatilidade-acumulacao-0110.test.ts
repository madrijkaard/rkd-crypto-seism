import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartPointTooltip, type StackChartPoint } from '../app/shared/stack-chart';

// Spec 0110: círculos de "Volatilidade por Acumulação" coloridos conforme o último movimento
// entre zonas (verde subiu, vermelho caiu, neutro sem movimento observado).

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const css = read('static', 'styles.css');
const shared = read('app', 'shared', 'stack-chart.ts');

const point: StackChartPoint = { symbol: 'BTCUSDT', label: 'BTC', pct: 12.5, zones: 4, countedZones: [1, 2, 3, 4] };
const base = 'BTCUSDT · Acumulação 12,5% · 4 zonas percorridas';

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

describe('spec 0110: stackChartPointTooltip', () => {
  it('sem movement mantém o formato anterior', () => {
    expect(stackChartPointTooltip(point)).toBe(base);
    expect(stackChartPointTooltip(point, undefined)).toBe(base);
  });

  it("com 'up' acrescenta 'subiu'", () => {
    expect(stackChartPointTooltip(point, 'up')).toBe(base + ' · subiu');
  });

  it("com 'down' acrescenta 'caiu'", () => {
    expect(stackChartPointTooltip(point, 'down')).toBe(base + ' · caiu');
  });

  it("com 'neutral' acrescenta 'sem movimento observado'", () => {
    expect(stackChartPointTooltip(point, 'neutral')).toBe(base + ' · sem movimento observado');
  });

  it('importa movementLabel e Movement de ./reservoir-movement.js', () => {
    expect(shared).toMatch(/import \{ movementLabel, type Movement \} from '\.\/reservoir-movement\.js';/);
    expect(shared).toContain('movement?: Movement');
  });
});

describe('spec 0110: renderStackChart()', () => {
  const stack = body('renderStackChart');

  it('consulta movementTracker.movementOf(p.symbol)', () => {
    expect(stack).toContain('const movement = movementTracker.movementOf(p.symbol);');
  });

  it('alterna as três classes de movimento', () => {
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--up', movement === 'up');");
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--down', movement === 'down');");
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--neutral', movement === 'neutral');");
  });

  it('passa movement para o tooltip e mantém a seleção', () => {
    expect(stack).toContain('const tip = stackChartPointTooltip(p, movement, nearSignal);');
    expect(stack).toContain("el.classList.toggle('stack-chart-circle--selected', symbol === stackSelectedSymbol);");
  });

  it('não altera renderZoneChart()', () => {
    const zone = body('renderZoneChart');
    expect(zone).not.toContain('movementTracker');
    expect(zone).not.toContain('stack-chart-circle--up');
    expect(zone).not.toContain('stack-chart-circle--down');
    expect(zone).toContain('const tip = zoneChartPointTooltip(p);');
  });

  it('o movementTracker é atualizado a cada snapshot e reiniciado ao trocar o tempo gráfico', () => {
    expect(renderer).toContain('movementTracker.setTimeframe(snap.timeframe);');
    expect(renderer).toContain('movementTracker.update(snap.rows);');
  });
});

describe('spec 0110: CSS', () => {
  it('verde para subida e vermelho para queda, com a paleta do Reservatório de Zona de Acumulação', () => {
    const up = lastRule('.stack-chart-circle--up');
    expect(up).toContain('background: #15803d');
    expect(up).toContain('border-color: #4ade80');
    expect(up).toContain('color: #ffffff');
    const down = lastRule('.stack-chart-circle--down');
    expect(down).toContain('background: #dc2626');
    expect(down).toContain('border-color: #f87171');
    expect(down).toContain('color: #ffffff');
    expect(css).toMatch(/\.reservoir-bubble--up \{[^}]*#15803d/);
    expect(css).toMatch(/\.reservoir-bubble--down \{[^}]*#dc2626/);
  });

  it('neutro mantém o cinza padrão', () => {
    const neutral = lastRule('.stack-chart-circle--neutral');
    expect(neutral).toContain('background: #1f2937');
    expect(neutral).toContain('border-color: #9ca3af');
    expect(neutral).toContain('color: #f8fafc');
  });

  it('transição inclui background 400ms ease e reduced-motion continua com transition: none', () => {
    const transitions = css.match(/(?:^|\n)\.stack-chart-circle \{[^}]*transition:[^}]*\}/g) ?? [];
    expect(transitions.length).toBeGreaterThan(0);
    for (const t of transitions) expect(t).toContain('background 400ms ease');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.stack-chart-circle \{ transition: none; \} \}/);
  });

  it('seleção e hover vêm depois das cores e mantêm a borda azul', () => {
    const upIdx = lastIndexOfRule('.stack-chart-circle--up');
    const downIdx = lastIndexOfRule('.stack-chart-circle--down');
    const selIdx = lastIndexOfRule('.stack-chart-circle.stack-chart-circle--selected');
    const hoverIdx = lastIndexOfRule('.stack-chart-circle:hover');
    expect(selIdx).toBeGreaterThan(Math.max(upIdx, downIdx));
    expect(hoverIdx).toBeGreaterThan(Math.max(upIdx, downIdx));
    const sel = lastRule('.stack-chart-circle.stack-chart-circle--selected');
    expect(sel).toContain('border: 2.5px solid #38bdf8');
    expect(sel).toContain('box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.35)');
    expect(sel).toContain('z-index: 9');
    expect(sel).not.toContain('background');
    const hover = lastRule('.stack-chart-circle:hover');
    expect(hover).toContain('border-color: #38bdf8');
    expect(hover).not.toContain('background');
  });
});
