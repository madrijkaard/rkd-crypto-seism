import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  bearShareTooltip,
  bullShareTooltip,
  formatSignalSharePct,
  marketSignalShare,
} from '../app/shared/market-signal-share';
import { marketSignal, SIGNAL_ICONS } from '../app/shared/market-signal';
import { filterRows } from '../app/shared/table-filter';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');

/** Touro (compra): zona acima das 3 mais ativas e entre as 2 menos ativas. */
function bull(symbol: string): MonitorRow {
  return { symbol, status: 'ok', zone: 7, mostActiveZones: [2, 3, 4], leastActiveZones: [1, 7] };
}
/** Urso (venda): zona abaixo das 3 mais ativas e entre as 2 menos ativas. */
function bear(symbol: string): MonitorRow {
  return { symbol, status: 'ok', zone: 1, mostActiveZones: [4, 5, 6], leastActiveZones: [1, 8] };
}
/** Carregada, mas sem sinal na coluna "Sinal". */
function none(symbol: string): MonitorRow {
  return { symbol, status: 'ok', zone: 5, mostActiveZones: [4, 5, 6], leastActiveZones: [1, 8] };
}
function notOk(symbol: string, status: RowStatus): MonitorRow {
  return { ...bull(symbol), status };
}
function many<T>(n: number, make: (i: number) => T): T[] {
  return Array.from({ length: n }, (_, i) => make(i));
}

describe('percentuais de Touro e Urso: pré-condição dos dados de teste', () => {
  it('as linhas de teste têm o sinal esperado na coluna "Sinal"', () => {
    expect(marketSignal(bull('A'))).toBe('bull');
    expect(marketSignal(bear('B'))).toBe('bear');
    expect(marketSignal(none('C'))).toBeUndefined();
  });
});

describe('percentuais de Touro e Urso: cálculo', () => {
  it('sem criptos carregadas: total 0 e percentuais indefinidos', () => {
    expect(marketSignalShare([])).toEqual({ bullCount: 0, bearCount: 0, total: 0, bullPct: undefined, bearPct: undefined });
    const onlyBad = [notOk('A', 'loading'), notOk('B', 'error'), notOk('C', 'unavailable')];
    expect(marketSignalShare(onlyBad)).toEqual({ bullCount: 0, bearCount: 0, total: 0, bullPct: undefined, bearPct: undefined });
  });

  it('só touros: 100% Touro e 0% Urso', () => {
    const s = marketSignalShare(many(5, (i) => bull('B' + i)));
    expect(s).toEqual({ bullCount: 5, bearCount: 0, total: 5, bullPct: 100, bearPct: 0 });
  });

  it('só ursos: 0% Touro e 100% Urso', () => {
    const s = marketSignalShare(many(4, (i) => bear('B' + i)));
    expect(s).toEqual({ bullCount: 0, bearCount: 4, total: 4, bullPct: 0, bearPct: 100 });
  });

  it('misto com linhas sem sinal: as sem sinal entram no total (100%)', () => {
    const rows = [...many(3, (i) => bull('U' + i)), ...many(2, (i) => bear('D' + i)), ...many(5, (i) => none('N' + i))];
    const s = marketSignalShare(rows);
    expect(s.total).toBe(10);
    expect(s.bullCount).toBe(3);
    expect(s.bearCount).toBe(2);
    expect(s.bullPct).toBeCloseTo(30, 10);
    expect(s.bearPct).toBeCloseTo(20, 10);
  });

  it('ignora linhas não carregadas (loading, unavailable, error), mesmo com dados de touro', () => {
    const rows = [bull('A'), bear('B'), notOk('C', 'loading'), notOk('D', 'unavailable'), notOk('E', 'error')];
    const s = marketSignalShare(rows);
    expect(s.total).toBe(2);
    expect(s.bullCount).toBe(1);
    expect(s.bearCount).toBe(1);
    expect(s.bullPct).toBe(50);
    expect(s.bearPct).toBe(50);
  });

  it('arredonda para inteiro na exibição, como o percentual do tempo do mercado', () => {
    // 1 de 3 = 33,33...%; 2 de 3 = 66,66...%
    const s = marketSignalShare([bull('A'), bear('B'), bear('C')]);
    expect(formatSignalSharePct(s.bullPct)).toBe('33%');
    expect(formatSignalSharePct(s.bearPct)).toBe('67%');
    // 1 de 8 = 12,5% arredonda para 13%
    const t = marketSignalShare([bull('A'), ...many(7, (i) => none('N' + i))]);
    expect(formatSignalSharePct(t.bullPct)).toBe('13%');
    expect(formatSignalSharePct(undefined)).toBe('—');
  });

  it('não altera as linhas recebidas', () => {
    const rows = [bull('A'), bear('B'), none('C')];
    const copy = JSON.parse(JSON.stringify(rows));
    marketSignalShare(rows);
    expect(rows).toEqual(copy);
  });

  it('é independente dos filtros da tabela: usa todas as linhas carregadas', () => {
    const rows = [bull('BTCUSDT'), bear('ETHUSDT'), bull('SOLUSDT'), none('ADAUSDT'), bear('XRPUSDT')];
    const filtered = filterRows(rows, 'btc');
    expect(filtered.length).toBeLessThan(rows.length);
    const all = marketSignalShare(rows);
    expect(all).toEqual({ bullCount: 2, bearCount: 2, total: 5, bullPct: 40, bearPct: 40 });
    // o renderer passa snap.rows, antes de ordenar e filtrar
    const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
    expect(renderer).toContain('renderSignalShare(snap.rows);');
    const renderBody = renderer.slice(renderer.indexOf('function renderUnsafe()'), renderer.indexOf('// Ordenação: clique no cabeçalho'));
    const call = renderBody.indexOf('renderSignalShare(snap.rows);');
    expect(call).toBeGreaterThan(-1);
    expect(call).toBeLessThan(renderBody.indexOf('filterRows('));
  });
});

