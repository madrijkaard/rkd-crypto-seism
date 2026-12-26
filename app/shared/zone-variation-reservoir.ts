// Spec 0093: coluna "Variação Zona" — posição logarítmica do preço atual de cada paridade (inclusive BTCUSDT)
// dentro da sua zona atual, entre o fundo (0%) e o topo (100%) da zona, sobre a divisão em 8 zonas dos últimos candles.
import type { MonitorRow, MonitorSnapshot } from './monitor-types.js';
import { btcVariationUpdateKey } from './btc-variation-queue.js';
import { getZone } from '../zones/zones.js';

export type ZoneVariationFlash = 'none' | 'high' | 'low' | 'extreme';
export type ZoneVariationExtremeKind = 'bearish' | 'bullish';

export interface ZoneVariationEntry {
  zone: number;
  positionPct: number;
  price: number;
  bottom: number;
  top: number;
  /** limits[0]: mínima da janela. */
  lowLimit: number;
  /** limits[8]: máxima da janela. */
  highLimit: number;
  flash: ZoneVariationFlash;
  /** 'bearish' quando o branco veio de Z8, 'bullish' quando veio de Z1. */
  extremeKind?: ZoneVariationExtremeKind;
}

export interface ZoneVariationMapState {
  entries: Record<string, ZoneVariationEntry>;
  lastUpdateKey: string | undefined;
  timeframe: string | undefined;
}

/** Tolerância de ponto flutuante usada só nas comparações de 0% e 100%. */
export const ZONE_VARIATION_TOLERANCE = 1e-9;

