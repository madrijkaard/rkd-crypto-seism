// Spec 0082: plano cartesiano de zonas atuais e acumulação (botão de camadas).
import type { MonitorRow } from './monitor-types';
import { cryptoLabel } from './reservoir-layout.js';
import { countedZones } from './stack-chart.js';

export const ZONE_CHART_ZONES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8];

/** Posição horizontal do centro da faixa da zona z (1..8), de 0 a 1. */
export function zoneChartXRatio(zone: number): number {
  return (zone - 0.5) / 8;
}

export interface ZoneChartPoint {
  symbol: string;
  label: string;
  pct: number;
  zone: number;
  lastExtreme?: MonitorRow['lastExtreme'];
  candlesSinceExtreme?: number;
  countedZones: number[];
}

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;

/** Linhas ok com sinceExtremePct finito e zona atual válida (1..8). */
export function zoneChartPoints(rows: readonly MonitorRow[]): ZoneChartPoint[] {
  const out: ZoneChartPoint[] = [];
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    const pct = row.sinceExtremePct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) continue;
    if (!validZone(row.zone)) continue;
    out.push({
      symbol: row.symbol,
      label: cryptoLabel(row.symbol),
      pct: Math.max(0, Math.min(100, pct)),
      zone: row.zone,
      lastExtreme: row.lastExtreme,
      candlesSinceExtreme: row.candlesSinceExtreme,
      countedZones: countedZones(row.path),
    });
  }
  return out;
}

/** Dica do círculo, ex.: "BTCUSDT · Z5 · Acumulação 12,5% · último extremo: topo". */
export function zoneChartPointTooltip(p: ZoneChartPoint): string {
  const pct = p.pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const ex = p.lastExtreme === 'top' ? ' · último extremo: topo' : p.lastExtreme === 'bottom' ? ' · último extremo: fundo' : '';
  return p.symbol + ' · Z' + p.zone + ' · Acumulação ' + pct + '%' + ex;
}
