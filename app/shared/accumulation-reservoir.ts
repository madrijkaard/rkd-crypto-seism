/**
 * Spec 0058: Reservatório de Zona de Acumulação (5 níveis), aberto pelo botão "Zona de Acumulação".
 * Só entram criptos ok, com zona atual válida e 3 zonas mais ativas vizinhas imediatas (matchesAdjacentTopZones).
 * Spec 0059: além disso, só entram criptos ainda sem sinal (marketSignal(row) === undefined), para mostrar as que
 * provavelmente estão mais próximas de iniciar um sinal de compra ou venda.
 * O nível compara a zona atual com as 3 mais ativas pela posição da zona:
 * 5 = acima das 3; 4 = a maior das 3; 3 = a do meio; 2 = a menor das 3; 1 = abaixo das 3.
 */

import type { MonitorRow } from './monitor-types';
import { matchesAdjacentTopZones } from './zone-activity.js';
import { cryptoLabel, ReservoirEntry } from './reservoir-layout.js';
import { marketSignal } from './market-signal.js';

export type AccumulationLevel = 1 | 2 | 3 | 4 | 5;

export const ACCUMULATION_LEVEL_COUNT = 5;

/** Rótulos curtos de cada nível (o número e a descrição), do mais alto ao mais baixo na tela. */
export const ACCUMULATION_LEVEL_LABELS: Readonly<Record<AccumulationLevel, { name: string; short: string; tip: string }>> = {
  5: { name: 'Nível 5', short: 'Acima', tip: 'Nível 5: zona atual acima das 3 zonas mais ativas' },
  4: { name: 'Nível 4', short: 'Maior', tip: 'Nível 4: zona atual é a maior das 3 zonas mais ativas' },
  3: { name: 'Nível 3', short: 'Meio', tip: 'Nível 3: zona atual é a do meio das 3 zonas mais ativas' },
  2: { name: 'Nível 2', short: 'Menor', tip: 'Nível 2: zona atual é a menor das 3 zonas mais ativas' },
  1: { name: 'Nível 1', short: 'Abaixo', tip: 'Nível 1: zona atual abaixo das 3 zonas mais ativas' },
};

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;

/**
 * Cripto que entra no reservatório: ok, 3 mais ativas vizinhas imediatas, zona atual válida (1..8)
 * e ainda sem sinal de compra ou venda (spec 0059).
 */
export function isAccumulationReservoirRow(row: MonitorRow): boolean {
  return matchesAdjacentTopZones(row) && validZone(row.zone) && marketSignal(row) === undefined;
}

/** Nível (1..5) da cripto no reservatório, ou undefined quando ela não entra. */
export function accumulationLevel(row: MonitorRow): AccumulationLevel | undefined {
  if (!isAccumulationReservoirRow(row)) return undefined;
  const zone = row.zone as number;
  const [low, mid, high] = [...(row.mostActiveZones as number[])].sort((a, b) => a - b);
  if (zone > high) return 5;
  if (zone === high) return 4;
  if (zone === mid) return 3;
  if (zone === low) return 2;
  return 1;
}

/**
 * Spec 0060: destaque de cripto a 1 zona de entrar em sinal, só nos níveis 5 e 1 do Reservatório de Zona de Acumulação.
 * true somente quando a linha está no nível 5 ou 1, leastActiveZones tem exatamente 2 inteiros válidos (1..8) e
 * pelo menos uma delas, z, é vizinha imediata da zona atual (|zona - z| === 1) e fica do mesmo lado das 3 mais ativas
 * (z > maior das 3 no nível 5; z < menor das 3 no nível 1). Nos demais casos, false.
 */
export function isNearSignalInAccumulationReservoir(row: MonitorRow): boolean {
  const level = accumulationLevel(row);
  if (level !== 5 && level !== 1) return false;
  const bottom = row.leastActiveZones;
  if (!bottom || bottom.length !== 2 || !bottom.every(validZone)) return false;
  const zone = row.zone as number;
  const top = row.mostActiveZones as number[];
  const high = Math.max(...top);
  const low = Math.min(...top);
  return bottom.some((z) => Math.abs(zone - z) === 1 && (level === 5 ? z > high : z < low));
}

export type AccumulationDivergence = 'level1' | 'level5';

/**
 * Spec 0112: divergência nos níveis 1 e 5 do Reservatório de Zona de Acumulação.
 * A zona atual está de um lado das 3 mais ativas, e as 2 menos ativas estão ambas do lado oposto.
 */
