// Spec 0050: filtro "2x" do botão de Lateralização.
// Módulo separado: importa de repeated-zones.ts e zone-highlights.ts, e nenhum dos dois importa deste.
import type { MonitorRow } from './monitor-types.js';
import { REPEATED_ZONE_PAIRS } from './repeated-zones.js';
import { findCompleteRepeatedRuns } from './zone-highlights.js';

/** Quantidade mínima de ocorrências exigida pelo botão "2x" de Lateralização. */
export const LATERAL_OCCURRENCES_MIN = 2;

/**
 * Conta as ocorrências de Lateralização como o balão do "Detalhe" as mostra: cada trecho de pares completos de
 * findCompleteRepeatedRuns(path) (spec 0063) gera exatamente um grupo de selos com contorno. Duas duplas diferentes
 * encostadas numa zona compartilhada são dois trechos de pares completos e contam 2 ocorrências.
 * Um bloco longo ininterrupto do mesmo par conta 1 ocorrência; blocos separados contam separadamente;
 * blocos encostados são juntados num único trecho, como no contorno do Detalhe.
 */
export function countRepeatedOccurrences(path: readonly number[] | undefined | null): number {
  return findCompleteRepeatedRuns(path, REPEATED_ZONE_PAIRS).length;
}

/** Lateralização "2x": linha ok com pelo menos 2 ocorrências de Lateralização no Detalhe. */
export function matchesLateralTwice(row: MonitorRow): boolean {
  return row.status === 'ok' && countRepeatedOccurrences(row.path) >= LATERAL_OCCURRENCES_MIN;
}

/** Com enabled = false devolve cópia de todas as linhas; com true, só as que têm 2+ ocorrências. Preserva a ordem. */
export function filterLateralTwice(rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] {
  return enabled ? rows.filter(matchesLateralTwice) : [...rows];
}
