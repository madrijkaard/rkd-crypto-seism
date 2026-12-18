import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  isResistanceCandidate,
  isSupportCandidate,
  resistanceShareTooltip,
  supportResistanceShare,
  supportShareTooltip,
  SUPPORT_RESISTANCE_ICONS,
} from '../app/shared/support-resistance-share';
import { formatSignalSharePct, marketSignalShare } from '../app/shared/market-signal-share';
import { marketSignal } from '../app/shared/market-signal';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');

const row = (symbol: string, zone: number, mostActiveZones: number[], leastActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone,
  mostActiveZones,
  leastActiveZones,
});

// Exemplos da spec 0040 e das capturas da spec 0039.
const supportNonAdjacent = row('SUPUSDT', 8, [7, 3, 2], [1, 4]);
const kite = row('KITEUSDT', 8, [6, 2, 5], [1, 8]);
const supportAdjacentNotLeast = row('SUP2USDT', 8, [5, 6, 7], [1, 2]);
const ff = row('FFUSDT', 8, [7, 6, 5], [1, 8]);
const bch = row('BCHUSDT', 1, [7, 3, 2], [8, 1]);
const resistanceAdjacentNotLeast = row('RES2USDT', 1, [4, 5, 6], [7, 8]);
const bear = row('BEARUSDT', 1, [4, 5, 6], [1, 8]);
const middle = row('MIDUSDT', 5, [3, 4, 6], [1, 8]);
const equalTop = row('EQUSDT', 4, [4, 6, 2], [1, 8]);

const notOk = (symbol: string, status: RowStatus): MonitorRow => ({ ...supportNonAdjacent, symbol, status });

describe('Suporte e Resistência (spec 0040): identificação', () => {
  it('Suporte com 3 mais ativas não vizinhas: Z8, mais ativas Z7 Z3 Z2, menos ativas Z1 Z4', () => {
    expect(marketSignal(supportNonAdjacent)).toBeUndefined();
    expect(isSupportCandidate(supportNonAdjacent)).toBe(true);
    expect(isResistanceCandidate(supportNonAdjacent)).toBe(false);
  });

  it('KITEUSDT: Z8, mais ativas Z6 Z2 Z5, menos ativas Z1 Z8 → Suporte', () => {
    expect(marketSignal(kite)).toBeUndefined();
    expect(isSupportCandidate(kite)).toBe(true);
    expect(isResistanceCandidate(kite)).toBe(false);
  });

  it('Suporte com 3 mais ativas vizinhas, mas zona atual fora das 2 menos ativas', () => {
    expect(marketSignal(supportAdjacentNotLeast)).toBeUndefined();
    expect(isSupportCandidate(supportAdjacentNotLeast)).toBe(true);
  });

  it('FFUSDT com Touro → não conta para Suporte', () => {
    expect(marketSignal(ff)).toBe('bull');
    expect(isSupportCandidate(ff)).toBe(false);
    expect(isResistanceCandidate(ff)).toBe(false);
  });

  it('BCHUSDT: Z1, mais ativas Z7 Z3 Z2, menos ativas Z8 Z1 → Resistência', () => {
    expect(marketSignal(bch)).toBeUndefined();
    expect(isResistanceCandidate(bch)).toBe(true);
    expect(isSupportCandidate(bch)).toBe(false);
  });

  it('Resistência com 3 mais ativas vizinhas, mas zona atual fora das 2 menos ativas', () => {
    expect(marketSignal(resistanceAdjacentNotLeast)).toBeUndefined();
    expect(isResistanceCandidate(resistanceAdjacentNotLeast)).toBe(true);
    expect(isSupportCandidate(resistanceAdjacentNotLeast)).toBe(false);
  });

  it('Urso válido: Z1, mais ativas Z4 Z5 Z6, menos ativas Z1 Z8 → não conta para Resistência', () => {
    expect(marketSignal(bear)).toBe('bear');
    expect(isResistanceCandidate(bear)).toBe(false);
    expect(isSupportCandidate(bear)).toBe(false);
  });

  it('zona dentro do intervalo das 3 mais ativas ou igual a uma delas → nem Suporte nem Resistência', () => {
    for (const r of [middle, equalTop, row('M2', 3, [3, 4, 6], [1, 2]), row('M3', 6, [3, 4, 6], [7, 8])]) {
      expect(isSupportCandidate(r)).toBe(false);
      expect(isResistanceCandidate(r)).toBe(false);
    }
  });

  it('linhas loading, unavailable e error nunca são Suporte nem Resistência', () => {
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(isSupportCandidate(notOk('X', st))).toBe(false);
      expect(isResistanceCandidate({ ...bch, status: st })).toBe(false);
    }
  });
});

