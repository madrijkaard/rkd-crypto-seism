// Spec 0082: tela "Criptos em Sobrecompra ou Sobrevenda" (botão de camadas).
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

export type ZoneChartRegion = 'blue' | 'orange';

/**
 * Spec 0122: quadrado em que a cripto entra.
 * Azul: contorno azul (último extremo topo), zona atual Z1 a Z3 e Acumulação até 40%.
 * Laranja: contorno laranja (último extremo fundo), zona atual Z6 a Z8 e Acumulação até 40%.
 */
export function zoneChartRegion(p: ZoneChartPoint): ZoneChartRegion | undefined {
  if (!(p.pct >= 0 && p.pct <= 40)) return undefined;
  if (p.lastExtreme === 'top' && p.zone >= 1 && p.zone <= 3) return 'blue';
  if (p.lastExtreme === 'bottom' && p.zone >= 6 && p.zone <= 8) return 'orange';
  return undefined;
}

/** Spec 0122: cópia ordenada pelo nome exibido, em ordem alfabética, com desempate pelo símbolo. */
export function zoneChartSortPoints(points: readonly ZoneChartPoint[]): ZoneChartPoint[] {
  return [...points].sort((a, b) =>
    a.label.localeCompare(b.label, 'pt-BR', { numeric: true }) || a.symbol.localeCompare(b.symbol));
}

export interface ZoneChartCircleSize {
  diameter: number;
  fontSize: number;
  borderWidth: number;
}

/** Tamanhos tentados em cada quadrado, do maior para o menor. */
export const ZONE_CHART_CIRCLE_SIZES: readonly ZoneChartCircleSize[] = [
  { diameter: 44, fontSize: 12, borderWidth: 2 },
  { diameter: 38, fontSize: 11, borderWidth: 2 },
  { diameter: 32, fontSize: 10, borderWidth: 1.5 },
  { diameter: 28, fontSize: 9, borderWidth: 1.5 },
];

const LIST_PADDING = 12;
const LIST_GAP = 8;
const SCROLLBAR_GUTTER = 10;

/**
 * Spec 0122: maior tamanho em que todos os círculos cabem no quadrado.
 * Se nem o menor couber, devolve o menor (28px) e o quadrado usa rolagem vertical.
 */
export function zoneChartLayoutSize(count: number, width: number, height: number): ZoneChartCircleSize {
  const smallest = ZONE_CHART_CIRCLE_SIZES[ZONE_CHART_CIRCLE_SIZES.length - 1];
  if (!(width > 0) || !(height > 0) || count <= 0) return ZONE_CHART_CIRCLE_SIZES[0];
  const usableWidth = width - SCROLLBAR_GUTTER;
  for (const size of ZONE_CHART_CIRCLE_SIZES) {
    const cols = Math.max(1, Math.floor((usableWidth - 2 * LIST_PADDING + LIST_GAP) / (size.diameter + LIST_GAP)));
    const rows = Math.max(1, Math.floor((height - 2 * LIST_PADDING + LIST_GAP) / (size.diameter + LIST_GAP)));
    if (cols * rows >= count) return size;
  }
  return smallest;
}
