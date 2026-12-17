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
 * e em sequential se e somente se hasSequentialZones(path). Todos os trechos são realçados; em repeated, pela spec 0033,
 * cada trecho contínuo realça no máximo as primeiras repetitions × 2 entradas (5 repetições). Pela spec 0036, em
 * sequential cada trecho realça exatamente 5 entradas juntadas: trechos com menos de 5 entradas (mesmo cobrindo 5 zonas
 * implícitas por saltos) não são realçados, e trechos com mais de 5 realçam só as 5 primeiras.
 */
export function zoneHighlights(path: readonly number[] | undefined | null): ZoneHighlights {
  const { positions } = collapseWithIndexes(path);
  const collect = (runs: Array<[number, number]>): number[] => {
    const set = new Set<number>();
    for (const [s, e] of runs) for (let j = s; j <= e; j++) for (const p of positions[j] ?? []) set.add(p);
    return [...set].sort((a, b) => a - b);
  };
  return {
    repeated: collect(limitRepeatedRuns(findRepeatedZoneRuns(path), REPEATED_ZONE_PAIRS)),
    sequential: collect(limitSequentialRuns(findSequentialZoneRuns(path))),
  };
}

/**
 * Spec 0033: agrupa as janelas de findRepeatedZoneRuns em trechos contínuos (janelas sobrepostas pertencem ao
 * mesmo trecho; janelas que só se encostam são trechos diferentes, com outro par de zonas) e, em cada trecho,
 * mantém apenas as primeiras repetitions × 2 entradas (5 repetições = 10 selos). O contorno não recomeça colado
 * dentro do mesmo trecho contínuo; trechos separados em regiões diferentes recebem cada um o seu limite.
 * Não altera findRepeatedZoneRuns, usado pelo filtro. Pela spec 0034, a tarja amarela da linha (activeRepeatedZones)
 * também usa este limite, para ficar acesa só enquanto a zona atual estiver dentro das 5 primeiras repetições.
 */
export function limitRepeatedRuns(
  windows: ReadonlyArray<readonly [number, number]>,
  repetitions = REPEATED_ZONE_PAIRS,
): Array<[number, number]> {
  const maxLen = repetitions * 2;
  const merged: Array<[number, number]> = [];
  for (const [s, e] of windows) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged.map(([s, e]): [number, number] => [s, Math.min(e, s + maxLen - 1)]);
}

/**
 * Spec 0036: de cada trecho monotônico máximo devolvido por findSequentialZoneRuns, mantém apenas os que têm pelo
 * menos `zones` entradas na sequência juntada e, nesses, só as primeiras `zones` entradas (exatamente 5 selos por
 * sequência). Trechos com saltos que cobrem 5 zonas implícitas mas têm menos de 5 entradas são descartados; trechos
 * com 6, 7 ou mais entradas ficam só com as 5 primeiras, sem recomeçar dentro do mesmo trecho contínuo. Cada trecho
 * separado por inversão é tratado de forma independente. Não altera findSequentialZoneRuns.
 */
export function limitSequentialRuns(
  runs: ReadonlyArray<readonly [number, number]>,
  zones = SEQUENTIAL_ZONES,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (zones < 2) return out;
  for (const [s, e] of runs) {
    if (e - s + 1 < zones) continue;
    out.push([s, s + zones - 1]);
  }
  return out;
}

/** Direção da sequência de 5 zonas que a zona atual ainda integra: subindo, descendo ou nenhuma. */
export type SequentialDirection = 'up' | 'down' | null;

/**
 * Specs 0029 e 0036: direção da sequência de "Sobrecompra/Sobrevenda" cuja 5ª zona é a zona atual, ou null.
 * Usa limitSequentialRuns(findSequentialZoneRuns(...)): só trechos com pelo menos `zones` entradas juntadas, cada um
 * limitado às primeiras `zones` entradas. Devolve a direção somente quando um trecho limitado termina exatamente na
 * última entrada juntada, isto é, quando o último selo do balão de "Detalhe" é a 5ª zona da sequência e tem a aura
 * branca. Continuar em vários candles na mesma 5ª zona mantém a direção (repetições juntadas). Na 6ª entrada da
 * mesma sequência, ou quando a zona atual inverte e sai da sequência, o trecho limitado termina antes do fim e a
 * resposta é null.
 */
export function activeSequentialDirection(
  row: MonitorRow,
  zones = SEQUENTIAL_ZONES,
): SequentialDirection {
  if (row.status !== 'ok') return null;
  const seq = collapseConsecutive(row.path);
  if (seq.length < 2) return null;
  const runs = limitSequentialRuns(findSequentialZoneRuns(row.path, zones), zones);
  const last = runs.find(([, e]) => e === seq.length - 1);
  if (!last) return null;
  const [start, end] = last;
  return seq[end] > seq[start] ? 'up' : 'down';
}

/**
 * Specs 0030 e 0034: true quando a zona atual está dentro das 5 primeiras repetições de um trecho contínuo de
 * "Zonas Repetidas 5x", ou seja, algum trecho de limitRepeatedRuns(findRepeatedZoneRuns(...)) (janelas de
 * repetitions × 2 entradas alternando duas zonas vizinhas A/B com |A − B| = 1, após juntar repetições
 * consecutivas, agrupadas em trechos contínuos e limitadas às primeiras repetitions × 2 entradas) termina na
 * última posição do caminho juntado.
 * Se a zona atual saiu da alternância (ex.: foi para uma terceira zona) ou passou das 5 repetições válidas
 * (11ª entrada alternada em diante), o trecho limitado termina antes do fim e a resposta é false, mesmo que
 * "Zonas Repetidas 5x" tenha acontecido antes no caminho. Assim a tarja amarela fica acesa exatamente enquanto
 * o último selo do balão de "Detalhe" tiver o contorno branco de "Zonas Repetidas 5x" (spec 0033).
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
