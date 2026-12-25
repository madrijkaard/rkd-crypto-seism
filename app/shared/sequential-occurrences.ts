// Spec 0047: filtro "2x" dos botões de Sobrecompra e Sobrevenda.
// Spec 0065: os botões de Sobrecomprado e Sobrevendido deixam de mostrar "2x" e passam a exigir pelo menos 1 ocorrência.
// Módulo separado para não criar importação circular: zone-highlights.ts importa de repeated-zones.ts.
import type { MonitorRow } from './monitor-types.js';
import { collapseConsecutive } from './repeated-zones.js';
import { findSequentialZoneRuns, limitSequentialRuns } from './zone-highlights.js';

/** Quantidade mínima de ocorrências exigida pelos botões de Sobrecomprado e Sobrevendido (spec 0065: pelo menos 1). */
export const SEQUENTIAL_OCCURRENCES_MIN = 1;

/**
 * Conta as ocorrências de sobrecompra (up) e sobrevenda (down) como o balão do "Detalhe" as mostra:
 * cada trecho de limitSequentialRuns(findSequentialZoneRuns(...)) gera exatamente um grupo de selos com contorno.
 * Pela spec 0065, o contorno do Detalhe segue além do ponto que cobre 5 zonas até o fim do trecho, mas cada trecho
 * continua sendo um único grupo, então a contagem não muda.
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

/** Sobrecomprado: linha ok com pelo menos 1 ocorrência de sobrecompra no Detalhe (spec 0065) e, pela spec 0081, nenhuma de sobrevenda. */
export function matchesOverboughtTwice(row: MonitorRow): boolean {
  if (row.status !== 'ok') return false;
  const c = countSequentialOccurrences(row.path);
  return c.up >= SEQUENTIAL_OCCURRENCES_MIN && c.down === 0;
}

/** Sobrevendido: linha ok com pelo menos 1 ocorrência de sobrevenda no Detalhe (spec 0065) e, pela spec 0081, nenhuma de sobrecompra. */
export function matchesOversoldTwice(row: MonitorRow): boolean {
  if (row.status !== 'ok') return false;
  const c = countSequentialOccurrences(row.path);
  return c.down >= SEQUENTIAL_OCCURRENCES_MIN && c.up === 0;
}

/**
 * Filtro dos botões de Sobrecomprado e Sobrevendido, combináveis com lógica OU entre eles (como na spec 0044).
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
