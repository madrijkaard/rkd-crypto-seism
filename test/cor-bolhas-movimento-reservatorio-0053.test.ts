import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { initialMovement, movementLabel, ReservoirMovementTracker } from '../app/shared/reservoir-movement';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0053: cor das bolhas do reservatório conforme o último movimento entre zonas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const moduleSrc = read('app', 'shared', 'reservoir-movement.ts');

const row = (symbol: string, zone: number | undefined, p?: number[], status: RowStatus = 'ok'): MonitorRow =>
  ({ symbol, status, zone, path: p }) as MonitorRow;

describe('estado inicial pelo caminho de zonas', () => {
  it('última transição de subida', () => {
    expect(initialMovement([1, 2, 3, 4, 5, 4, 3, 2, 3], 3)).toBe('up');
  });
  it('última transição de queda', () => {
    expect(initialMovement([1, 2, 3, 4, 3], 3)).toBe('down');
  });
  it('menos de 2 zonas, vazio ou ausente: neutro', () => {
    expect(initialMovement([5], 5)).toBe('neutral');
    expect(initialMovement([], 5)).toBe('neutral');
    expect(initialMovement(undefined, 5)).toBe('neutral');
  });
});

describe('acompanhamento a cada atualização', () => {
  it('subiu de nível: up', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('BTCUSDT', 3, [3])]);
    t.update([row('BTCUSDT', 5, [3])]);
    expect(t.movementOf('BTCUSDT')).toBe('up');
  });
  it('caiu de nível: down', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('BTCUSDT', 6, [6])]);
    t.update([row('BTCUSDT', 4, [6])]);
    expect(t.movementOf('BTCUSDT')).toBe('down');
  });
  it('zona igual mantém o último status', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('AUSDT', 3, [3]), row('BUSDT', 6, [6]), row('CUSDT', 2, [2])]);
    t.update([row('AUSDT', 4), row('BUSDT', 5), row('CUSDT', 2)]);
    t.update([row('AUSDT', 4), row('BUSDT', 5), row('CUSDT', 2)]);
    t.update([row('AUSDT', 4), row('BUSDT', 5), row('CUSDT', 2)]);
    expect(t.movementOf('AUSDT')).toBe('up');
    expect(t.movementOf('BUSDT')).toBe('down');
    expect(t.movementOf('CUSDT')).toBe('neutral');
  });
  it('muda de direção quando o movimento inverte', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('AUSDT', 3)]);
    t.update([row('AUSDT', 5)]);
    t.update([row('AUSDT', 4)]);
    expect(t.movementOf('AUSDT')).toBe('down');
    t.update([row('AUSDT', 4)]);
    expect(t.movementOf('AUSDT')).toBe('down');
    t.update([row('AUSDT', 6)]);
    expect(t.movementOf('AUSDT')).toBe('up');
  });
  it('primeira vez usa o path', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('BTCUSDT', 3, [1, 2, 1, 2, 3]), row('ETHUSDT', 3, [4, 3]), row('XUSDT', 2, [2])]);
    expect(t.movementOf('BTCUSDT')).toBe('up');
    expect(t.movementOf('ETHUSDT')).toBe('down');
    expect(t.movementOf('XUSDT')).toBe('neutral');
  });
  it('troca de tempo gráfico zera o acompanhamento', () => {
    const t = new ReservoirMovementTracker();
    t.setTimeframe('15m');
    t.update([row('AUSDT', 2)]);
    t.update([row('AUSDT', 5)]);
    expect(t.movementOf('AUSDT')).toBe('up');
    t.setTimeframe('15m');
    expect(t.movementOf('AUSDT')).toBe('up');
    t.setTimeframe('1h');
    expect(t.size).toBe(0);
    t.update([row('AUSDT', 7, [8, 7])]);
    expect(t.movementOf('AUSDT')).toBe('down');
  });
  it('paridade que deixa de estar ok sai e, ao voltar, recomeça pelo path', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('AUSDT', 2), row('BUSDT', 2)]);
    t.update([row('AUSDT', 4), row('BUSDT', 4)]);
    expect(t.movementOf('AUSDT')).toBe('up');
    t.update([row('AUSDT', 4, undefined, 'error'), row('BUSDT', 4, undefined, 'unavailable')]);
    expect(t.size).toBe(0);
    t.update([row('AUSDT', 1, [3, 1]), row('BUSDT', 6, [6])]);
    expect(t.movementOf('AUSDT')).toBe('down');
    expect(t.movementOf('BUSDT')).toBe('neutral');
  });
  it('linhas sem zona válida não entram; símbolo desconhecido é neutro', () => {
    const t = new ReservoirMovementTracker();
    t.update([row('AUSDT', undefined), row('BUSDT', 9), row('CUSDT', 3, [3], 'loading')]);
    expect(t.size).toBe(0);
    expect(t.movementOf('ZZZ')).toBe('neutral');
  });
});

describe('tooltip', () => {
  it('texto do movimento', () => {
    expect(movementLabel('up')).toBe('subiu');
    expect(movementLabel('down')).toBe('caiu');
    expect(movementLabel('neutral')).toBe('sem movimento observado');
  });
});

describe('tela', () => {
  it('CSS verde, vermelho e transição de cor', () => {
    expect(css).toMatch(/\.reservoir-bubble--up\s*\{[^}]*border-color:\s*#3fd6c6[^}]*rgba\(38,\s*166,\s*154/);
    expect(css).toMatch(/\.reservoir-bubble--down\s*\{[^}]*border-color:\s*#ff7b78[^}]*rgba\(239,\s*83,\s*80/);
    expect(css).toMatch(/\.reservoir-bubble \{ transition: transform 900ms cubic-bezier\(0\.22, 1, 0\.36, 1\), background 400ms ease, border-color 400ms ease; \}/);
    const blocks = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g) ?? [];
    expect(blocks.some((b) => b.includes('.reservoir-bubble { transition: none; }'))).toBe(true);
  });
  it('renderer atualiza o tracker a cada snapshot e aplica classes e tooltip', () => {
    expect(renderer).toContain("from '../shared/reservoir-movement.js'");
    expect(renderer.match(/trackReservoirMovement\(snap\);/g)?.length).toBe(2);
    expect(renderer).toContain('movementTracker.setTimeframe(snap.timeframe);');
    for (const c of ['reservoir-bubble--up', 'reservoir-bubble--down', 'reservoir-bubble--neutral']) expect(renderer).toContain(c);
    expect(renderer).toContain("b.symbol + ' · Z' + b.zone + ' · ' + movementLabel(movement)");
    expect(renderer).toContain("const bubbleEls = new Map<string, HTMLDivElement>();");
  });
  it('imports relativos com extensão .js', () => {
    for (const src of [moduleSrc, renderer]) {
      for (const m of src.matchAll(/from '(\.[^']+)'/g)) expect(m[1].endsWith('.js'), m[1]).toBe(true);
    }
  });
});
