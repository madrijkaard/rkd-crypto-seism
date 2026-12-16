import { collapseConsecutive, REPEATED_ZONE_PAIRS, SEQUENTIAL_ZONES } from './repeated-zones.js';

/**
 * Posições (índices no próprio path) das zonas exibidas no balão da coluna "Detalhe" que fazem parte de
 * algum padrão dos filtros "Zonas Repetidas 4x" e "5 Zonas Sequenciais".
 */
export interface ZoneHighlights {
  /** Posições que pertencem a algum trecho de "Zonas Repetidas 4x", em ordem crescente. */
  repeated: number[];
  /** Posições que pertencem a algum trecho de "5 Zonas Sequenciais", em ordem crescente. */
  sequential: number[];
}

/** Junta repetições consecutivas como collapseConsecutive, guardando para cada entrada juntada as posições originais. */
function collapseWithIndexes(path: readonly number[] | undefined | null): { seq: number[]; positions: number[][] } {
  const src = path ?? [];
  const seq = collapseConsecutive(src);
  const positions: number[][] = [];
  src.forEach((z, i) => {
    const last = positions.length - 1;
    if (last >= 0 && seq[last] === z) positions[last].push(i);
    else positions.push([i]);
  });
  return { seq, positions };
}

/** Todas as janelas contíguas de repetitions × 2 entradas alternando A, B, A, B… com |A − B| = 1 (índices da sequência juntada). */
export function findRepeatedZoneRuns(
  path: readonly number[] | undefined | null,
  repetitions = REPEATED_ZONE_PAIRS,
): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  if (repetitions < 1) return runs;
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
    if (ok) runs.push([i, i + len - 1]);
  }
  return runs;
}

/** Todos os trechos monotônicos máximos que cobrem pelo menos zones zonas, contando as implícitas (índices da sequência juntada). */
export function findSequentialZoneRuns(
  path: readonly number[] | undefined | null,
  zones = SEQUENTIAL_ZONES,
): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  if (zones < 2) return runs;
  const seq = collapseConsecutive(path);
  const need = zones - 1;
  let start = 0;
  while (start < seq.length - 1) {
    const dir = Math.sign(seq[start + 1] - seq[start]);
    let end = start + 1;
    while (end < seq.length - 1 && Math.sign(seq[end + 1] - seq[end]) === dir) end++;
    if (Math.abs(seq[end] - seq[start]) >= need) runs.push([start, end]);
    start = end; // o próximo trecho começa na inversão
  }
  return runs;
}

/**
 * Índices das zonas exibidas (posições no próprio path) que pertencem a algum trecho de cada padrão.
 * Usa as mesmas regras dos filtros: há posição realçada em repeated se e somente se hasRepeatedZones(path),
 * e em sequential se e somente se hasSequentialZones(path). Todos os trechos são realçados.
 */
export function zoneHighlights(path: readonly number[] | undefined | null): ZoneHighlights {
  const { positions } = collapseWithIndexes(path);
  const collect = (runs: Array<[number, number]>): number[] => {
    const set = new Set<number>();
    for (const [s, e] of runs) for (let j = s; j <= e; j++) for (const p of positions[j] ?? []) set.add(p);
    return [...set].sort((a, b) => a - b);
  };
  return {
    repeated: collect(findRepeatedZoneRuns(path)),
    sequential: collect(findSequentialZoneRuns(path)),
  };
}
