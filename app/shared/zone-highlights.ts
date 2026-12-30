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
 * e em sequential se e somente se hasSequentialZones(path). Todos os trechos são realçados; em repeated, pelas specs 0062
 * e 0063, cada trecho contínuo realça desde o início das 5 repetições mínimas e segue além de 5x apenas por pares
 * completos (A, B) da mesma dupla, sem incluir um A parcial no fim (corrige a spec 0062). Pela spec 0037, em
 * sequential cada trecho realça do início até o primeiro ponto que cobre 5 zonas contando as zonas implícitas nos
 * saltos (|zona − zona inicial| ≥ 4); trechos que não chegam a cobrir 5 zonas não são realçados, e as entradas depois
 * desse ponto ficam sem aura. Pela spec 0065, em sequential cada trecho válido passa a ser realçado do início até o
 * fim do trecho monotônico, incluindo as entradas depois do ponto que cobre 5 zonas, até a sequência parar ou inverter.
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
  // Spec 0065: trechos completos, com contorno além do ponto que cobre 5 zonas até a sequência parar ou inverter.
  const seqRuns = findSequentialZoneRuns(path);
  const upRuns = seqRuns.filter(([s, k]) => seq[k] > seq[s]);
  const downRuns = seqRuns.filter(([s, k]) => seq[k] < seq[s]);
  return {
    repeated: collect(findCompleteRepeatedRuns(path, REPEATED_ZONE_PAIRS)),
    sequential: collect(seqRuns),
    sequentialUp: collect(upRuns),
    sequentialDown: collect(downRuns),
  };
}

/**
 * Spec 0063: trechos contínuos de lateralização por pares completos (índices da sequência juntada).
 * A partir de cada posição i com |seq[i] − seq[i+1]| = 1, conta k pares completos consecutivos (a, b), com
 * a = seq[i] e b = seq[i+1]. Se k >= repetitions, registra [i, i + 2k − 1] (sempre comprimento par 2k: 10, 12, 14…)
 * e avança i para i + 2k − 1, o último b do trecho: isso nunca recombina (b, a), mas permite detectar uma nova dupla
 * diferente (b, c) que comece na zona b compartilhada. Um a solto depois do último par completo (repetição parcial)
 * fica fora do trecho. Devolve [] se repetitions < 1 ou se a sequência juntada for curta demais.
 */
export function findCompleteRepeatedRuns(
  path: readonly number[] | undefined | null,
  repetitions = REPEATED_ZONE_PAIRS,
): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  if (repetitions < 1) return runs;
  const seq = collapseConsecutive(path);
  let i = 0;
  while (i + repetitions * 2 <= seq.length) {
    const a = seq[i];
    const b = seq[i + 1];
    let k = 0;
    if (Math.abs(a - b) === 1) {
      while (i + 2 * k + 1 < seq.length && seq[i + 2 * k] === a && seq[i + 2 * k + 1] === b) k++;
    }
    if (k >= repetitions) {
      runs.push([i, i + 2 * k - 1]);
      i = i + 2 * k - 1;
    } else {
      i = i + 1;
    }
  }
  return runs;
}

