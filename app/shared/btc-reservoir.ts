// Spec 0090: reservatório vertical da variação do BTCUSDT na barra superior.
// Acompanha, a cada atualização concluída do BTCUSDT, o menor e o maior percentual desde o início
// (ou desde o último extremo em Z8/Z1) e o nível atual entre eles.
import type { MonitorRow, MonitorSnapshot } from './monitor-types.js';
import { BTC_VARIATION_SYMBOL, btcVariationUpdateKey, isValidBtcVariation } from './btc-variation-queue.js';

export type BtcReservoirFlash = 'none' | 'high' | 'low' | 'extreme';

export interface BtcReservoirState {
  minPct: number | null;
  maxPct: number | null;
  currentPct: number | null;
  fillPct: number | null;
  flash: BtcReservoirFlash;
  lastUpdateKey: string | undefined;
  timeframe: string | undefined;
  lastExtreme: MonitorRow['lastExtreme'];
  lastCandlesSinceExtreme: number | undefined;
  lastLowLimit: number | undefined;
  lastHighLimit: number | undefined;
}

export function createBtcReservoirState(): BtcReservoirState {
  return {
    minPct: null,
    maxPct: null,
    currentPct: null,
    fillPct: null,
    flash: 'none',
    lastUpdateKey: undefined,
    timeframe: undefined,
    lastExtreme: undefined,
    lastCandlesSinceExtreme: undefined,
    lastLowLimit: undefined,
    lastHighLimit: undefined,
  };
}

/** Nível do reservatório: minPct = 0%, maxPct = 100%; 0 quando minPct === maxPct. */
export function btcReservoirFillPct(currentPct: number, minPct: number, maxPct: number): number {
  if (!(maxPct > minPct)) return 0;
  return Math.max(0, Math.min(100, ((currentPct - minPct) / (maxPct - minPct)) * 100));
}

const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function extremeMeta(row: MonitorRow): Pick<BtcReservoirState, 'lastExtreme' | 'lastCandlesSinceExtreme' | 'lastLowLimit' | 'lastHighLimit'> {
  const limits = row.limits;
  return {
    lastExtreme: row.lastExtreme,
    lastCandlesSinceExtreme: row.candlesSinceExtreme,
    lastLowLimit: limits && limits.length > 0 ? finite(limits[0]) : undefined,
    lastHighLimit: limits && limits.length > 0 ? finite(limits[limits.length - 1]) : undefined,
  };
}

/** Novo topo em Z8 ou novo fundo em Z1 em relação ao tick anterior. */
export function isNewBtcExtreme(state: BtcReservoirState, row: MonitorRow): boolean {
  const meta = extremeMeta(row);
  const c = row.candlesSinceExtreme;
  const dropped = c !== undefined && state.lastCandlesSinceExtreme !== undefined && c < state.lastCandlesSinceExtreme;
  if (row.lastExtreme === 'top' && (row.zone === 8 || c === 0)) {
    if (state.lastExtreme === 'bottom') return true;
    if (dropped) return true;
    if (c === 0 && meta.lastHighLimit !== undefined && state.lastHighLimit !== undefined && meta.lastHighLimit > state.lastHighLimit) return true;
  }
  if (row.lastExtreme === 'bottom' && (row.zone === 1 || c === 0)) {
    if (state.lastExtreme === 'top') return true;
    if (dropped) return true;
    if (c === 0 && meta.lastLowLimit !== undefined && state.lastLowLimit !== undefined && meta.lastLowLimit < state.lastLowLimit) return true;
  }
  return false;
}

export function applySnapshotToBtcReservoir(state: BtcReservoirState, snap: MonitorSnapshot): BtcReservoirState {
  const key = btcVariationUpdateKey(snap);
  if (key === undefined || key === state.lastUpdateKey) return state;

  const timeframeChanged = snap.timeframe !== state.timeframe;
  const base: BtcReservoirState = timeframeChanged
    ? { ...createBtcReservoirState(), timeframe: snap.timeframe }
    : state;

  const row = snap.rows.find((r) => r.symbol === BTC_VARIATION_SYMBOL);
  const value = row && row.status === 'ok' ? row.dailyChangePct : undefined;
  if (!row || !isValidBtcVariation(value)) {
    return { ...base, lastUpdateKey: key, flash: 'none' };
  }

  const meta = extremeMeta(row);

  // Primeira leitura válida (ou após troca de tempo gráfico): inicia a contagem sem brilho.
  if (base.minPct === null || base.maxPct === null) {
    return { ...base, ...meta, minPct: value, maxPct: value, currentPct: value, fillPct: 0, flash: 'none', lastUpdateKey: key };
  }

  // Novo extremo (Z8 ou Z1): prioridade sobre alta/baixa e reset obrigatório.
  if (isNewBtcExtreme(base, row)) {
    return { ...base, ...meta, minPct: value, maxPct: value, currentPct: value, fillPct: 0, flash: 'extreme', lastUpdateKey: key };
  }

  let minPct = base.minPct;
  let maxPct = base.maxPct;
  let flash: BtcReservoirFlash = 'none';
  if (value > maxPct) {
    maxPct = value;
    flash = 'high';
  } else if (value < minPct) {
    minPct = value;
    flash = 'low';
  }
  return { ...base, ...meta, minPct, maxPct, currentPct: value, fillPct: btcReservoirFillPct(value, minPct, maxPct), flash, lastUpdateKey: key };
}

const fmt = (v: number | null): string =>
  v === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';

/** Ex.: "BTCUSDT · Reservatório: 64% · Mín: -1,20% · Atual: 0,30% · Máx: 1,10%". */
export function btcReservoirTooltip(state: BtcReservoirState): string {
  const fill = state.fillPct === null ? '—' : Math.round(state.fillPct) + '%';
  return 'BTCUSDT · Reservatório: ' + fill + ' · Mín: ' + fmt(state.minPct) + ' · Atual: ' + fmt(state.currentPct) + ' · Máx: ' + fmt(state.maxPct);
}
