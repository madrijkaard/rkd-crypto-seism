/**
 * Spec 0052: reservatório de zonas do modal aberto pelo botão de previsão do tempo.
 * Funções puras: código da cripto sem a moeda de cotação e posicionamento determinístico
 * das bolhas dentro da faixa da sua zona, sem sobreposição.
 */

import { splitUsdSymbol } from './btc-relative.js';
import type { MonitorRow } from './monitor-types';

export interface ReservoirEntry {
  symbol: string;
  /** Código da cripto sem a moeda de cotação (ex.: BTCUSDT -> BTC). */
  label: string;
  /** Zona atual, 1..8. */
  zone: number;
}

export interface ReservoirSize {
  width: number;
  height: number;
}

export interface BubblePosition {
  symbol: string;
  label: string;
  zone: number;
  /** Canto superior esquerdo da bolha, relativo ao tanque. */
  x: number;
  y: number;
  /** Diâmetro da bolha. */
  d: number;
}

export interface ReservoirLayout {
  diameter: number;
  bubbles: BubblePosition[];
  /** Quantidade de criptos por zona (índice 0 = Z1 ... índice 7 = Z8). */
  counts: number[];
}

export const RESERVOIR_LABEL_WIDTH = 64;
export const RESERVOIR_GAP = 4;
export const RESERVOIR_DMIN = 22;
export const RESERVOIR_DMAX = 44;
const SIDE_PAD = 8;
const BAND_PAD = 6;

/** Código da cripto sem a moeda de cotação. */
export function cryptoLabel(symbol: string): string {
  const parts = splitUsdSymbol(symbol);
  if (parts) return parts.base;
  return symbol.replace(/USDT$/i, '');
}

/** Paridades ok com zona atual válida (1..8), de todas as linhas do snapshot. */
export function reservoirEntries(rows: readonly MonitorRow[]): ReservoirEntry[] {
  const out: ReservoirEntry[] = [];
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    const z = row.zone;
    if (typeof z !== 'number' || !Number.isInteger(z) || z < 1 || z > 8) continue;
    out.push({ symbol: row.symbol, label: cryptoLabel(row.symbol), zone: z });
  }
  return out;
}

function byLabel(a: ReservoirEntry, b: ReservoirEntry): number {
  if (a.label < b.label) return -1;
  if (a.label > b.label) return 1;
  return a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0;
}

/** Tamanho da fonte do código dentro da bolha, menor para códigos longos. */
export function bubbleFontSize(label: string, d: number): number {
  const n = Array.from(label).length;
  let fs = n <= 4 ? 11 : n <= 5 ? 10 : n <= 7 ? 8.5 : 7;
  if (/[^\x00-\x7F]/.test(label)) fs = Math.min(fs, 8);
  if (d < 34) fs = (fs * d) / 34;
  return Math.round(fs * 10) / 10;
}

export const RESERVOIR_BANDS = 8;

/**
 * Posições das bolhas: faixa mais alta no topo, faixa 1 na base; ordem alfabética dentro da faixa.
 * `zone` é a faixa da bolha (zona 1..8 no reservatório de zonas; nível 1..5 no Reservatório de Zona de Acumulação, spec 0058).
 * `bandCount` é o número de faixas (padrão 8); com o padrão o resultado é o mesmo da spec 0052.
 */
export function layoutReservoir(
  entries: readonly ReservoirEntry[],
  size: ReservoirSize,
  bandCount: number = RESERVOIR_BANDS,
  labelWidth: number = RESERVOIR_LABEL_WIDTH,
): ReservoirLayout {
  const label = Number.isFinite(labelWidth) && labelWidth >= 0 ? labelWidth : RESERVOIR_LABEL_WIDTH;
  const bands = Number.isInteger(bandCount) && bandCount >= 1 ? bandCount : RESERVOIR_BANDS;
  const counts = new Array<number>(bands).fill(0);
  const byZone: ReservoirEntry[][] = Array.from({ length: bands }, () => []);
  for (const e of entries) {
    if (!Number.isInteger(e.zone) || e.zone < 1 || e.zone > bands) continue;
    byZone[e.zone - 1].push(e);
    counts[e.zone - 1]++;
  }
  for (const list of byZone) list.sort(byLabel);

  const band = size.height / bands;
  const usable = Math.max(1, size.width - label - SIDE_PAD);
  const colsFor = (d: number) => Math.max(1, Math.floor((usable + RESERVOIR_GAP) / (d + RESERVOIR_GAP)));
  const fits = (d: number) => {
    const cols = colsFor(d);
    return byZone.every((list) => {
      const rows = Math.ceil(list.length / cols);
      return rows === 0 || rows * (d + RESERVOIR_GAP) - RESERVOIR_GAP <= band - BAND_PAD;
    });
  };
  let diameter = RESERVOIR_DMIN;
  for (let d = RESERVOIR_DMAX; d >= RESERVOIR_DMIN; d--) {
    if (fits(d)) {
      diameter = d;
      break;
    }
  }

  const cols = colsFor(diameter);
  const bubbles: BubblePosition[] = [];
  for (let z = 1; z <= bands; z++) {
    const list = byZone[z - 1];
    if (!list.length) continue;
    const rowCount = Math.ceil(list.length / cols);
    const top = (bands - z) * band;
    const totalH = rowCount * (diameter + RESERVOIR_GAP) - RESERVOIR_GAP;
    const y0 = top + (band - totalH) / 2;
    for (let r = 0; r < rowCount; r++) {
      const row = list.slice(r * cols, (r + 1) * cols);
      const totalW = row.length * (diameter + RESERVOIR_GAP) - RESERVOIR_GAP;
      const x0 = label + (usable - totalW) / 2;
      row.forEach((e, i) => {
        bubbles.push({
          symbol: e.symbol,
          label: e.label,
          zone: z,
          x: x0 + i * (diameter + RESERVOIR_GAP),
          y: y0 + r * (diameter + RESERVOIR_GAP),
          d: diameter,
        });
      });
    }
  }
  return { diameter, bubbles, counts };
}

/** Subtítulo do cabeçalho do modal: "15m · 136 paridades · último ciclo 22:00:10". */
export function reservoirMeta(timeframe: string, okCount: number, lastCycleAt?: number): string {
  const parts = [timeframe, okCount + (okCount === 1 ? ' paridade' : ' paridades')];
  if (lastCycleAt) parts.push('último ciclo ' + new Date(lastCycleAt).toLocaleTimeString());
  return parts.join(' · ');
}
