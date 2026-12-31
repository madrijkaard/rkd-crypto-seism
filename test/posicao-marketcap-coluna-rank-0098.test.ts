import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { marketCapRankMap, sortByMarketCap } from '../app/shared/market-cap-sort';
import { filterRows } from '../app/shared/table-filter';
import { filterSequentialOccurrences } from '../app/shared/sequential-occurrences';
import { filterSupportResistance, isSupportCandidate, isResistanceCandidate } from '../app/shared/support-resistance-share';
import { sortRows } from '../app/shared/table-sort';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0098: a coluna "#" mantém a posição original por marketcap de cada paridade,
// mesmo com filtros (Suporte, Resistência, Sobrecomprado, Sobrevendido, busca) ou ordenação por outra coluna.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

type Kind = 'support' | 'resistance' | 'overbought' | 'oversold' | 'none';

const row = (symbol: string, kind: Kind, over: Partial<MonitorRow> = {}): MonitorRow => {
  const base: MonitorRow = { symbol, status: 'ok', zone: 5, mostActiveZones: [3, 4, 6], leastActiveZones: [1, 8], path: [4, 5], dailyChangePct: 0, ...over };
  if (kind === 'support') return { ...base, zone: 8, mostActiveZones: [7, 3, 2], leastActiveZones: [1, 4] };
  if (kind === 'resistance') return { ...base, zone: 1, mostActiveZones: [7, 3, 2], leastActiveZones: [8, 1] };
  if (kind === 'overbought') return { ...base, path: [1, 2, 3, 4, 5] };
  if (kind === 'oversold') return { ...base, path: [8, 7, 6, 5, 4] };
  return base;
};

// Ordem de entrada diferente da ordem por marketcap.
const rows: MonitorRow[] = [
  row('AAAUSDT', 'none', { dailyChangePct: 5 }),
  row('SOLUSDT', 'support', { dailyChangePct: -3 }),
  row('BTCUSDT', 'overbought', { dailyChangePct: 1 }),
  row('KITEUSDT', 'support', { dailyChangePct: 8 }),
  row('ZZZUSDT', 'oversold', { dailyChangePct: -7 }),
  row('ETHUSDT', 'resistance', { dailyChangePct: 2 }),
  row('BCHUSDT', 'resistance', { dailyChangePct: -1 }),
  row('XRPUSDT', 'overbought', { dailyChangePct: 4 }),
  row('BBBUSDT', 'none', { dailyChangePct: 0 }),
  row('ADAUSDT', 'oversold', { dailyChangePct: 6 }),
  row('DOGEUSDT', 'support', { dailyChangePct: -5 }),
  row('LTCUSDT', 'resistance', { dailyChangePct: 3 }),
];
const caps = {
  BTCUSDT: 900e9, ETHUSDT: 400e9, SOLUSDT: 100e9, XRPUSDT: 80e9, BCHUSDT: 60e9,
  ADAUSDT: 40e9, DOGEUSDT: 20e9, LTCUSDT: 10e9, KITEUSDT: 5e9,
};
// Ordem por marketcap: BTC 1, ETH 2, SOL 3, XRP 4, BCH 5, ADA 6, DOGE 7, LTC 8, KITE 9, AAA 10, ZZZ 11, BBB 12
const expectedOrder = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BCHUSDT', 'ADAUSDT', 'DOGEUSDT', 'LTCUSDT', 'KITEUSDT', 'AAAUSDT', 'ZZZUSDT', 'BBBUSDT'];

const syms = (list: readonly MonitorRow[]) => list.map((r) => r.symbol);

