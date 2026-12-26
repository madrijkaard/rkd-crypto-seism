// Spec 0050: contagem de ocorrências de Lateralização como o balão do "Detalhe" as mostra.
// Spec 0092: o botão de Lateralização e o seu filtro foram removidos; fica só a contagem, usada pelos testes da regra.
// Módulo separado: importa de repeated-zones.ts e zone-highlights.ts, e nenhum dos dois importa deste.
import { REPEATED_ZONE_PAIRS } from './repeated-zones.js';
import { findCompleteRepeatedRuns } from './zone-highlights.js';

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
