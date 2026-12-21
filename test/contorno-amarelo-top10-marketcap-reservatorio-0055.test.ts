import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { RESERVOIR_TOP_MARKETCAP_COUNT, topMarketCapSymbols } from '../app/shared/reservoir-top-marketcap';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0055: contorno amarelo nas bolhas do top 10 por marketcap no reservatório de zonas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const moduleSrc = read('app', 'shared', 'reservoir-top-marketcap.ts');

const row = (symbol: string, zone: number | undefined = 3, status: RowStatus = 'ok'): MonitorRow =>
  ({ symbol, status, zone }) as MonitorRow;

const symbols = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].map((s) => s + 'USDT');
const caps = Object.fromEntries(symbols.map((s, i) => [s, (100 - i) * 1000]));

describe('seleção do top 10 por marketcap', () => {
  it('pega as 10 maiores entre as linhas ok com zona válida', () => {
    const top = topMarketCapSymbols(symbols.map((s) => row(s)), caps);
    expect(RESERVOIR_TOP_MARKETCAP_COUNT).toBe(10);
    expect(top.size).toBe(10);
    expect(top.has('JUSDT')).toBe(true);
    expect(top.has('KUSDT')).toBe(false);
    expect(top.has('LUSDT')).toBe(false);
  });
  it('não depende da ordem das linhas', () => {
    const rows = symbols.map((s) => row(s)).reverse();
    expect([...topMarketCapSymbols(rows, caps)].sort()).toEqual(symbols.slice(0, 10).sort());
  });
  it('linhas não ok ou sem zona válida não contam, e a próxima entra', () => {
    const rows = symbols.map((s) => row(s));
    rows[0] = row('AUSDT', 3, 'error');
    rows[1] = { symbol: 'BUSDT', status: 'ok' } as MonitorRow;
    rows[2] = row('CUSDT', 3, 'unavailable');
    const top = topMarketCapSymbols(rows, caps);
    expect(top.has('AUSDT')).toBe(false);
    expect(top.has('BUSDT')).toBe(false);
    expect(top.has('CUSDT')).toBe(false);
    expect(top.has('KUSDT')).toBe(true);
    expect(top.has('LUSDT')).toBe(true);
    expect(top.size).toBe(9);
  });
  it('sem marketcap válido fica fora do top 10', () => {
    const c = { ...caps, AUSDT: 0, BUSDT: Number.NaN };
    delete (c as Record<string, number>).CUSDT;
    const top = topMarketCapSymbols(symbols.map((s) => row(s)), c);
    for (const s of ['AUSDT', 'BUSDT', 'CUSDT']) expect(top.has(s)).toBe(false);
    expect(top.has('LUSDT')).toBe(true);
    expect(top.size).toBe(9);
  });
  it('sem nenhum marketcap, conjunto vazio; menos de 10 com marketcap', () => {
    expect(topMarketCapSymbols(symbols.map((s) => row(s)), {}).size).toBe(0);
    expect(topMarketCapSymbols(symbols.slice(0, 4).map((s) => row(s)), caps).size).toBe(4);
  });
  it('empate mantém a ordem original', () => {
    const rows = [row('XUSDT'), row('YUSDT'), row('ZUSDT')];
    const top = topMarketCapSymbols(rows, { XUSDT: 5, YUSDT: 5, ZUSDT: 5 }, 2);
    expect([...top]).toEqual(['XUSDT', 'YUSDT']);
  });
});

describe('tela', () => {
  it('CSS do anel amarelo sem mexer em fundo e borda', () => {
    const m = css.match(/\.reservoir-bubble\.reservoir-bubble--top10\s*\{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/border-color:\s*#ffe600 !important;/);
    expect(m![1]).toMatch(/border-width:\s*3px;/);
    expect(m![1]).not.toMatch(/outline/);
    // Spec 0056: o contorno único amarelo passa a ser a própria borda, com brilho externo.
    expect(m![1]).not.toMatch(/background/);
    expect(css).toMatch(/\.reservoir-bubble--up\s*\{[^}]*background:\s*#15803d/);
    expect(css).toMatch(/\.reservoir-bubble--down\s*\{[^}]*background:\s*#dc2626/);
  });
  it('renderer aplica e remove a classe, usa marketCaps e atualiza o tooltip', () => {
    expect(renderer).toContain("from '../shared/reservoir-top-marketcap.js'");
    expect(renderer).toContain('topMarketCapSymbols(snap.rows, marketCaps)');
    expect(renderer).toContain("el.classList.toggle('reservoir-bubble--top10', isTop)");
    expect(renderer).toContain("(isTop ? ' · Top 10 por marketcap' : '')");
    const capsBlock = renderer.slice(renderer.indexOf('.getMarketCaps()'));
    expect(capsBlock.slice(0, 400)).toContain('if (reservoirOpen) renderReservoir(false);');
  });
  it('imports relativos com extensão .js', () => {
    for (const src of [moduleSrc, renderer]) {
      for (const m of src.matchAll(/from '(\.[^']+)'/g)) expect(m[1].endsWith('.js'), m[1]).toBe(true);
    }
  });
});
