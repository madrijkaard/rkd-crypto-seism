/**
 * Spec 0105: Zona de Acumulação dos 2 Níveis Mais Ativos (3 camadas), aberta pelo botão à direita do "Plano cartesiano de Zonas e Acumulação".
 * Entram as criptos ok, com zona atual válida (1..8), cujas 3 zonas mais ativas têm exatamente 2 zonas vizinhas
 * imediatas sem lacunas (em qualquer ordem). Quando as 3 já são vizinhas imediatas, a cripto pertence ao estágio
 * seguinte (Zona de Acumulação em 5 Níveis) e fica de fora.
 * O nível compara a zona atual com o par de 2 zonas vizinhas [low, high]:
 * 3 = acima do par (repartimento de cima, verde); 2 = dentro do par (meio, branco); 1 = abaixo do par (baixo, vermelho).
 */

import type { MonitorRow } from './monitor-types';
import { cryptoLabel, ReservoirEntry } from './reservoir-layout.js';

export type ExpectationLevel = 1 | 2 | 3;

export const EXPECTATION_LEVEL_COUNT = 3;

/** Rótulos de cada repartimento, do mais alto ao mais baixo na tela. */
export const EXPECTATION_LEVEL_LABELS: Readonly<Record<ExpectationLevel, { name: string; short: string; tip: string }>> = {
  3: { name: 'Acima', short: 'Acima', tip: 'Acima: zona atual acima das 2 zonas mais ativas vizinhas' },
  2: { name: 'Meio', short: 'Dentro', tip: 'Meio: zona atual em uma das 2 zonas mais ativas vizinhas' },
  1: { name: 'Abaixo', short: 'Abaixo', tip: 'Abaixo: zona atual abaixo das 2 zonas mais ativas vizinhas' },
};

/** Cripto que entra no reservatório de expectativa. `zone` recebe o nível (1..3), para usar o layoutReservoir. */
export interface ExpectationEntry extends ReservoirEntry {
  zone: ExpectationLevel;
  /** Zona atual da cripto (1..8). */
  actualZone: number;
  /** Par de 2 zonas mais ativas vizinhas imediatas, [menor, maior]. */
  adjacentPair: [number, number];
}

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;

/**
 * Par de 2 zonas vizinhas imediatas dentro das 3 zonas mais ativas, ou undefined.
 * Exige exatamente 3 inteiros distintos entre 1 e 8 e exatamente um par vizinho:
 * [5, 2, 3] -> [2, 3]; [7, 6, 1] -> [6, 7]. Sem vizinhos ([1, 4, 7]) ou com as 3 consecutivas ([3, 4, 5]) -> undefined.
 */
export function adjacentPairInTopZones(mostActiveZones?: readonly number[]): [number, number] | undefined {
  if (!Array.isArray(mostActiveZones) || mostActiveZones.length !== 3) return undefined;
  if (!mostActiveZones.every(validZone)) return undefined;
  if (new Set(mostActiveZones).size !== 3) return undefined;
  const [a, b, c] = [...mostActiveZones].sort((x, y) => x - y);
  const leftAdj = b - a === 1;
  const rightAdj = c - b === 1;
  if (leftAdj && !rightAdj) return [a, b];
  if (!leftAdj && rightAdj) return [b, c];
  return undefined;
}

/** Nível (1..3) da cripto no reservatório de expectativa, ou undefined quando ela não entra. */
export function expectationLevel(row: MonitorRow): ExpectationLevel | undefined {
  if (row.status !== 'ok' || !validZone(row.zone)) return undefined;
  const pair = adjacentPairInTopZones(row.mostActiveZones);
  if (!pair) return undefined;
  const zone = row.zone;
  if (zone > pair[1]) return 3;
  if (zone < pair[0]) return 1;
  return 2;
}

export type ExpectationDivergence = 'level1' | 'level3';

/**
 * Spec 0113: divergência nas camadas "Acima" e "Abaixo" da Zona de Acumulação dos 2 Níveis Mais Ativos.
 * A zona atual está de um lado do par de zonas mais ativas vizinhas, e as 2 menos ativas estão ambas do lado oposto.
 */
export function expectationReservoirDivergence(row: MonitorRow): ExpectationDivergence | undefined {
  const level = expectationLevel(row);
  if (level === undefined || level === 2) return undefined;
  const pair = adjacentPairInTopZones(row.mostActiveZones);
  if (!pair) return undefined;
  const [pairLow, pairHigh] = pair;
  const top = row.mostActiveZones as number[];
  const bottom = row.leastActiveZones;
  if (!Array.isArray(bottom) || bottom.length !== 2 || !bottom.every(validZone)) return undefined;
  if (bottom[0] === bottom[1] || bottom.some((z) => top.includes(z))) return undefined;
  if (level === 3 && bottom.every((z) => z < pairLow)) return 'level3';
  if (level === 1 && bottom.every((z) => z > pairHigh)) return 'level1';
  return undefined;
}

