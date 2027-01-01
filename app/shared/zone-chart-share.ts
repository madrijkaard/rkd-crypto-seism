// Spec 0123: percentuais do botão de camadas da tela "Criptos em Sobrecompra ou Sobrevenda".
// Spec 0124: os dois percentuais usam o total de criptos válidas analisadas, o mesmo número do cabeçalho da tela.
import type { MonitorRow } from './monitor-types';
import { formatSignalSharePct } from './market-signal-share.js';
import { zoneChartPoints, zoneChartRegion } from './zone-chart.js';

export interface ZoneChartShare {
  /** Criptos válidas analisadas pela tela: base (100%) dos dois percentuais. */
  total: number;
  /** Criptos no quadrado azul. */
  blueCount: number;
  bluePct: number | undefined;
  /** Criptos no quadrado laranja. */
  orangeCount: number;
  orangePct: number | undefined;
}

export function zoneChartShare(rows: readonly MonitorRow[]): ZoneChartShare {
  const points = zoneChartPoints(rows);
  let blueCount = 0;
  let orangeCount = 0;
  for (const p of points) {
    const region = zoneChartRegion(p);
    if (region === 'blue') blueCount++;
    if (region === 'orange') orangeCount++;
  }
  if (points.length === 0) {
    return { total: 0, blueCount: 0, bluePct: undefined, orangeCount: 0, orangePct: undefined };
  }
  return {
    total: points.length,
    blueCount,
    bluePct: (blueCount / points.length) * 100,
    orangeCount,
    orangePct: (orangeCount / points.length) * 100,
  };
}

/** Dica e aria-label do botão de camadas (spec 0139: sobrecompra antes de sobrevenda, como no botão). */
export function zoneChartShareTooltip(s: ZoneChartShare, loading: boolean): string {
  const name = 'Criptos em Sobrecompra ou Sobrevenda';
  if (s.total === 0) {
    return name + ' · ' + (loading ? 'Calculando…' : 'Nenhuma cripto disponível') + ' · clique para abrir';
  }
  return (
    name +
    ' · Sobrecompra (azul, à esquerda) — Fundo no quadrado laranja: ' + s.orangeCount + '/' + s.total + ' (' + formatSignalSharePct(s.orangePct) + ')' +
    ' · Sobrevenda (laranja, à direita) — Topo no quadrado azul: ' + s.blueCount + '/' + s.total + ' (' + formatSignalSharePct(s.bluePct) + ')' +
    ' · clique para abrir'
  );
}
