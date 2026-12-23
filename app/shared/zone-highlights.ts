import type { MonitorRow } from './monitor-types.js';
import { collapseConsecutive, REPEATED_ZONE_PAIRS, SEQUENTIAL_ZONES } from './repeated-zones.js';

/**
 * Posições (índices no próprio path) das zonas exibidas no balão da coluna "Detalhe" que fazem parte de
 * algum padrão dos filtros "Zonas Repetidas 5x" e "5 Zonas Sequenciais".
 */
export interface ZoneHighlights {
  /** Posições que pertencem a algum trecho de "Zonas Repetidas 5x", em ordem crescente. */
  repeated: number[];
  /** Posições que pertencem a algum trecho de "5 Zonas Sequenciais", em ordem crescente. */
  sequential: number[];
  /** Spec 0045: posições realçadas de sequências de sobrecompra (subindo: zona cresce, preço sobe), em ordem crescente. */
  sequentialUp: number[];
  /** Spec 0045: posições realçadas de sequências de sobrevenda (descendo: zona diminui, preço desce), em ordem crescente. */
  sequentialDown: number[];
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
 * e em sequential se e somente se hasSequentialZones(path). Todos os trechos são realçados; em repeated, pela spec 0062,
 * cada trecho contínuo realça desde o início das 5 repetições mínimas até o último selo em que a mesma dupla
 * de zonas segue se repetindo, sem corte em 5 repetições (substitui o limite da spec 0033). Pela spec 0037, em
 * sequential cada trecho realça do início até o primeiro ponto que cobre 5 zonas contando as zonas implícitas nos
 * saltos (|zona − zona inicial| ≥ 4); trechos que não chegam a cobrir 5 zonas não são realçados, e as entradas depois
 * desse ponto ficam sem aura.
 */
export function zoneHighlights(path: readonly number[] | undefined | null): ZoneHighlights {
  const { positions } = collapseWithIndexes(path);
  const collect = (runs: Array<[number, number]>): number[] => {
    const set = new Set<number>();
    for (const [s, e] of runs) for (let j = s; j <= e; j++) for (const p of positions[j] ?? []) set.add(p);
    return [...set].sort((a, b) => a - b);
  };
  // Spec 0045: separa os trechos sequenciais realçados pela direção, sem mudar quais posições são realçadas.
  const seq = collapseConsecutive(path);
  const seqRuns = limitSequentialRuns(findSequentialZoneRuns(path), seq);
  const upRuns = seqRuns.filter(([s, k]) => seq[k] > seq[s]);
  const downRuns = seqRuns.filter(([s, k]) => seq[k] < seq[s]);
  return {
    repeated: collect(limitRepeatedRuns(findRepeatedZoneRuns(path), REPEATED_ZONE_PAIRS)),
    sequential: collect(seqRuns),
    sequentialUp: collect(upRuns),
    sequentialDown: collect(downRuns),
  };
}

/**
 * Spec 0062 (substitui o corte em 5 repetições da spec 0033): agrupa as janelas de findRepeatedZoneRuns em trechos
 * contínuos (janelas sobrepostas pertencem ao mesmo trecho; janelas que só se encostam são trechos diferentes, com
 * outro par de zonas) e devolve cada trecho mesclado completo [s, e], do início das 5 repetições mínimas até o
 * último índice coberto pelas janelas, isto é, enquanto a mesma dupla de zonas seguir se repetindo. Cada trecho
 * contínuo continua gerando exatamente um intervalo, então a contagem de ocorrências do filtro "Lateralização 2x"
 * não muda. Não altera findRepeatedZoneRuns, usado pelo filtro. A tarja amarela da linha (activeRepeatedZones)
 * também usa estes trechos completos, ficando acesa a partir de 5x e enquanto a dupla seguir se repetindo na zona
 * atual (spec 0062, substitui a spec 0034). O parâmetro repetitions é mantido por compatibilidade.
 */
export function limitRepeatedRuns(
  windows: ReadonlyArray<readonly [number, number]>,
  repetitions = REPEATED_ZONE_PAIRS,
): Array<[number, number]> {

  const merged: Array<[number, number]> = [];
  for (const [s, e] of windows) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

/**
 * Spec 0037 (substitui o limite por selos da spec 0036): de cada trecho monotônico máximo devolvido por
 * findSequentialZoneRuns, percorre a sequência juntada `seq` a partir do início até o primeiro índice k em que a
 * distância numérica em relação à zona inicial cobre pelo menos `zones` zonas contando as implícitas nos saltos,
 * isto é, |seq[k] − seq[início]| ≥ zones − 1. Trechos que nunca chegam a esse ponto são descartados; os demais são
 * cortados em [início, k], deixando de fora as entradas k + 1 em diante do mesmo trecho. Ex.: Z1, Z5 cobre 5 zonas e
 * é mantido; Z7, Z6, Z4, Z3, Z2 fica só com Z7, Z6, Z4, Z3 (o Z5 implícito completa 5 zonas); Z1..Z6 fica com Z1..Z5.
 * Cada trecho separado por inversão é tratado de forma independente. Não altera findSequentialZoneRuns.
 */
export function limitSequentialRuns(
  runs: ReadonlyArray<readonly [number, number]>,
  seq: readonly number[],
  zones = SEQUENTIAL_ZONES,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (zones < 2) return out;
  const need = zones - 1;
  for (const [s, e] of runs) {
    for (let k = s + 1; k <= e; k++) {
      if (Math.abs(seq[k] - seq[s]) >= need) {
        out.push([s, k]);
        break;
      }
    }
  }
  return out;
}

/** Direção da sequência de 5 zonas que a zona atual ainda integra: subindo, descendo ou nenhuma. */
export type SequentialDirection = 'up' | 'down' | null;

/**
 * Specs 0029 e 0037: direção da sequência de "Sobrecompra/Sobrevenda" cujo ponto em que cobre 5 zonas (contando as
 * implícitas nos saltos) é a zona atual, ou null.
 * Usa limitSequentialRuns(findSequentialZoneRuns(...), seq): cada trecho cortado no primeiro ponto k que cobre
 * `zones` zonas. Devolve a direção somente quando um trecho cortado termina exatamente na última entrada juntada,
 * isto é, quando o último selo do balão de "Detalhe" é o ponto k e tem a aura branca. Continuar em vários candles na
 * mesma zona k mantém a direção (repetições juntadas, ex.: Z7, Z6, Z4, Z3, Z3 ou Z1, Z5, Z5). Ao avançar para k + 1 na
 * mesma direção (ex.: Z2 em Z7, Z6, Z4, Z3, Z2 ou Z6 em Z1, Z5, Z6), ou quando a zona atual inverte e sai da
 * sequência, o trecho cortado termina antes do fim e a resposta é null.
 */
export function activeSequentialDirection(
  row: MonitorRow,
  zones = SEQUENTIAL_ZONES,
): SequentialDirection {
  if (row.status !== 'ok') return null;
  const seq = collapseConsecutive(row.path);
  if (seq.length < 2) return null;
  const runs = limitSequentialRuns(findSequentialZoneRuns(row.path, zones), seq, zones);
  const last = runs.find(([, e]) => e === seq.length - 1);
  if (!last) return null;
  const [start, end] = last;
  return seq[end] > seq[start] ? 'up' : 'down';
}

/**
 * Specs 0030 e 0062: true quando a zona atual está dentro de um trecho contínuo de "Zonas Repetidas 5x", ou seja,
 * algum trecho de limitRepeatedRuns(findRepeatedZoneRuns(...)) (janelas de repetitions × 2 entradas alternando duas
 * zonas vizinhas A/B com |A − B| = 1, após juntar repetições consecutivas, agrupadas em trechos contínuos completos)
 * termina na última posição do caminho juntado.
 * Antes de 5 repetições não há trecho. A partir da 10ª entrada alternada (5x) a resposta é true e continua true
 * enquanto a dupla seguir se repetindo (11ª entrada alternada em diante) ou enquanto o preço permanecer em vários
 * candles na última zona da dupla. Se a zona atual saiu da alternância (ex.: foi para uma terceira zona), o trecho
 * termina antes do fim e a resposta é false, mesmo que "Zonas Repetidas 5x" tenha acontecido antes no caminho.
 * Assim a tarja amarela fica acesa exatamente enquanto o último selo do balão de "Detalhe" tiver o contorno branco
 * de "Zonas Repetidas 5x".
 */
export function activeRepeatedZones(row: MonitorRow, repetitions = REPEATED_ZONE_PAIRS): boolean {
  if (row.status !== 'ok' || repetitions < 1) return false;
  const seq = collapseConsecutive(row.path);
  if (seq.length < repetitions * 2) return false;
  return limitRepeatedRuns(findRepeatedZoneRuns(seq, repetitions), repetitions).some(([, end]) => end === seq.length - 1);
}

/** Classe de destaque do fundo da linha da tabela; '' significa fundo padrão. */
export type RowHighlightClass = 'row-rep-5x' | 'row-seq-up' | 'row-seq-down' | '';

/**
 * Specs 0029 e 0030: classe de destaque da linha. Ordem fixa: "Zonas Repetidas 5x" ativa (amarelo) primeiro,
 * depois a direção da sequência de 5 zonas ativa (verde/vermelho), senão nenhuma. Na zona final os dois padrões
 * não acontecem juntos, mas a ordem garante um resultado determinístico.
 */
export function rowHighlightClass(row: MonitorRow): RowHighlightClass {
  if (activeRepeatedZones(row)) return 'row-rep-5x';
  const dir = activeSequentialDirection(row);
  if (dir === 'up') return 'row-seq-up';
  if (dir === 'down') return 'row-seq-down';
  return '';
}