/** Mesmo pipeline do renderer: ordena, filtra por texto, Sobrecomprado/Sobrevendido e Suporte/Resistência. */
function visibleRows(
  all: readonly MonitorRow[],
  marketCaps: Record<string, number>,
  opts: { query?: string; overbought?: boolean; oversold?: boolean; support?: boolean; resistance?: boolean; sortKey?: Parameters<typeof sortRows>[1]; sortDir?: Parameters<typeof sortRows>[2] } = {},
): MonitorRow[] {
  const ordered = opts.sortKey ? sortRows(all, opts.sortKey, opts.sortDir ?? 'asc') : sortByMarketCap(all, marketCaps);
  const textFiltered = filterRows(ordered, opts.query ?? '');
  const sequentialFiltered = filterSequentialOccurrences(textFiltered, !!opts.overbought, !!opts.oversold);
  return filterSupportResistance(sequentialFiltered, !!opts.support, !!opts.resistance);
}

/** Texto da coluna "#" como o renderer passa a calcular (spec 0098). */
function rankTexts(all: readonly MonitorRow[], marketCaps: Record<string, number>, visible: readonly MonitorRow[]): string[] {
  const ranks = marketCapRankMap(all, marketCaps);
  return visible.map((r, i) => String(ranks.get(r.symbol) ?? i + 1));
}

describe('spec 0098: marketCapRankMap', () => {
  it('atribui posições 1..N em ordem decrescente de marketcap', () => {
    const ranks = marketCapRankMap(rows, caps);
    expect(syms(sortByMarketCap(rows, caps))).toEqual(expectedOrder);
    expectedOrder.forEach((s, i) => expect(ranks.get(s)).toBe(i + 1));
    expect(ranks.size).toBe(rows.length);
  });

  it('paridades sem marketcap válido vão para o fim em ordem estável', () => {
    const ranks = marketCapRankMap(rows, { ...caps, LTCUSDT: 0, DOGEUSDT: NaN });
    // sem LTC e DOGE: BTC ETH SOL XRP BCH ADA KITE, depois AAA ZZZ BBB DOGE LTC (ordem de entrada)
    expect(ranks.get('KITEUSDT')).toBe(7);
    expect(ranks.get('AAAUSDT')).toBe(8);
    expect(ranks.get('ZZZUSDT')).toBe(9);
    expect(ranks.get('BBBUSDT')).toBe(10);
    expect(ranks.get('DOGEUSDT')).toBe(11);
    expect(ranks.get('LTCUSDT')).toBe(12);
  });

  it('sem nenhum marketcap carregado usa a ordem original', () => {
    const ranks = marketCapRankMap(rows, {});
    rows.forEach((r, i) => expect(ranks.get(r.symbol)).toBe(i + 1));
  });

  it('não altera rows nem marketCaps', () => {
    const rowsCopy = JSON.parse(JSON.stringify(rows));
    const capsCopy = { ...caps };
    marketCapRankMap(rows, caps);
    expect(rows).toEqual(rowsCopy);
    expect(caps).toEqual(capsCopy);
  });
});