describe('percentuais de Touro e Urso: dicas', () => {
  it('mostra a contagem exata e o percentual arredondado', () => {
    const rows = [...many(12, (i) => bull('U' + i)), ...many(20, (i) => bear('D' + i)), ...many(104, (i) => none('N' + i))];
    const s = marketSignalShare(rows);
    expect(s.total).toBe(136);
    expect(bullShareTooltip(s)).toBe('Sinais de compra (Touro): 12/136 (9%)');
    expect(bearShareTooltip(s)).toBe('Sinais de venda (Urso): 20/136 (15%)');
  });

  it('sem base, a dica é "Calculando…"', () => {
    const s = marketSignalShare([]);
    expect(bullShareTooltip(s)).toBe('Calculando…');
    expect(bearShareTooltip(s)).toBe('Calculando…');
  });
});

describe('percentuais de Touro e Urso: linha de status (spec 0041)', () => {
  const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
  const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));

  it('coloca Touro e Urso na linha de status, na ordem Touro, Urso, Suporte, Resistência, Tempo', () => {
    const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
    const label = status.indexOf('id="status-label"');
    const levels = status.indexOf('id="status-levels"');
    const bull = status.indexOf('id="market-bull"');
    const bear = status.indexOf('id="market-bear"');
    const support = status.indexOf('id="market-support"');
    const weather = status.indexOf('id="market-weather"');
    expect(levels).toBeGreaterThan(label);
    expect(bull).toBeGreaterThan(levels);
    expect(bear).toBeGreaterThan(bull);
    expect(support).toBeGreaterThan(bear);
    expect(weather).toBeGreaterThan(support);
    expect(toolbar).not.toContain('id="market-bull"');
    expect(toolbar).not.toContain('id="market-bear"');
    expect(status).toContain('id="market-bull-pct"');
    expect(status).toContain('id="market-bear-pct"');
  });

  it('usa os mesmos ícones SVG da coluna "Sinal"', () => {
    expect(renderer).toMatch(/import \{[^}]*SIGNAL_ICONS[^}]*\} from '\.\.\/shared\/market-signal\.js'/);
    expect(renderer).toContain('bullIcon.innerHTML = SIGNAL_ICONS.bull;');
    expect(renderer).toContain('bearIcon.innerHTML = SIGNAL_ICONS.bear;');
    expect(SIGNAL_ICONS.bull).toContain('#26a69a');
    expect(SIGNAL_ICONS.bear).toContain('#ef5350');
    expect(css).toMatch(/\.signal-share\s*\{[^}]*display:\s*inline-flex/);
    expect(css).toMatch(/\.status-levels\s*\{[^}]*display:\s*flex/);
  });

  it('importa o cálculo com extensão .js', () => {
    expect(renderer).toMatch(/from '\.\.\/shared\/market-signal-share\.js'/);
    const mod = fs.readFileSync(path.join(root, 'app', 'shared', 'market-signal-share.ts'), 'utf8');
    expect(mod).toMatch(/import \{ marketSignal, type MarketSignal \} from '\.\/market-signal\.js'/);
  });
});
