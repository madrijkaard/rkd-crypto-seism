import type { MonitorRow } from './monitor-types';

/** Marketcap em USD por paridade (ex.: { BTCUSDT: 889386567409 }); paridades sem valor não aparecem. */
export type MarketCaps = Record<string, number>;

/** Marketcap válido de uma paridade: número finito e maior que zero; senão undefined. */
export function marketCapOf(marketCaps: Readonly<MarketCaps>, symbol: string): number | undefined {
  const v = Object.prototype.hasOwnProperty.call(marketCaps, symbol) ? marketCaps[symbol] : undefined;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
}

/** true se há pelo menos um marketcap válido. */
export function hasMarketCaps(marketCaps: Readonly<MarketCaps>): boolean {
  return Object.keys(marketCaps).some((s) => marketCapOf(marketCaps, s) !== undefined);
}

/**
 * Ordena (cópia) do maior para o menor marketcap. Linhas sem marketcap válido vão para o fim,
 * e empates mantêm a ordem em que vieram (ordenação estável). Sem nenhum marketcap, devolve a ordem original.
 */
export function sortByMarketCap(rows: readonly MonitorRow[], marketCaps: Readonly<MarketCaps>): MonitorRow[] {
  return rows
    .map((row, index) => ({ row, index, cap: marketCapOf(marketCaps, row.symbol) }))
    .sort((a, b) => {
      if ((a.cap === undefined) !== (b.cap === undefined)) return a.cap === undefined ? 1 : -1;
      if (a.cap !== undefined && b.cap !== undefined && a.cap !== b.cap) return b.cap - a.cap;
      return a.index - b.index;
    })
    .map((x) => x.row);
}

/**
 * Spec 0098: posição original (1..N) de cada paridade no ranking por marketcap do snapshot completo,
 * antes de qualquer filtro ou ordenação por outra coluna. Usa a mesma regra de sortByMarketCap:
 * maior para menor marketcap, sem marketcap válido no fim em ordem estável e, sem nenhum marketcap,
 * a ordem original. Não altera rows nem marketCaps.
 */
export function marketCapRankMap(rows: readonly MonitorRow[], marketCaps: Readonly<MarketCaps>): Map<string, number> {
  const ranks = new Map<string, number>();
  sortByMarketCap(rows, marketCaps).forEach((row, index) => {
    if (!ranks.has(row.symbol)) ranks.set(row.symbol, index + 1);
  });
  return ranks;
}
