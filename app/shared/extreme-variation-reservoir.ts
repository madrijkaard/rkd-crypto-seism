// Spec 0091: coluna "Variação Extremo" — reservatório da variação de cada paridade (inclusive BTCUSDT)
// desde o início ou desde o último extremo em Z8/Z1. Generaliza a lógica da spec 0090 para todas as paridades.
import type { MonitorRow, MonitorSnapshot } from './monitor-types.js';
import { btcVariationUpdateKey, isValidBtcVariation } from './btc-variation-queue.js';

export type ExtremeVariationFlash = 'none' | 'high' | 'low' | 'extreme';

export interface ExtremeVariationEntry {
  minPct: number | null;
  maxPct: number | null;
  currentPct: number | null;
  fillPct: number | null;
  flash: ExtremeVariationFlash;
  lastExtreme: MonitorRow['lastExtreme'];
  lastCandlesSinceExtreme: number | undefined;
  lastLowLimit: number | undefined;
  lastHighLimit: number | undefined;
}

export interface ExtremeVariationMapState {
  entries: Record<string, ExtremeVariationEntry>;
  lastUpdateKey: string | undefined;
  timeframe: string | undefined;
}

export function createExtremeVariationMapState(): ExtremeVariationMapState {
  return { entries: {}, lastUpdateKey: undefined, timeframe: undefined };
}

/** Nível do reservatório: minPct = 0%, maxPct = 100%; 0 quando minPct === maxPct. */
export function extremeVariationFillPct(currentPct: number, minPct: number, maxPct: number): number {
  if (!(maxPct > minPct)) return 0;
  return Math.max(0, Math.min(100, ((currentPct - minPct) / (maxPct - minPct)) * 100));
}

const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function extremeMeta(row: MonitorRow): Pick<ExtremeVariationEntry, 'lastExtreme' | 'lastCandlesSinceExtreme' | 'lastLowLimit' | 'lastHighLimit'> {
  const limits = row.limits;
  return {
    lastExtreme: row.lastExtreme,
    lastCandlesSinceExtreme: row.candlesSinceExtreme,
    lastLowLimit: limits && limits.length > 0 ? finite(limits[0]) : undefined,
    lastHighLimit: limits && limits.length > 0 ? finite(limits[limits.length - 1]) : undefined,
  };
}

/** Novo topo em Z8 ou novo fundo em Z1 em relação à atualização anterior (mesmas condições da spec 0090). */
export function isNewExtreme(prev: ExtremeVariationEntry, row: MonitorRow): boolean {
  const meta = extremeMeta(row);
  const c = row.candlesSinceExtreme;
  const dropped = c !== undefined && prev.lastCandlesSinceExtreme !== undefined && c < prev.lastCandlesSinceExtreme;
  if (row.lastExtreme === 'top' && (row.zone === 8 || c === 0)) {
    if (prev.lastExtreme === 'bottom') return true;
    if (dropped) return true;
    if (c === 0 && meta.lastHighLimit !== undefined && prev.lastHighLimit !== undefined && meta.lastHighLimit > prev.lastHighLimit) return true;
  }
  if (row.lastExtreme === 'bottom' && (row.zone === 1 || c === 0)) {
    if (prev.lastExtreme === 'top') return true;
    if (dropped) return true;
    if (c === 0 && meta.lastLowLimit !== undefined && prev.lastLowLimit !== undefined && meta.lastLowLimit < prev.lastLowLimit) return true;
  }
  return false;
}

function nextEntry(prev: ExtremeVariationEntry | undefined, row: MonitorRow): ExtremeVariationEntry | undefined {
  const value = row.status === 'ok' ? row.dailyChangePct : undefined;
  if (!isValidBtcVariation(value)) {
    return prev ? { ...prev, flash: 'none' } : undefined;
  }
  const meta = extremeMeta(row);
  if (!prev || prev.minPct === null || prev.maxPct === null) {
    return { ...meta, minPct: value, maxPct: value, currentPct: value, fillPct: 0, flash: 'none' };
  }
  if (isNewExtreme(prev, row)) {
    return { ...meta, minPct: value, maxPct: value, currentPct: value, fillPct: 0, flash: 'extreme' };
  }
  let minPct = prev.minPct;
  let maxPct = prev.maxPct;
  let flash: ExtremeVariationFlash = 'none';
  if (value > maxPct) {
    maxPct = value;
    flash = 'high';
  } else if (value < minPct) {
    minPct = value;
    flash = 'low';
  }
  return { ...meta, minPct, maxPct, currentPct: value, fillPct: extremeVariationFillPct(value, minPct, maxPct), flash };
}

export function applySnapshotToExtremeVariationMap(state: ExtremeVariationMapState, snap: MonitorSnapshot): ExtremeVariationMapState {
  const key = btcVariationUpdateKey(snap);
  if (key === undefined || key === state.lastUpdateKey) return state;
  const timeframeChanged = snap.timeframe !== state.timeframe;
  const prevEntries = timeframeChanged ? {} : state.entries;
  const entries: Record<string, ExtremeVariationEntry> = {};
  for (const row of snap.rows) {
    const e = nextEntry(prevEntries[row.symbol], row);
    if (e) entries[row.symbol] = e;
  }
  return { entries, lastUpdateKey: key, timeframe: snap.timeframe };
}

/** Mapa symbol -> fillPct, para a ordenação pela coluna "Variação Extremo". */
export function extremeVariationFillMap(state: ExtremeVariationMapState): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [symbol, e] of Object.entries(state.entries)) out[symbol] = e.fillPct;
  return out;
}

const fmt = (v: number | null | undefined): string =>
  v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';

/** Ex.: "ETHUSDT · Variação Extremo: 64% · Mín: -1,20% · Atual: 0,30% · Máx: 1,10%". */
export function extremeVariationTooltip(symbol: string, entry: ExtremeVariationEntry | undefined): string {
  const fill = !entry || entry.fillPct === null ? '—' : Math.round(entry.fillPct) + '%';
  return symbol + ' · Variação Extremo: ' + fill + ' · Mín: ' + fmt(entry?.minPct) + ' · Atual: ' + fmt(entry?.currentPct) + ' · Máx: ' + fmt(entry?.maxPct);
}
