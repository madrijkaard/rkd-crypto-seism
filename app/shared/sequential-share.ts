// Spec 0068: percentuais dos botões "Sobrecomprado" e "Sobrevendido" na linha de status, no padrão dos outros indicadores.
import type { MonitorRow } from './monitor-types';
import { matchesOverboughtTwice, matchesOversoldTwice } from './sequential-occurrences.js';

export interface SequentialOccurrencesShare {
  /** Linhas carregadas (status ok) com pelo menos 1 ocorrência de sobrecompra e nenhuma de sobrevenda no Detalhe (spec 0081). */
  overboughtCount: number;
  /** Linhas carregadas (status ok) com pelo menos 1 ocorrência de sobrevenda e nenhuma de sobrecompra no Detalhe (spec 0081). */
  oversoldCount: number;
  /** Total de criptos carregadas (linhas com status ok): equivale a 100%. */
  total: number;
  /** overboughtCount / total * 100; undefined quando total = 0. */
  overboughtPct: number | undefined;
  /** oversoldCount / total * 100; undefined quando total = 0. */
  oversoldPct: number | undefined;
}

/**
 * Conta as paridades que atendem aos botões de Sobrecomprado e Sobrevendido em todas as linhas do snapshot
 * (sem considerar filtros). Base (100%): linhas com status ok, como os demais percentuais da linha de status.
 * Uma paridade com sobrecompra e sobrevenda entra nas duas contagens.
 */
export function sequentialOccurrencesShare(rows: readonly MonitorRow[]): SequentialOccurrencesShare {
  let overboughtCount = 0;
  let oversoldCount = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    total++;
    if (matchesOverboughtTwice(row)) overboughtCount++;
    if (matchesOversoldTwice(row)) oversoldCount++;
  }
  if (total === 0) return { overboughtCount: 0, oversoldCount: 0, total: 0, overboughtPct: undefined, oversoldPct: undefined };
  return {
    overboughtCount,
    oversoldCount,
    total,
    overboughtPct: (overboughtCount / total) * 100,
    oversoldPct: (oversoldCount / total) * 100,
  };
}

/** Dica do Sobrecomprado, ex.: "Sobrecomprado: pelo menos 1 ocorrência de sobrecompra e nenhuma de sobrevenda no Detalhe: 12/136 (9%) · clique para filtrar a tabela". */
export function overboughtShareTooltip(s: SequentialOccurrencesShare): string {
  if (s.total === 0 || s.overboughtPct === undefined) return 'Calculando…';
  return (
    'Sobrecomprado: pelo menos 1 ocorrência de sobrecompra e nenhuma de sobrevenda no Detalhe: ' +
    s.overboughtCount + '/' + s.total + ' (' + Math.round(s.overboughtPct) + '%) · clique para filtrar a tabela'
  );
}

/** Dica do Sobrevendido, ex.: "Sobrevendido: pelo menos 1 ocorrência de sobrevenda e nenhuma de sobrecompra no Detalhe: 20/136 (15%) · clique para filtrar a tabela". */
export function oversoldShareTooltip(s: SequentialOccurrencesShare): string {
  if (s.total === 0 || s.oversoldPct === undefined) return 'Calculando…';
  return (
    'Sobrevendido: pelo menos 1 ocorrência de sobrevenda e nenhuma de sobrecompra no Detalhe: ' +
    s.oversoldCount + '/' + s.total + ' (' + Math.round(s.oversoldPct) + '%) · clique para filtrar a tabela'
  );
}