describe('Suporte e Resistência (spec 0040): cálculo dos percentuais', () => {
  it('lista vazia ou sem linhas ok: total 0 e percentuais indefinidos, exibidos como "—"', () => {
    const empty = { supportCount: 0, resistanceCount: 0, total: 0, supportPct: undefined, resistancePct: undefined };
    expect(supportResistanceShare([])).toEqual(empty);
    expect(supportResistanceShare([notOk('A', 'loading'), notOk('B', 'error'), notOk('C', 'unavailable')])).toEqual(empty);
    expect(formatSignalSharePct(supportResistanceShare([]).supportPct)).toBe('—');
    expect(formatSignalSharePct(supportResistanceShare([]).resistancePct)).toBe('—');
  });

  it('linhas loading, unavailable e error ficam fora do total', () => {
    const s = supportResistanceShare([supportNonAdjacent, notOk('A', 'loading'), notOk('B', 'unavailable'), notOk('C', 'error')]);
    expect(s).toEqual({ supportCount: 1, resistanceCount: 0, total: 1, supportPct: 100, resistancePct: 0 });
  });

  it('linha ok com zona ou mais ativas ausentes ou inválidas entra no total, mas não nos numeradores', () => {
    const bad: MonitorRow[] = [
      { symbol: 'N1', status: 'ok', mostActiveZones: [7, 3, 2], leastActiveZones: [1, 4] },
      { symbol: 'N2', status: 'ok', zone: 8, leastActiveZones: [1, 4] },
      { symbol: 'N3', status: 'ok', zone: 9, mostActiveZones: [7, 3, 2] },
      { symbol: 'N4', status: 'ok', zone: 8, mostActiveZones: [7, 3] },
      { symbol: 'N5', status: 'ok', zone: 8, mostActiveZones: [7, 3, 0] },
      { symbol: 'N6', status: 'ok', zone: 0, mostActiveZones: [7, 3, 2] },
    ];
    const s = supportResistanceShare([supportNonAdjacent, bch, ...bad]);
    expect(s.total).toBe(8);
    expect(s.supportCount).toBe(1);
    expect(s.resistanceCount).toBe(1);
  });

  it('lista mista: contagens e percentuais', () => {
    const rows = [
      supportNonAdjacent,
      kite,
      supportAdjacentNotLeast,
      ff,
      bch,
      resistanceAdjacentNotLeast,
      bear,
      middle,
      equalTop,
      notOk('L', 'loading'),
    ];
    const s = supportResistanceShare(rows);
    expect(s.supportCount).toBe(3);
    expect(s.resistanceCount).toBe(2);
    expect(s.total).toBe(9);
    expect(s.supportPct).toBeCloseTo((3 / 9) * 100);
    expect(s.resistancePct).toBeCloseTo((2 / 9) * 100);
    expect(formatSignalSharePct(s.supportPct)).toBe('33%');
    expect(formatSignalSharePct(s.resistancePct)).toBe('22%');
  });

  it('arredondamento para inteiro', () => {
    // 1/8 = 12,5% → 13%; 1/6 ≈ 16,67% → 17%; 1/3 ≈ 33,33% → 33%.
    const eight = supportResistanceShare([supportNonAdjacent, ...Array.from({ length: 7 }, (_, i) => ({ ...middle, symbol: 'M' + i }))]);
    expect(formatSignalSharePct(eight.supportPct)).toBe('13%');
    const six = supportResistanceShare([bch, ...Array.from({ length: 5 }, (_, i) => ({ ...middle, symbol: 'M' + i }))]);
    expect(formatSignalSharePct(six.resistancePct)).toBe('17%');
    const three = supportResistanceShare([supportNonAdjacent, middle, middle]);
    expect(formatSignalSharePct(three.supportPct)).toBe('33%');
  });

  it('Suporte + Touro = criptos com zona acima das 3 mais ativas; Resistência + Urso = abaixo', () => {
    const rows = [supportNonAdjacent, kite, supportAdjacentNotLeast, ff, bch, resistanceAdjacentNotLeast, bear, middle];
    const sr = supportResistanceShare(rows);
    const sig = marketSignalShare(rows);
    const above = rows.filter((r) => (r.zone as number) > Math.max(...(r.mostActiveZones as number[]))).length;
    const below = rows.filter((r) => (r.zone as number) < Math.min(...(r.mostActiveZones as number[]))).length;
    expect(sr.supportCount + sig.bullCount).toBe(above);
    expect(sr.resistanceCount + sig.bearCount).toBe(below);
  });

  it('sem estado: chamadas com listas diferentes são independentes e as linhas não são alteradas', () => {
    const a = [supportNonAdjacent, kite, bch];
    const b = [ff, bear, middle];
    const before = JSON.stringify([a, b]);
    const sa1 = supportResistanceShare(a);
    const sb = supportResistanceShare(b);
    const sa2 = supportResistanceShare(a);
    expect(sa1).toEqual({ supportCount: 2, resistanceCount: 1, total: 3, supportPct: (2 / 3) * 100, resistancePct: (1 / 3) * 100 });
    expect(sb).toEqual({ supportCount: 0, resistanceCount: 0, total: 3, supportPct: 0, resistancePct: 0 });
    expect(sa2).toEqual(sa1);
    expect(JSON.stringify([a, b])).toBe(before);
  });
});