export function isDivergenceInExpectationReservoir(row: MonitorRow): boolean {
  const divergence = expectationReservoirDivergence(row);
  return divergence === 'level1' || divergence === 'level3';
}

/** Spec 0113: complemento da dica do círculo quando há divergência. */
export function expectationDivergenceTooltip(divergence: ExpectationDivergence | undefined): string {
  if (divergence === 'level3') return ' · Divergência: zonas menos ativas abaixo do par mais ativo';
  if (divergence === 'level1') return ' · Divergência: zonas menos ativas acima do par mais ativo';
  return '';
}

export type ExpectationConfluence = 'level1' | 'level3';

/**
 * Spec 0121: confluência nas camadas "Acima" e "Abaixo" da Zona de Acumulação dos 2 Níveis Mais Ativos.
 * A zona atual e as 2 menos ativas estão do mesmo lado do par de zonas mais ativas vizinhas.
 * level3 = confluência de alta; level1 = confluência de baixa.
 */
export function expectationReservoirConfluence(row: MonitorRow): ExpectationConfluence | undefined {
  const level = expectationLevel(row);
  if (level === undefined || level === 2) return undefined;
  const pair = adjacentPairInTopZones(row.mostActiveZones);
  if (!pair) return undefined;
  const [pairLow, pairHigh] = pair;
  const top = row.mostActiveZones as number[];
  const bottom = row.leastActiveZones;
  if (!Array.isArray(bottom) || bottom.length !== 2 || !bottom.every(validZone)) return undefined;
  if (bottom[0] === bottom[1] || bottom.some((z) => top.includes(z))) return undefined;
  if (level === 3 && bottom.every((z) => z > pairHigh)) return 'level3';
  if (level === 1 && bottom.every((z) => z < pairLow)) return 'level1';
  return undefined;
}

export function isConfluenceInExpectationReservoir(row: MonitorRow): boolean {
  const confluence = expectationReservoirConfluence(row);
  return confluence === 'level1' || confluence === 'level3';
}

/** Spec 0121: complemento da dica do círculo quando há confluência. */
export function expectationConfluenceTooltip(confluence: ExpectationConfluence | undefined): string {
  if (confluence === 'level3') return ' · Confluência de alta: preço e zonas menos ativas acima do par mais ativo';
  if (confluence === 'level1') return ' · Confluência de baixa: preço e zonas menos ativas abaixo do par mais ativo';
  return '';
}

/** Criptos do reservatório, de todas as linhas do snapshot (sem filtros nem busca da tabela). */
export function expectationReservoirEntries(rows: readonly MonitorRow[]): ExpectationEntry[] {
  const out: ExpectationEntry[] = [];
  for (const row of rows) {
    const level = expectationLevel(row);
    if (level === undefined) continue;
    const pair = adjacentPairInTopZones(row.mostActiveZones) as [number, number];
    out.push({
      symbol: row.symbol,
      label: cryptoLabel(row.symbol),
      zone: level,
      actualZone: row.zone as number,
      adjacentPair: pair,
    });
  }
  return out;
}

/**
 * Subtítulo do cabeçalho: "15m · 18 criptos (7 acima · 5 no meio · 6 abaixo) · último ciclo 22:00:10".
 * `counts` é indexado por nível - 1 (índice 0 = abaixo, 1 = meio, 2 = acima), como layoutReservoir.counts.
 */
export function expectationReservoirMeta(
  timeframe: string,
  counts: readonly number[],
  total: number,
  lastCycleAt?: number,
): string {
  const below = counts[0] ?? 0;
  const mid = counts[1] ?? 0;
  const above = counts[2] ?? 0;
  const parts = [
    timeframe,
    total + (total === 1 ? ' cripto' : ' criptos') + ' (' + above + ' acima · ' + mid + ' no meio · ' + below + ' abaixo)',
  ];
  if (lastCycleAt) parts.push('último ciclo ' + new Date(lastCycleAt).toLocaleTimeString());
  return parts.join(' · ');
}

/** Mensagem quando não há círculos. */
export function expectationReservoirEmptyMessage(loading: boolean): string {
  return loading ? 'Carregando…' : 'Nenhuma cripto com exatamente 2 zonas mais ativas vizinhas no momento';
}

/** Dica do círculo, ex.: "SOLUSDT · Zona Z7 · Acima do par Z4–Z5". */
export function expectationBubbleTooltip(entry: ExpectationEntry): string {
  const [low, high] = entry.adjacentPair;
  const pair = 'Z' + low + '–Z' + high;
  const where = entry.zone === 3 ? 'Acima do par ' : entry.zone === 1 ? 'Abaixo do par ' : 'Dentro do par ';
  return entry.symbol + ' · Zona Z' + entry.actualZone + ' · ' + where + pair;
}
