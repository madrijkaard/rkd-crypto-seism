// Percentuais de sinais de compra (Touro) e de venda (Urso) na barra de cima (spec 0028).
import type { MonitorRow } from './monitor-types';
import { marketSignal } from './market-signal.js';

export interface MarketSignalShare {
  /** Linhas carregadas (status ok) com sinal de Touro (compra). */
  bullCount: number;
  /** Linhas carregadas (status ok) com sinal de Urso (venda). */
  bearCount: number;
  /** Total de criptos carregadas (linhas com status ok): equivale a 100%. */
  total: number;
  /** bullCount / total * 100; undefined quando total = 0. */
  bullPct: number | undefined;
  /** bearCount / total * 100; undefined quando total = 0. */
  bearPct: number | undefined;
}

/**
 * Conta os sinais da coluna "Sinal" em todas as linhas do snapshot (sem considerar filtros).
 * Base (100%): linhas carregadas, ou seja, com status ok. Linhas sem sinal entram no total,
 * mas não em bullCount nem em bearCount; linhas loading, unavailable ou error ficam de fora.
 */
export function marketSignalShare(rows: readonly MonitorRow[]): MarketSignalShare {
  let bullCount = 0;
  let bearCount = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    total++;
    const signal = marketSignal(row);
    if (signal === 'bull') bullCount++;
    else if (signal === 'bear') bearCount++;
  }
  if (total === 0) return { bullCount: 0, bearCount: 0, total: 0, bullPct: undefined, bearPct: undefined };
  return { bullCount, bearCount, total, bullPct: (bullCount / total) * 100, bearPct: (bearCount / total) * 100 };
}

/** Texto do percentual ao lado do ícone: inteiro arredondado com "%", ou "—" sem base (como o ícone do tempo). */
export function formatSignalSharePct(pct: number | undefined): string {
  return pct === undefined ? '—' : Math.round(pct) + '%';
}

/** Dica do Touro, ex.: "Sinais de compra (Touro): 12/136 (9%)". */
export function bullShareTooltip(s: MarketSignalShare): string {
  if (s.total === 0 || s.bullPct === undefined) return 'Calculando…';
  return 'Sinais de compra (Touro): ' + s.bullCount + '/' + s.total + ' (' + Math.round(s.bullPct) + '%)';
}

/** Dica do Urso, ex.: "Sinais de venda (Urso): 20/136 (15%)". */
export function bearShareTooltip(s: MarketSignalShare): string {
  if (s.total === 0 || s.bearPct === undefined) return 'Calculando…';
  return 'Sinais de venda (Urso): ' + s.bearCount + '/' + s.total + ' (' + Math.round(s.bearPct) + '%)';
}
