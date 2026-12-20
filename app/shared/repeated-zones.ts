import type { MonitorRow } from './monitor-types';

/** Quantas vezes o par de zonas vizinhas precisa se repetir no filtro "Zonas Repetidas 5x". */
export const REPEATED_ZONE_PAIRS = 5;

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
 * alternando A, B, A, B… por `repetitions` vezes (padrão 5 = 10 entradas seguidas).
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

/** Com enabled = false devolve cópia de todas as linhas; com true, só as que têm zonas repetidas 5x. Preserva a ordem. */
export function filterRepeatedZones(rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] {
  return enabled ? rows.filter(matchesRepeatedZones) : [...rows];
}

/** Quantidade de zonas (contando as implícitas) exigida no filtro "5 Zonas Sequenciais". */
export const SEQUENTIAL_ZONES = 5;

/**
 * true quando o histórico contém, em qualquer ponto, um trecho contíguo de entradas indo sempre na mesma
 * direção (estritamente subindo ou estritamente descendo, com saltos de qualquer tamanho) que cobre pelo menos
 * `zones` zonas contando as implícitas, ou seja, |última − primeira| ≥ zones − 1.
 * Ex.: Z1, Z2, Z3, Z4; Z1, Z3, Z4; Z8, Z5; Z5, Z7, Z8. Uma inversão de direção quebra o trecho.
 */
export function hasSequentialZones(path: readonly number[] | undefined | null, zones = SEQUENTIAL_ZONES): boolean {
  if (zones < 2) return false;
  const seq = collapseConsecutive(path);
  const need = zones - 1;
  let start = 0;
  while (start < seq.length - 1) {
    const dir = Math.sign(seq[start + 1] - seq[start]);
    let end = start + 1;
    while (end < seq.length - 1 && Math.sign(seq[end + 1] - seq[end]) === dir) end++;
    if (Math.abs(seq[end] - seq[start]) >= need) return true;
    start = end; // o próximo trecho começa na inversão
  }
  return false;
}

/** true somente para linhas ok cujo histórico de zonas (o mesmo do balão de detalhe) tem 5 zonas sequenciais. */
export function matchesSequentialZones(row: MonitorRow): boolean {
  return row.status === 'ok' && hasSequentialZones(row.path);
}

/** Com enabled = false devolve cópia de todas as linhas; com true, só as que têm 5 zonas sequenciais. Preserva a ordem. */
export function filterSequentialZones(rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] {
  return enabled ? rows.filter(matchesSequentialZones) : [...rows];
}

/** Spec 0044: direção do trecho sequencial: 'up' = Sobrecomprado (zona cresce, preço sobe); 'down' = Sobrevendido (zona diminui, preço desce). */
export type SequentialDirectionFilter = 'up' | 'down';

/**
 * Spec 0044: mesma regra de hasSequentialZones, aceitando só trechos da direção pedida.
 * Z1 é a zona de baixo (menor preço) e Z8 a de cima (maior preço): trecho com seq[fim] > seq[início] é subida ('up'),
 * e com seq[fim] < seq[início] é descida ('down').
 */
export function hasSequentialZonesInDirection(
  path: readonly number[] | undefined | null,
  direction: SequentialDirectionFilter,
  zones = SEQUENTIAL_ZONES,
): boolean {
  if (zones < 2) return false;
  const seq = collapseConsecutive(path);
  const need = zones - 1;
  let start = 0;
  while (start < seq.length - 1) {
    const dir = Math.sign(seq[start + 1] - seq[start]);
    let end = start + 1;
    while (end < seq.length - 1 && Math.sign(seq[end + 1] - seq[end]) === dir) end++;
    if (Math.abs(seq[end] - seq[start]) >= need) {
      const up = seq[end] > seq[start];
      if ((direction === 'up' && up) || (direction === 'down' && !up)) return true;
    }
    start = end; // o próximo trecho começa na inversão
  }
  return false;
}

/** Sobrecomprado: linha ok cujo caminho tem trecho válido de 5 zonas subindo. */
export function matchesOverbought(row: MonitorRow): boolean {
  return row.status === 'ok' && hasSequentialZonesInDirection(row.path, 'up');
}

/** Sobrevendido: linha ok cujo caminho tem trecho válido de 5 zonas descendo. */
export function matchesOversold(row: MonitorRow): boolean {
  return row.status === 'ok' && hasSequentialZonesInDirection(row.path, 'down');
}

/**
 * Spec 0044: filtro dos botões de Sobrecomprado e Sobrevendido, combináveis com lógica OU entre eles.
 * Nenhum ligado: cópia de todas as linhas. Os dois ligados: equivale a filterSequentialZones(rows, true). Preserva a ordem.
 */
export function filterSequentialDirection(
  rows: readonly MonitorRow[],
  overbought: boolean,
  oversold: boolean,
): MonitorRow[] {
  if (!overbought && !oversold) return [...rows];
  return rows.filter((row) => (overbought && matchesOverbought(row)) || (oversold && matchesOversold(row)));
}
