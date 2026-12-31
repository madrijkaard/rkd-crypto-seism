// Spec 0128: contagens dos compartimentos extremos nos botões das telas de acumulação.
import type { MonitorRow } from './monitor-types';
import { accumulationReservoirEntries } from './accumulation-reservoir.js';
import { expectationReservoirEntries } from './expectation-reservoir.js';

export interface AccumulationCounts {
  /** Criptos no compartimento de cima. */
  top: number;
  /** Criptos no compartimento de baixo. */
  bottom: number;
  /** true quando pelo menos uma linha do snapshot está ok. */
  available: boolean;
}

function count(rows: readonly MonitorRow[], entries: readonly { zone: number }[], top: number, bottom: number): AccumulationCounts {
  let t = 0;
  let b = 0;
  for (const e of entries) {
    if (e.zone === top) t++;
    else if (e.zone === bottom) b++;
  }
  return { top: t, bottom: b, available: rows.some((r) => r.status === 'ok') };
}

/** Tela de 3 zonas: Nível 5 e Nível 1, com as mesmas entradas do modal. */
export function accumulationCounts(rows: readonly MonitorRow[]): AccumulationCounts {
  return count(rows, accumulationReservoirEntries(rows), 5, 1);
}

/** Tela de 2 zonas: Acima e Abaixo, com as mesmas entradas do modal. O Meio não conta. */
export function expectationReservoirCounts(rows: readonly MonitorRow[]): AccumulationCounts {
  return count(rows, expectationReservoirEntries(rows), 3, 1);
}

function tooltip(name: string, topLabel: string, bottomLabel: string, c: AccumulationCounts, loading: boolean): string {
  const detail = c.available
    ? topLabel + ': ' + c.top + ' · ' + bottomLabel + ': ' + c.bottom
    : loading ? 'Calculando…' : 'Nenhuma cripto disponível';
  return name + ' · ' + detail + ' · clique para abrir a ' + name;
}

export function accumulationCountsTooltip(c: AccumulationCounts, loading: boolean): string {
  return tooltip('Acumulação em 3 Zonas mais Ativas', 'Nível 5', 'Nível 1', c, loading);
}

export function expectationReservoirCountsTooltip(c: AccumulationCounts, loading: boolean): string {
  return tooltip('Acumulação em 2 Zonas mais Ativas', 'Acima', 'Abaixo', c, loading);
}

export function accumulationCountTexts(c: AccumulationCounts): [string, string] {
  return c.available ? [String(c.top), String(c.bottom)] : ['—', '—'];
}
