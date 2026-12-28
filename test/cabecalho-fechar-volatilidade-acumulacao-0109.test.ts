import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartMeta } from '../app/shared/stack-chart';

// Spec 0109: o cabeçalho de "Volatilidade por Acumulação" mostra só "último ciclo HH:MM:SS"
// e o botão "×" fica no extremo direito superior do modal.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const css = read('static', 'styles.css');
const html = read('static', 'index.html');

function rule(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)' + esc + '\\s*\\{([^}]*)\\}'));
  expect(m, selector).not.toBeNull();
  return m![1];
}

function renderStackChartBody(): string {
  const start = renderer.indexOf('function renderStackChart(): void {');
  expect(start).toBeGreaterThan(-1);
  const end = renderer.indexOf('\nfunction ', start + 1);
  return renderer.slice(start, end === -1 ? undefined : end);
}

describe('spec 0109: stackChartMeta', () => {
  it('com timestamp válido retorna "último ciclo HH:MM:SS", sem timeframe nem "paridades"', () => {
    const at = new Date(2026, 11, 27, 21, 57, 3).getTime();
    const meta = stackChartMeta(at);
    expect(meta).toBe('último ciclo ' + new Date(at).toLocaleTimeString());
    expect(meta.startsWith('último ciclo ')).toBe(true);
    expect(meta).not.toContain('paridades');
    expect(meta).not.toContain('paridade');
    expect(meta).not.toContain('15m');
    expect(meta).not.toContain('·');
  });

  it('sem timestamp retorna string vazia', () => {
    expect(stackChartMeta()).toBe('');
    expect(stackChartMeta(undefined)).toBe('');
  });

  it('com 0, negativo ou NaN retorna string vazia', () => {
    expect(stackChartMeta(0)).toBe('');
    expect(stackChartMeta(-1)).toBe('');
    expect(stackChartMeta(NaN)).toBe('');
    expect(stackChartMeta(Infinity)).toBe('');
  });
});

describe('spec 0109: renderer', () => {
  it('importa stackChartMeta de ../shared/stack-chart', () => {
    expect(renderer).toMatch(/stackChartMeta,[\s\S]*?\} from '\.\.\/shared\/stack-chart\.js';/);
  });

  it('renderStackChart() usa stackChartMeta(snapshot.lastCycleAt) e não reservoirMeta', () => {
    const body = renderStackChartBody();
    expect(body).toContain('stackChartMeta(snapshot.lastCycleAt)');
    expect(body).toContain('stackMetaEl.textContent = meta');
    expect(body).not.toContain('reservoirMeta(');
  });

  it('os demais modais continuam usando reservoirMeta', () => {
    expect(renderer).toContain('reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt)');
  });
});

describe('spec 0109: estilos', () => {
  it('#stack-chart-meta usa a tipografia discreta dos metadados', () => {
    const r = rule('#stack-chart-meta');
    expect(r).toContain('color: var(--muted)');
    expect(r).toContain('font-size: 12px');
  });

  it('#stack-chart-close fica no extremo direito com margin-left: auto e visual escuro padronizado', () => {
    const r = rule('#stack-chart-close');
    for (const decl of [
      'margin-left: auto',
      'width: 30px',
      'height: 30px',
      'border-radius: 6px',
      'border: 1px solid var(--border)',
      'background: var(--bg)',
      'color: var(--text)',
      'font-size: 20px',
      'line-height: 1',
      'cursor: pointer',
      'display: flex',
      'align-items: center',
      'justify-content: center',
    ]) {
      expect(r).toContain(decl);
    }
    expect(rule('#stack-chart-close:hover')).toContain('background: var(--border)');
  });

  it('o botão "×" continua sendo o último elemento do cabeçalho do modal', () => {
    expect(html).toContain('<button type="button" id="stack-chart-close" class="reservoir-close" aria-label="Fechar">×</button>');
    const meta = html.indexOf('id="stack-chart-meta"');
    const close = html.indexOf('id="stack-chart-close"');
    expect(meta).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(meta);
  });
});
