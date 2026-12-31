// Percentuais de sinais de compra (Touro) e de venda (Urso) na barra de cima (spec 0028).
import type { MonitorRow } from './monitor-types';
import { marketSignal, type MarketSignal } from './market-signal.js';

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

/**
 * Spec 0116: filtro da tabela principal pelos botões do Touro (compra) e do Urso (venda).
 * Usa o mesmo marketSignal(row) da coluna "Sinal" e dos percentuais. Com os dois ligados, vale OU entre eles.
 * Sempre devolve uma lista nova, na ordem recebida.
 */
export function filterMarketSignals(
  rows: readonly MonitorRow[],
  bullOnly: boolean,
  bearOnly: boolean,
): MonitorRow[] {
  if (!bullOnly && !bearOnly) return [...rows];
  return rows.filter((r) => {
    const signal = marketSignal(r);
    return (bullOnly && signal === 'bull') || (bearOnly && signal === 'bear');
  });
}

/** Spec 0116: dica atual do percentual seguida da ação do próximo clique no botão. */
export function signalFilterTooltip(
  share: MarketSignalShare | undefined,
  signal: MarketSignal,
  active: boolean,
): string {
  const current = !share ? 'Calculando…' : signal === 'bull' ? bullShareTooltip(share) : bearShareTooltip(share);
  const kind = signal === 'bull' ? 'compra' : 'venda';
  const action = active ? 'Remover filtro de criptos com sinal de ' : 'Filtrar criptos com sinal de ';
  return current + ' · ' + action + kind;
}

/** Spec 0116: sincroniza aria-pressed e a classe active, preservando as demais classes do botão. */
export function syncSignalFilterButton(
  el: {
    setAttribute(name: string, value: string): void;
    classList: { toggle(token: string, force?: boolean): unknown };
  },
  active: boolean,
): void {
  el.setAttribute('aria-pressed', active ? 'true' : 'false');
  el.classList.toggle('active', active);
}
