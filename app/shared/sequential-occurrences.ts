// Spec 0047: filtro "2x" dos botões de Sobrecompra e Sobrevenda.
// Módulo separado para não criar importação circular: zone-highlights.ts importa de repeated-zones.ts.
import type { MonitorRow } from './monitor-types.js';
import { collapseConsecutive } from './repeated-zones.js';
import { findSequentialZoneRuns, limitSequentialRuns } from './zone-highlights.js';

/** Quantidade mínima de ocorrências exigida pelos botões "2x". */
export const SEQUENTIAL_OCCURRENCES_MIN = 2;

/**
 * Conta as ocorrências de sobrecompra (up) e sobrevenda (down) como o balão do "Detalhe" as mostra:
 * cada trecho de limitSequentialRuns(findSequentialZoneRuns(...)) gera exatamente um grupo de selos com contorno.
 * Trecho que sobe (seq[k] > seq[s]) é sobrecompra; trecho que desce é sobrevenda.
 * Um trecho longo na mesma direção (ex.: Z1..Z8) conta 1 ocorrência; um novo trecho na mesma direção só surge
 * depois de uma inversão. Trechos que não cobrem 5 zonas não têm contorno e não contam.
 */
export function countSequentialOccurrences(
  path: readonly number[] | undefined | null,
): { up: number; down: number } {
  const seq = collapseConsecutive(path);
  const runs = limitSequentialRuns(findSequentialZoneRuns(path), seq);
  let up = 0;
  let down = 0;
  for (const [s, k] of runs) {
    if (seq[k] > seq[s]) up++;
    else down++;
  }
  return { up, down };
}

/** Sobrecompra "2x": linha ok com pelo menos 2 ocorrências de sobrecompra no Detalhe. */
export function matchesOverboughtTwice(row: MonitorRow): boolean {
  return row.status === 'ok' && countSequentialOccurrences(row.path).up >= SEQUENTIAL_OCCURRENCES_MIN;
}

/** Sobrevenda "2x": linha ok com pelo menos 2 ocorrências de sobrevenda no Detalhe. */
export function matchesOversoldTwice(row: MonitorRow): boolean {
  return row.status === 'ok' && countSequentialOccurrences(row.path).down >= SEQUENTIAL_OCCURRENCES_MIN;
}

/**
 * Filtro dos botões "2x", combináveis com lógica OU entre eles (como na spec 0044).
 * Nenhum ligado: cópia de todas as linhas. Preserva a ordem e não altera as linhas recebidas.
 */
export function filterSequentialOccurrences(
  rows: readonly MonitorRow[],
  overbought: boolean,
  oversold: boolean,
): MonitorRow[] {
  if (!overbought && !oversold) return [...rows];
  return rows.filter((row) => (overbought && matchesOverboughtTwice(row)) || (oversold && matchesOversoldTwice(row)));
}
