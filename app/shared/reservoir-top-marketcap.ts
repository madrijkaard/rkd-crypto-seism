/**
 * Spec 0055: top 10 por marketcap entre as criptos que aparecem no reservatório de zonas.
 * Usa a mesma ordem padrão da tabela (sortByMarketCap), sem considerar busca, filtros ou ordenação da tabela.
 */

import { marketCapOf, sortByMarketCap, MarketCaps } from './market-cap-sort.js';
import type { MonitorRow } from './monitor-types.js';

export const RESERVOIR_TOP_MARKETCAP_COUNT = 10;

function inReservoir(row: MonitorRow): boolean {
  const z = row.zone;
  return row.status === 'ok' && typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;
}

/** Símbolos das até `count` maiores criptos por marketcap presentes no reservatório. */
export function topMarketCapSymbols(
  rows: readonly MonitorRow[],
  marketCaps: Readonly<MarketCaps>,
  count: number = RESERVOIR_TOP_MARKETCAP_COUNT,
): Set<string> {
  const visible = rows.filter(inReservoir);
  const ordered = sortByMarketCap(visible, marketCaps).filter((row) => marketCapOf(marketCaps, row.symbol) !== undefined);
  return new Set(ordered.slice(0, Math.max(0, count)).map((row) => row.symbol));
}