describe('Suporte e Resistência (spec 0040): dicas', () => {
  it('dicas com contagem exata', () => {
    const s = supportResistanceShare([
      ...Array.from({ length: 12 }, (_, i) => ({ ...supportNonAdjacent, symbol: 'S' + i })),
      ...Array.from({ length: 20 }, (_, i) => ({ ...bch, symbol: 'R' + i })),
      ...Array.from({ length: 104 }, (_, i) => ({ ...middle, symbol: 'M' + i })),
    ]);
    expect(s.total).toBe(136);
    expect(supportShareTooltip(s)).toBe('Suporte: zona acima das 3 mais ativas sem sinal de compra: 12/136 (9%)');
    expect(resistanceShareTooltip(s)).toBe('Resistência: zona abaixo das 3 mais ativas sem sinal de venda: 20/136 (15%)');
  });

  it('"Calculando…" sem base', () => {
    const s = supportResistanceShare([]);
    expect(supportShareTooltip(s)).toBe('Calculando…');
    expect(resistanceShareTooltip(s)).toBe('Calculando…');
  });
});

describe('Suporte e Resistência (spec 0040): ícones e linha de status', () => {
  const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

  it('ícones SVG com as cores #26a69a e #ef5350, 22 px e aria-hidden', () => {
    expect(SUPPORT_RESISTANCE_ICONS.support).toContain('<svg');
    expect(SUPPORT_RESISTANCE_ICONS.support).toContain('#26a69a');
    expect(SUPPORT_RESISTANCE_ICONS.support).toContain('width="22" height="22"');
    expect(SUPPORT_RESISTANCE_ICONS.support).toContain('aria-hidden="true"');
    expect(SUPPORT_RESISTANCE_ICONS.resistance).toContain('<svg');
    expect(SUPPORT_RESISTANCE_ICONS.resistance).toContain('#ef5350');
    expect(SUPPORT_RESISTANCE_ICONS.resistance).toContain('width="22" height="22"');
    expect(SUPPORT_RESISTANCE_ICONS.resistance).toContain('aria-hidden="true"');
    expect(SUPPORT_RESISTANCE_ICONS.support).not.toBe(SUPPORT_RESISTANCE_ICONS.resistance);
  });

  it('#status-levels dentro de .status, depois de #status-label, com Suporte antes de Resistência', () => {
    const start = html.indexOf('<div class="status">');
    expect(start).toBeGreaterThan(-1);
    const status = html.slice(start, html.indexOf('<div class="filter">'));
    const label = status.indexOf('id="status-label"');
    const levels = status.indexOf('id="status-levels"');
    const support = status.indexOf('id="market-support"');
    const resistance = status.indexOf('id="market-resistance"');
    expect(label).toBeGreaterThan(-1);
    expect(levels).toBeGreaterThan(label);
    expect(support).toBeGreaterThan(levels);
    expect(resistance).toBeGreaterThan(support);
    for (const id of ['market-support-icon', 'market-support-pct', 'market-resistance-icon', 'market-resistance-pct']) {
      expect(status).toContain('id="' + id + '"');
    }
    expect(status).toContain('class="status-levels"');
  });

  it('CSS: .status em flex, centralizado, com respiro vertical; .status-levels com margin-left: auto', () => {
    expect(css).toMatch(/\.status\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.status\s*\{[^}]*align-items:\s*center/);
    expect(css).toMatch(/\.status\s*\{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.status\s*\{[^}]*padding:\s*10px 16px/);
    expect(css).toMatch(/\.status-levels\s*\{[^}]*margin-left:\s*auto/);
    expect(css).toMatch(/\.status-levels\s*\{[^}]*display:\s*flex/);
  });

  it('renderer chama o cálculo com snap.rows e insere os ícones; imports com .js', () => {
    expect(renderer).toContain('renderSupportResistance(snap.rows);');
    expect(renderer).toContain('supportIcon.innerHTML = SUPPORT_RESISTANCE_ICONS.support;');
    expect(renderer).toContain('resistanceIcon.innerHTML = SUPPORT_RESISTANCE_ICONS.resistance;');
    expect(renderer).toMatch(/\} from '\.\.\/shared\/support-resistance-share\.js'/);
    const mod = fs.readFileSync(path.join(root, 'app', 'shared', 'support-resistance-share.ts'), 'utf8');
    expect(mod).toMatch(/import \{ marketSignal \} from '\.\/market-signal\.js'/);
  });
});
