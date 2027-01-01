// Spec 0123 e 0124: dados do botão de camadas da tela "Criptos em Sobrecompra ou Sobrevenda".
// Spec 0140: o botão mostra a quantidade de criptos de cada quadrado.
import type { MonitorRow } from './monitor-types';
import { zoneChartPoints, zoneChartRegion } from './zone-chart.js';

export interface ZoneChartShare {
  /** Criptos válidas analisadas pela tela: o mesmo número do cabeçalho da tela. */
  total: number;
  /** Criptos no quadrado azul. */
  blueCount: number;
  /** Criptos no quadrado laranja. */
  orangeCount: number;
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
  return { total: points.length, blueCount, orangeCount };
}

/** Spec 0140: textos do botão, sobrecompra (esquerda) e sobrevenda (direita). */
export function zoneChartCountTexts(s: ZoneChartShare): [string, string] {
  return s.total > 0 ? [String(s.orangeCount), String(s.blueCount)] : ['—', '—'];
}

/** Dica e aria-label do botão de camadas (spec 0139: sobrecompra antes de sobrevenda, como no botão). */
export function zoneChartShareTooltip(s: ZoneChartShare, loading: boolean): string {
  const name = 'Criptos em Sobrecompra ou Sobrevenda';
  if (s.total === 0) {
    return name + ' · ' + (loading ? 'Calculando…' : 'Nenhuma cripto disponível') + ' · clique para abrir';
  }
  return (
    name +
    ' · Sobrecompra: ' + s.orangeCount + ' de ' + s.total +
    ' · Sobrevenda: ' + s.blueCount + ' de ' + s.total +
    ' · clique para abrir'
  );
}
