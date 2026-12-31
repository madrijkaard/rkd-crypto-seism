// Spec 0123: percentuais do botão de camadas da tela "Criptos em Sobrecompra ou Sobrevenda".
import type { MonitorRow } from './monitor-types';
import { formatSignalSharePct } from './market-signal-share.js';
import { zoneChartPoints, zoneChartRegion } from './zone-chart.js';

export interface ZoneChartShare {
  /** Criptos válidas analisadas pela tela. */
  total: number;
  /** Criptos no quadrado azul. */
  blueCount: number;
  /** Criptos válidas cujo último extremo foi um topo. */
  topCount: number;
  bluePct: number | undefined;
  /** Criptos no quadrado laranja. */
  orangeCount: number;
  /** Criptos válidas cujo último extremo foi um fundo. */
  bottomCount: number;
  orangePct: number | undefined;
}

export function zoneChartShare(rows: readonly MonitorRow[]): ZoneChartShare {
  const points = zoneChartPoints(rows);
  let blueCount = 0;
  let topCount = 0;
  let orangeCount = 0;
  let bottomCount = 0;
  for (const p of points) {
    if (p.lastExtreme === 'top') topCount++;
    if (p.lastExtreme === 'bottom') bottomCount++;
    const region = zoneChartRegion(p);
    if (region === 'blue') blueCount++;
    if (region === 'orange') orangeCount++;
  }
  if (points.length === 0) {
    return { total: 0, blueCount: 0, topCount: 0, bluePct: undefined, orangeCount: 0, bottomCount: 0, orangePct: undefined };
  }
  return {
    total: points.length,
    blueCount,
    topCount,
    bluePct: topCount === 0 ? 0 : (blueCount / topCount) * 100,
    orangeCount,
    bottomCount,
    orangePct: bottomCount === 0 ? 0 : (orangeCount / bottomCount) * 100,
  };
}

/** Dica e aria-label do botão de camadas. */
export function zoneChartShareTooltip(s: ZoneChartShare, loading: boolean): string {
  const name = 'Criptos em Sobrecompra ou Sobrevenda';
  if (s.total === 0) {
    return name + ' · ' + (loading ? 'Calculando…' : 'Nenhuma cripto disponível') + ' · clique para abrir';
  }
  return (
    name +
    ' · Topo no quadrado azul: ' + s.blueCount + '/' + s.topCount + ' (' + formatSignalSharePct(s.bluePct) + ')' +
    ' · Fundo no quadrado laranja: ' + s.orangeCount + '/' + s.bottomCount + ' (' + formatSignalSharePct(s.orangePct) + ')' +
    ' · clique para abrir'
  );
}
