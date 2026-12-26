import type { MonitorRow } from './monitor-types';
import { marketSignal, signalSortValue } from './market-signal.js';

export type SortKey = 'symbol' | 'dailyChange' | 'btcChange' | 'zone' | 'mostActive' | 'leastActive' | 'lastExtreme' | 'extremeVariation' | 'sinceExtreme' | 'signal';
export type SortDir = 'asc' | 'desc';

export const SORT_KEYS: readonly SortKey[] = ['symbol', 'dailyChange', 'btcChange', 'zone', 'mostActive', 'leastActive', 'lastExtreme', 'extremeVariation', 'sinceExtreme', 'signal'];

/** Valor ordenável de uma linha para a coluna; undefined = sem valor (vai sempre para o fim). */
export type ExtremeVariationFill = Readonly<Record<string, number | null | undefined>>;

export function sortValue(row: MonitorRow, key: SortKey, extremeVariationFill?: ExtremeVariationFill): number | string | undefined {
  if (key === 'symbol') return row.symbol;
  if (row.status !== 'ok') return undefined;
  switch (key) {
    case 'dailyChange':
      return row.dailyChangePct;
    case 'btcChange':
      return row.btcChangePct;
    case 'zone':
      return row.zone;
    case 'mostActive':
      // pela primeira zona listada (a mais ativa)
      return row.mostActiveZones?.[0];
    case 'leastActive':
      // pela primeira zona listada (a menos ativa)
      return row.leastActiveZones?.[0];
    case 'lastExtreme':
      // crescente: fundo antes de topo
      return row.lastExtreme === undefined ? undefined : row.lastExtreme === 'bottom' ? 0 : 1;
    case 'extremeVariation': {
      // Spec 0091: percentual preenchido do reservatório da paridade
      const v = extremeVariationFill?.[row.symbol];
      return v === null || v === undefined ? undefined : v;
    }
    case 'sinceExtreme':
      return row.sinceExtremePct;
    case 'signal':
      // crescente: Urso (venda) antes de Touro (compra); sem sinal vai para o fim
      return signalSortValue(marketSignal(row));
  }
}

function cmp(a: number | string, b: number | string): number {
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  return (a as number) - (b as number);
}

/**
 * Ordena (cópia) pela coluna e sentido pedidos. Linhas sem valor ficam no fim nos dois sentidos;
 * empates são desfeitos pela paridade em ordem alfabética crescente.
 */
export function sortRows(rows: readonly MonitorRow[], key: SortKey, dir: SortDir, extremeVariationFill?: ExtremeVariationFill): MonitorRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((ra, rb) => {
    const a = sortValue(ra, key, extremeVariationFill);
    const b = sortValue(rb, key, extremeVariationFill);
    const aMissing = a === undefined || (typeof a === 'number' && !Number.isFinite(a));
    const bMissing = b === undefined || (typeof b === 'number' && !Number.isFinite(b));
    if (aMissing !== bMissing) return aMissing ? 1 : -1;
    if (!aMissing && !bMissing) {
      const c = cmp(a!, b!);
      if (c !== 0) return sign * c;
    }
    return cmp(ra.symbol, rb.symbol);
  });
}
