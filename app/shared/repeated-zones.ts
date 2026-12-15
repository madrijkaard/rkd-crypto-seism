import type { MonitorRow } from './monitor-types';

/** Quantas vezes o par de zonas vizinhas precisa se repetir no filtro "Zonas Repetidas 4x". */
export const REPEATED_ZONE_PAIRS = 4;

/** Cópia do histórico sem entradas consecutivas iguais (Z2, Z2, Z3 vira Z2, Z3). */
export function collapseConsecutive(path: readonly number[] | undefined | null): number[] {
  const out: number[] = [];
  for (const z of path ?? []) {
    if (out.length === 0 || out[out.length - 1] !== z) out.push(z);
  }
  return out;
}

/**
 * true quando o histórico contém, em qualquer ponto, 2 zonas vizinhas (|A − B| = 1)
 * alternando A, B, A, B… por `repetitions` vezes (padrão 4 = 8 entradas seguidas).
 */
export function hasRepeatedZones(path: readonly number[] | undefined | null, repetitions = REPEATED_ZONE_PAIRS): boolean {
  if (repetitions < 1) return false;
  const seq = collapseConsecutive(path);
  const len = repetitions * 2;
  for (let i = 0; i + len <= seq.length; i++) {
    const a = seq[i];
    const b = seq[i + 1];
    if (Math.abs(a - b) !== 1) continue;
    let ok = true;
    for (let k = 2; k < len; k++) {
      if (seq[i + k] !== (k % 2 === 0 ? a : b)) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/** true somente para linhas ok cujo histórico de zonas (o mesmo do balão de detalhe) tem o fenômeno. */
export function matchesRepeatedZones(row: MonitorRow): boolean {
  return row.status === 'ok' && hasRepeatedZones(row.path);
}

/** Com enabled = false devolve cópia de todas as linhas; com true, só as que têm zonas repetidas 4x. Preserva a ordem. */
export function filterRepeatedZones(rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] {
  return enabled ? rows.filter(matchesRepeatedZones) : [...rows];
}
