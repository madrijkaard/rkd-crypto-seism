// Percentual do botão "Zona de Acumulação" na linha de status (spec 0049), no padrão da Lateralização (spec 0043).
// Spec 0058: o botão abre a Acumulação em 3 Zonas mais Ativas; a contagem usa a mesma elegibilidade do reservatório.
import type { MonitorRow } from './monitor-types';
import { isAccumulationReservoirRow } from './accumulation-reservoir.js';

export interface AccumulationShare {
  /** Linhas carregadas (status ok) que entram na Acumulação em 3 Zonas mais Ativas (spec 0058). */
  accumulationCount: number;
  /** Total de criptos carregadas (linhas com status ok): equivale a 100%. */
  total: number;
  /** accumulationCount / total * 100; undefined quando total = 0. */
  accumulationPct: number | undefined;
}

/**
 * Conta as criptos em Zona de Acumulação em todas as linhas do snapshot (sem considerar filtros).
 * Numerador: linhas que entram na Acumulação em 3 Zonas mais Ativas (isAccumulationReservoirRow: 3 mais ativas
 * vizinhas imediatas, zona atual válida e ainda sem sinal, spec 0059), as mesmas que aparecem como círculos no modal.
 * Base (100%): linhas carregadas, ou seja, com status ok, como os percentuais de Touro, Urso, Suporte,
 * Resistência e Lateralização.
 */
export function accumulationShare(rows: readonly MonitorRow[]): AccumulationShare {
  let accumulationCount = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    total++;
    if (isAccumulationReservoirRow(row)) accumulationCount++;
  }
  if (total === 0) return { accumulationCount: 0, total: 0, accumulationPct: undefined };
  return { accumulationCount, total, accumulationPct: (accumulationCount / total) * 100 };
}

/** Dica do botão, ex.: "Zona de Acumulação: 3 zonas mais ativas vizinhas imediatas, em qualquer ordem, ainda sem sinal: 16/136 (12%) · clique para abrir a Acumulação em 3 Zonas mais Ativas". */
export function accumulationShareTooltip(s: AccumulationShare): string {
  if (s.total === 0 || s.accumulationPct === undefined) return 'Calculando…';
  return (
    'Zona de Acumulação: 3 zonas mais ativas vizinhas imediatas, em qualquer ordem, ainda sem sinal: ' +
    s.accumulationCount +
    '/' +
    s.total +
    ' (' +
    Math.round(s.accumulationPct) +
    '%) · clique para abrir a Acumulação em 3 Zonas mais Ativas'
  );
}
