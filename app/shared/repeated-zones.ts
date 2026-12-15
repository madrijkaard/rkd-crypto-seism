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

/** Quantidade de zonas seguidas exigida no filtro "4 Zonas Sequênciais". */
export const SEQUENTIAL_ZONES = 4;

/**
 * true quando o histórico contém, em qualquer ponto, uma janela contígua de `length` zonas
 * estritamente subindo de 1 em 1 (ex.: Z3, Z4, Z5, Z6) ou estritamente descendo de 1 em 1 (ex.: Z4, Z3, Z2, Z1).
 */
export function hasSequentialZones(path: readonly number[] | undefined | null, length = SEQUENTIAL_ZONES): boolean {
  if (length < 2) return false;
  const seq = collapseConsecutive(path);
  for (let i = 0; i + length <= seq.length; i++) {
    const dir = seq[i + 1] - seq[i];
    if (dir !== 1 && dir !== -1) continue;
    let ok = true;
    for (let k = 2; k < length; k++) {
      if (seq[i + k] - seq[i + k - 1] !== dir) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/** true somente para linhas ok cujo histórico de zonas (o mesmo do balão de detalhe) tem 4 zonas sequenciais. */
export function matchesSequentialZones(row: MonitorRow): boolean {
  return row.status === 'ok' && hasSequentialZones(row.path);
}

/** Com enabled = false devolve cópia de todas as linhas; com true, só as que têm 4 zonas sequenciais. Preserva a ordem. */
export function filterSequentialZones(rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] {
  return enabled ? rows.filter(matchesSequentialZones) : [...rows];
}