export function createZoneVariationMapState(): ZoneVariationMapState {
  return { entries: {}, lastUpdateKey: undefined, timeframe: undefined };
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 9 limites finitos e crescentes. */
export function isValidZoneLimits(limits: unknown): limits is number[] {
  if (!Array.isArray(limits) || limits.length !== 9) return false;
  for (let i = 0; i < 9; i++) {
    if (!isFiniteNumber(limits[i])) return false;
    if (i > 0 && !(limits[i] > limits[i - 1])) return false;
  }
  return true;
}

/**
 * Posição do preço dentro da zona atual, de 0 a 100, em escala logarítmica:
 * (ln(preço) − ln(fundo)) / (ln(topo) − ln(fundo)) × 100, com fundo = limits[zone − 1] e topo = limits[zone].
 * null quando não há dados válidos; 0 quando fundo <= 0 ou topo <= fundo.
 */
export function zonePositionPct(price: number | undefined, limits: readonly number[] | undefined, zone: number | undefined): number | null {
  if (!isFiniteNumber(price) || price <= 0) return null;
  if (!isValidZoneLimits(limits)) return null;
  if (!isFiniteNumber(zone) || !Number.isInteger(zone) || zone < 1 || zone > 8) return null;
  const bottom = limits[zone - 1];
  const top = limits[zone];
  if (bottom <= 0 || top <= bottom) return 0;
  const pct = ((Math.log(price) - Math.log(bottom)) / (Math.log(top) - Math.log(bottom))) * 100;
  if (!Number.isFinite(pct)) return null;
  return Math.max(0, Math.min(100, pct));
}

type Reading = Omit<ZoneVariationEntry, 'flash' | 'extremeKind'>;

/** Leitura atual da linha, ou undefined quando não há valor. */
function readRow(row: MonitorRow): Reading | undefined {
  if (row.status !== 'ok') return undefined;
  const limits = row.limits;
  if (!isValidZoneLimits(limits)) return undefined;
  const price = row.price;
  let zone = row.zone;
  if (zone === undefined && isFiniteNumber(price)) zone = getZone(price, limits);
  const positionPct = zonePositionPct(price, limits, zone);
  if (positionPct === null || zone === undefined || price === undefined) return undefined;
  return { zone, positionPct, price, bottom: limits[zone - 1], top: limits[zone], lowLimit: limits[0], highLimit: limits[8] };
}

/** Contorno da atualização comparando a leitura atual com a anterior (ordem de prioridade da spec 0093). */
export function detectZoneVariationFlash(prev: Pick<ZoneVariationEntry, 'zone' | 'lowLimit' | 'highLimit'>, cur: Reading): { flash: ZoneVariationFlash; extremeKind?: ZoneVariationExtremeKind } {
  const tol = ZONE_VARIATION_TOLERANCE;
  const atTop = cur.positionPct >= 100 - tol;
  const atBottom = cur.positionPct <= 0 + tol;
  if (cur.zone === 8 && (atTop || cur.highLimit > prev.highLimit)) return { flash: 'extreme', extremeKind: 'bearish' };
  if (cur.zone === 1 && (atBottom || cur.lowLimit < prev.lowLimit)) return { flash: 'extreme', extremeKind: 'bullish' };
  if ((cur.zone >= 1 && cur.zone <= 7 && atTop) || cur.zone > prev.zone) return { flash: 'high' };
  if ((cur.zone >= 2 && cur.zone <= 8 && atBottom) || cur.zone < prev.zone) return { flash: 'low' };
  return { flash: 'none' };
}

export function applySnapshotToZoneVariationMap(state: ZoneVariationMapState, snap: MonitorSnapshot): ZoneVariationMapState {
  const key = btcVariationUpdateKey(snap);
  if (key === undefined || key === state.lastUpdateKey) return state;
  const timeframeChanged = snap.timeframe !== state.timeframe;
  const prevEntries = timeframeChanged ? {} : state.entries;
  const entries: Record<string, ZoneVariationEntry> = {};
  for (const row of snap.rows) {
    const prev = prevEntries[row.symbol];
    const cur = readRow(row);
    if (!cur) {
      // Sem leitura válida: mantém a anterior (se houver) sem contorno, para comparar a próxima leitura válida com a última válida.
      if (prev) entries[row.symbol] = { ...prev, flash: 'none', extremeKind: undefined };
      continue;
    }
    if (!prev) {
      entries[row.symbol] = { ...cur, flash: 'none' };
      continue;
    }
    const { flash, extremeKind } = detectZoneVariationFlash(prev, cur);
    entries[row.symbol] = extremeKind ? { ...cur, flash, extremeKind } : { ...cur, flash };
  }
  return { entries, lastUpdateKey: key, timeframe: snap.timeframe };
}

/** Mapa symbol -> positionPct, para a ordenação pela coluna "Variação Zona". */
export function zoneVariationFillMap(state: ZoneVariationMapState): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [symbol, e] of Object.entries(state.entries)) out[symbol] = e.positionPct;
  return out;
}

/** Preço em pt-BR: 2 casas a partir de 1; abaixo disso, até 8 algarismos significativos, sem zeros à direita. */
export function formatZonePrice(v: number | undefined): string {
  if (!isFiniteNumber(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1) return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return Number(v.toPrecision(8)).toLocaleString('pt-BR', { maximumSignificantDigits: 8 });
}

/** Ex.: "ETHUSDT · Variação Zona: 51% · Z4 · Fundo: 3.210,50 · Atual: 3.262,10 · Topo: 3.310,80". */
export function zoneVariationTooltip(symbol: string, entry: ZoneVariationEntry | undefined): string {
  if (!entry || !Number.isFinite(entry.positionPct)) return symbol + ' · Variação Zona: —';
  let text =
    symbol +
    ' · Variação Zona: ' +
    Math.round(entry.positionPct) +
    '% · Z' +
    entry.zone +
    ' · Fundo: ' +
    formatZonePrice(entry.bottom) +
    ' · Atual: ' +
    formatZonePrice(entry.price) +
    ' · Topo: ' +
    formatZonePrice(entry.top);
  if (entry.flash === 'extreme') {
    if (entry.extremeKind === 'bearish') text += ' · Nova máxima das máximas (bearish)';
    else if (entry.extremeKind === 'bullish') text += ' · Nova mínima das mínimas (bullish)';
  } else if (entry.flash === 'high') {
    text += ' · Topo da zona atingido';
  } else if (entry.flash === 'low') {
    text += ' · Fundo da zona atingido';
  }
  return text;
}