describe('spec 0098: posição original preservada nos filtros', () => {
  const ranks = marketCapRankMap(rows, caps);

  it('os dados de teste cobrem Suporte, Resistência, Sobrecomprado e Sobrevendido', () => {
    expect(isSupportCandidate(rows.find((r) => r.symbol === 'SOLUSDT')!)).toBe(true);
    expect(isResistanceCandidate(rows.find((r) => r.symbol === 'ETHUSDT')!)).toBe(true);
  });

  it('sem filtros, na ordem por marketcap, exibe 1..N', () => {
    const visible = visibleRows(rows, caps);
    expect(rankTexts(rows, caps, visible)).toEqual(rows.map((_, i) => String(i + 1)));
  });

  it('filtro de Suporte', () => {
    const visible = visibleRows(rows, caps, { support: true });
    expect(syms(visible)).toEqual(['SOLUSDT', 'DOGEUSDT', 'KITEUSDT']);
    expect(rankTexts(rows, caps, visible)).toEqual(['3', '7', '9']);
  });

  it('filtro de Resistência', () => {
    const visible = visibleRows(rows, caps, { resistance: true });
    expect(syms(visible)).toEqual(['ETHUSDT', 'BCHUSDT', 'LTCUSDT']);
    expect(rankTexts(rows, caps, visible)).toEqual(['2', '5', '8']);
  });

  it('filtro de Sobrecomprado', () => {
    const visible = visibleRows(rows, caps, { overbought: true });
    expect(syms(visible)).toEqual(['BTCUSDT', 'XRPUSDT']);
    expect(rankTexts(rows, caps, visible)).toEqual(['1', '4']);
  });

  it('filtro de Sobrevendido', () => {
    const visible = visibleRows(rows, caps, { oversold: true });
    expect(syms(visible)).toEqual(['ADAUSDT', 'ZZZUSDT']);
    expect(rankTexts(rows, caps, visible)).toEqual(['6', '11']);
  });

  it('filtros combinados (Suporte + Resistência, Sobrecomprado + Sobrevendido, Suporte + busca)', () => {
    const sr = visibleRows(rows, caps, { support: true, resistance: true });
    expect(rankTexts(rows, caps, sr)).toEqual(syms(sr).map((s) => String(ranks.get(s))));
    expect(rankTexts(rows, caps, sr)).not.toEqual(sr.map((_, i) => String(i + 1)));

    const oo = visibleRows(rows, caps, { overbought: true, oversold: true });
    expect(syms(oo)).toEqual(['BTCUSDT', 'XRPUSDT', 'ADAUSDT', 'ZZZUSDT']);
    expect(rankTexts(rows, caps, oo)).toEqual(['1', '4', '6', '11']);

    const sq = visibleRows(rows, caps, { support: true, query: 'sol' });
    expect(syms(sq)).toEqual(['SOLUSDT']);
    expect(rankTexts(rows, caps, sq)).toEqual(['3']);
  });

  it('busca por texto', () => {
    const visible = visibleRows(rows, caps, { query: 'usdt' });
    expect(rankTexts(rows, caps, visible)).toEqual(expectedOrder.map((_, i) => String(i + 1)));
    const kite = visibleRows(rows, caps, { query: 'kite' });
    expect(syms(kite)).toEqual(['KITEUSDT']);
    expect(rankTexts(rows, caps, kite)).toEqual(['9']);
    const zzz = visibleRows(rows, caps, { query: 'zzz' });
    expect(rankTexts(rows, caps, zzz)).toEqual(['11']);
  });

  it('ordenação por outra coluna (Variação) mantém a posição original por marketcap', () => {
    const asc = visibleRows(rows, caps, { sortKey: 'dailyChange', sortDir: 'asc' });
    expect(syms(asc)).not.toEqual(expectedOrder);
    expect(rankTexts(rows, caps, asc)).toEqual(syms(asc).map((s) => String(ranks.get(s))));
    const desc = visibleRows(rows, caps, { sortKey: 'zone', sortDir: 'desc', support: true });
    expect(rankTexts(rows, caps, desc)).toEqual(syms(desc).map((s) => String(ranks.get(s))));
    expect([...rankTexts(rows, caps, desc)].sort()).toEqual(['3', '7', '9']);
  });
});

describe('spec 0098: ligação no renderer.ts', () => {
  it('importa marketCapRankMap e calcula o mapa sobre snap.rows completo', () => {
    expect(renderer).toMatch(/import \{[^}]*marketCapRankMap[^}]*\} from '\.\.\/shared\/market-cap-sort\.js';/);
    expect(renderer).toContain('const marketCapRanks = marketCapRankMap(snap.rows, marketCaps);');
  });

  it('preenche a célula da coluna "#" com a posição do mapa, dentro do bloco !noResults', () => {
    const start = renderer.indexOf('if (!noResults) {');
    const block = renderer.slice(start, renderer.indexOf('}', renderer.indexOf('});', start)) + 1);
    expect(block).toContain('views.get(row.symbol)!.index');
    expect(block).toContain('String(marketCapRanks.get(row.symbol) ?? i + 1)');
    const ranksAt = renderer.indexOf('const marketCapRanks = marketCapRankMap(snap.rows, marketCaps);');
    expect(ranksAt).toBeGreaterThan(-1);
    expect(ranksAt).toBeLessThan(start);
    // calculado antes de qualquer filtro
    expect(ranksAt).toBeGreaterThan(renderer.indexOf('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);'));
  });
});