/**
 * Mantida exportada por compatibilidade: agrupa as janelas de findRepeatedZoneRuns em trechos contínuos (janelas
 * sobrepostas pertencem ao mesmo trecho; janelas que só se encostam são trechos diferentes, com outro par de zonas)
 * e devolve cada trecho mesclado [s, e]. Pela spec 0063, o contorno branco do Detalhe, a tarja branca (desde a spec 0115) e a contagem
 * de ocorrências não usam mais esta função, e sim findCompleteRepeatedRuns, que só estende o trecho por pares
 * completos (A, B) e deixa de fora um A parcial no fim. As janelas mescladas aqui podem terminar num A parcial.
 * O parâmetro repetitions é mantido por compatibilidade.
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
 * Specs 0029, 0037 e 0065: direção da sequência de "Sobrecompra/Sobrevenda" que a zona atual ainda integra e que já
 * cobriu `zones` zonas (contando as implícitas nos saltos), ou null.
 * Pela spec 0065, usa os trechos completos de findSequentialZoneRuns(...): trechos monotônicos máximos que cobrem
 * pelo menos `zones` zonas, do início até a última entrada antes da inversão ou do fim do caminho. Devolve a direção
 * somente quando um desses trechos termina exatamente na última entrada juntada, isto é, quando a sequência que chega
 * à zona atual já cobriu 5 zonas e ainda não inverteu. A tarja acende no ponto que completa 5 zonas e continua acesa
 * enquanto a zona atual avança na mesma direção (6, 7, 8 zonas...), inclusive continuando em vários candles na mesma
 * zona (repetições juntadas). Quando a zona atual inverte e sai da sequência, a resposta é null, a menos que a nova
 * sequência na direção oposta já cubra 5 zonas e termine na zona atual. Assim a tarja fica acesa exatamente enquanto o
 * último selo do balão de "Detalhe" tiver o contorno azul ou laranja da sequência.
 */
export function activeSequentialDirection(
  row: MonitorRow,
  zones = SEQUENTIAL_ZONES,
): SequentialDirection {
  if (row.status !== 'ok') return null;
  const seq = collapseConsecutive(row.path);
  if (seq.length < 2) return null;
  // Spec 0065: trechos completos, para a tarja continuar acesa enquanto a sequência avança além das 5 zonas.
  const runs = findSequentialZoneRuns(row.path, zones);
  const last = runs.find(([, e]) => e === seq.length - 1);
  if (!last) return null;
  const [start, end] = last;
  return seq[end] > seq[start] ? 'up' : 'down';
}

/**
 * Specs 0030, 0062 e 0063: true quando a zona atual fecha um par completo de um trecho contínuo de
 * "Zonas Repetidas 5x", ou seja, algum trecho de findCompleteRepeatedRuns(...) (k >= repetitions pares completos
 * (A, B) de duas zonas vizinhas com |A − B| = 1, após juntar repetições consecutivas) termina na última posição do
 * caminho juntado.
 * Antes de 5 pares completos não há trecho. Em 5x, 6x, 7x… completas (10ª, 12ª, 14ª entrada alternada), ou permanecendo
 * em vários candles na zona B que fechou o par completo, a resposta é true. Numa repetição parcial depois de um par
 * completo (11ª, 13ª, 15ª entrada, um A solto, como o Z7 final da ALGOUSDT), a resposta é false até que o B complete o
 * par. Se a zona atual saiu da dupla (ex.: foi para uma terceira zona), a resposta é false. Assim a tarja branca (desde a spec 0115) fica
 * acesa exatamente enquanto o último selo do balão de "Detalhe" tiver o contorno branco de "Zonas Repetidas 5x".
 */
export function activeRepeatedZones(row: MonitorRow, repetitions = REPEATED_ZONE_PAIRS): boolean {
  if (row.status !== 'ok' || repetitions < 1) return false;
  const seq = collapseConsecutive(row.path);
  if (seq.length < repetitions * 2) return false;
  return findCompleteRepeatedRuns(seq, repetitions).some(([, end]) => end === seq.length - 1);
}

/** Classe de destaque do fundo da linha da tabela; '' significa fundo padrão. */
export type RowHighlightClass = 'row-rep-5x' | 'row-seq-up' | 'row-seq-down' | '';

/**
 * Specs 0029 e 0030: classe de destaque da linha. Ordem fixa: "Zonas Repetidas 5x" ativa (branco desde a spec 0115)
 * primeiro, depois a direção da sequência de 5 zonas ativa (verde/vermelho), senão nenhuma. Na zona final os dois padrões
 * não acontecem juntos, mas a ordem garante um resultado determinístico.
 */
export function rowHighlightClass(row: MonitorRow): RowHighlightClass {
  if (activeRepeatedZones(row)) return 'row-rep-5x';
  const dir = activeSequentialDirection(row);
  if (dir === 'up') return 'row-seq-up';
  if (dir === 'down') return 'row-seq-down';
  return '';
}
