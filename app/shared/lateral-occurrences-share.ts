// Spec 0069: percentual do botão "Lateralização" na linha de status, no padrão dos botões de Sobrecomprado e Sobrevendido (spec 0068).
import type { MonitorRow } from './monitor-types';
import { matchesLateralTwice } from './lateral-occurrences.js';

export interface LateralOccurrencesShare {
  /** Linhas carregadas (status ok) com pelo menos 1 ocorrência de Lateralização no Detalhe. */
  lateralCount: number;
  /** Total de criptos carregadas (linhas com status ok): equivale a 100%. */
  total: number;
  /** lateralCount / total * 100; undefined quando total = 0. */
  lateralPct: number | undefined;
}

/**
 * Conta as paridades que atendem ao botão de Lateralização em todas as linhas do snapshot (sem considerar filtros).
 * Base (100%): linhas com status ok, como os demais percentuais da linha de status.
 */
export function lateralOccurrencesShare(rows: readonly MonitorRow[]): LateralOccurrencesShare {
  let lateralCount = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    total++;
    if (matchesLateralTwice(row)) lateralCount++;
  }
  if (total === 0) return { lateralCount: 0, total: 0, lateralPct: undefined };
  return { lateralCount, total, lateralPct: (lateralCount / total) * 100 };
}

/** Dica da Lateralização, ex.: "Lateralização: pelo menos 1 ocorrência de caminho alternando 5 vezes entre 2 zonas vizinhas: 12/136 (9%) · clique para filtrar a tabela". */
export function lateralOccurrencesShareTooltip(s: LateralOccurrencesShare): string {
  if (s.total === 0 || s.lateralPct === undefined) return 'Calculando…';
  return (
    'Lateralização: pelo menos 1 ocorrência de caminho alternando 5 vezes entre 2 zonas vizinhas: ' +
    s.lateralCount + '/' + s.total + ' (' + Math.round(s.lateralPct) + '%) · clique para filtrar a tabela'
  );
}
