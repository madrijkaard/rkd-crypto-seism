// Spec 0125: percentual do botão da tela "Acumulação em 2 Zonas mais Ativas".
import type { MonitorRow } from './monitor-types';
import { expectationReservoirEntries } from './expectation-reservoir.js';
import { formatSignalSharePct } from './market-signal-share.js';
import { zoneChartPoints } from './zone-chart.js';

export interface ExpectationReservoirShare {
  /** Criptos que entram na tela de 2 zonas, nos três compartimentos. */
  count: number;
  /** Total de criptos válidas analisadas no snapshot completo. */
  total: number;
  /** count / total * 100; undefined quando total = 0. */
  pct: number | undefined;
}

export function expectationReservoirShare(rows: readonly MonitorRow[]): ExpectationReservoirShare {
  const points = zoneChartPoints(rows);
  const count = expectationReservoirEntries(rows).length;
  const total = points.length;
  return { count, total, pct: total === 0 ? undefined : (count / total) * 100 };
}

export function expectationReservoirShareTooltip(s: ExpectationReservoirShare, loading: boolean): string {
  const name = 'Acumulação em 2 Zonas mais Ativas';
  const action = ' · clique para abrir a ' + name;
  if (s.total === 0 || s.pct === undefined) {
    return name + ' · ' + (loading ? 'Calculando…' : 'Nenhuma cripto disponível') + action;
  }
  return name + ': ' + s.count + '/' + s.total + ' (' + formatSignalSharePct(s.pct) + ')' + action;
}