export function accumulationReservoirDivergence(row: MonitorRow): AccumulationDivergence | undefined {
  const level = accumulationLevel(row);
  if (level !== 1 && level !== 5) return undefined;
  const top = row.mostActiveZones as number[];
  const bottom = row.leastActiveZones;
  if (!Array.isArray(bottom) || bottom.length !== 2 || !bottom.every(validZone)) return undefined;
  if (bottom[0] === bottom[1] || bottom.some((z) => top.includes(z))) return undefined;
  const zone = row.zone as number;
  const low = Math.min(...top);
  const high = Math.max(...top);
  if (level === 1 && zone < low && bottom.every((z) => z > high)) return 'level1';
  if (level === 5 && zone > high && bottom.every((z) => z < low)) return 'level5';
  return undefined;
}

export function isDivergenceInAccumulationReservoir(row: MonitorRow): boolean {
  const divergence = accumulationReservoirDivergence(row);
  return divergence === 'level1' || divergence === 'level5';
}

/** Spec 0112: complemento da dica do círculo quando há divergência. */
export function accumulationDivergenceTooltip(divergence: 'level1' | 'level5' | undefined): string {
  if (divergence === 'level1') return ' · Divergência: zonas menos ativas acima das mais ativas';
  if (divergence === 'level5') return ' · Divergência: zonas menos ativas abaixo das mais ativas';
  return '';
}

export type AccumulationConfluence = 'level1' | 'level5';

/**
 * Spec 0117: confluência nos níveis 1 e 5 do Reservatório de Zona de Acumulação.
 * A zona atual e as 2 menos ativas estão ambas do mesmo lado das 3 mais ativas.
 * level5 = confluência de alta; level1 = confluência de baixa.
 */
export function accumulationReservoirConfluence(row: MonitorRow): AccumulationConfluence | undefined {
  // Verifica antes do nível: marketSignal supõe que leastActiveZones seja um array.
  if (!Array.isArray(row.leastActiveZones)) return undefined;
  const level = accumulationLevel(row);
  if (level !== 1 && level !== 5) return undefined;
  const top = row.mostActiveZones as number[];
  const bottom = row.leastActiveZones;
  if (!Array.isArray(bottom) || bottom.length !== 2 || !bottom.every(validZone)) return undefined;
  if (bottom[0] === bottom[1] || bottom.some((z) => top.includes(z))) return undefined;
  const zone = row.zone as number;
  const low = Math.min(...top);
  const high = Math.max(...top);
  if (level === 5 && zone > high && bottom.every((z) => z > high)) return 'level5';
  if (level === 1 && zone < low && bottom.every((z) => z < low)) return 'level1';
  return undefined;
}

export function isConfluenceInAccumulationReservoir(row: MonitorRow): boolean {
  const confluence = accumulationReservoirConfluence(row);
  return confluence === 'level1' || confluence === 'level5';
}

/** Spec 0117: complemento da dica do círculo quando há confluência. */
export function accumulationConfluenceTooltip(confluence: AccumulationConfluence | undefined): string {
  if (confluence === 'level5') return ' · Confluência de alta: preço e zonas menos ativas acima das mais ativas';
  if (confluence === 'level1') return ' · Confluência de baixa: preço e zonas menos ativas abaixo das mais ativas';
  return '';
}

/** Texto do nível para a dica do círculo, ex.: "Nível 4 · Maior". */
export function accumulationLevelLabel(level: AccumulationLevel): string {
  const l = ACCUMULATION_LEVEL_LABELS[level];
  return l.name + ' · ' + l.short;
}

/**
 * Criptos do reservatório, de todas as linhas do snapshot (sem filtros nem busca da tabela).
 * `zone` recebe o nível (1..5), para usar o mesmo posicionamento do reservatório de zonas.
 */
export function accumulationReservoirEntries(rows: readonly MonitorRow[]): ReservoirEntry[] {
  const out: ReservoirEntry[] = [];
  for (const row of rows) {
    const level = accumulationLevel(row);
    if (level === undefined) continue;
    out.push({ symbol: row.symbol, label: cryptoLabel(row.symbol), zone: level });
  }
  return out;
}

/** Linhas que entram no reservatório. Mantida exportada por compatibilidade (spec 0064: o contorno amarelo usa o top 10 geral da tabela). */
export function accumulationReservoirRows(rows: readonly MonitorRow[]): MonitorRow[] {
  return rows.filter(isAccumulationReservoirRow);
}

/** Mensagem quando não há círculos: "Carregando…" durante a carga, senão "Nenhuma cripto em Zona de Acumulação". */
export function accumulationReservoirEmptyMessage(loading: boolean): string {
  return loading ? 'Carregando…' : 'Nenhuma cripto em Zona de Acumulação';
}
