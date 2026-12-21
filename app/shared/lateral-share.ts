// Ícone clicável de Lateralização com percentual na linha de status (spec 0043).
import type { MonitorRow } from './monitor-types';
// Spec 0050: o botão de Lateralização passa a contar só paridades com 2+ ocorrências.
import { matchesLateralTwice } from './lateral-occurrences.js';

export interface LateralShare {
  /** Linhas carregadas (status ok) que atendem à regra de Lateralização. */
  lateralCount: number;
  /** Total de criptos carregadas (linhas com status ok): equivale a 100%. */
  total: number;
  /** lateralCount / total * 100; undefined quando total = 0. */
  lateralPct: number | undefined;
}

/**
 * Conta as criptos em Lateralização em todas as linhas do snapshot (sem considerar filtros).
 * Numerador: linhas que atendem a matchesLateralTwice (2+ ocorrências; as mesmas que o filtro "Lateralização" deixa na tabela).
 * Base (100%): linhas carregadas, ou seja, com status ok, como os percentuais de Touro, Urso, Suporte e Resistência.
 */
export function lateralShare(rows: readonly MonitorRow[]): LateralShare {
  let lateralCount = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    total++;
    if (matchesLateralTwice(row)) lateralCount++;
  }
  if (total === 0) return { lateralCount: 0, total: 0, lateralPct: undefined };
  return { lateralCount, total, lateralPct: (lateralCount / total) * 100 };
}

/** Dica do ícone, ex.: "Lateralização 2x: pelo menos 2 ocorrências de caminho alternando 5 vezes entre 2 zonas vizinhas: 24/136 (18%) · clique para filtrar a tabela". */
export function lateralShareTooltip(s: LateralShare): string {
  if (s.total === 0 || s.lateralPct === undefined) return 'Calculando…';
  return (
    'Lateralização 2x: pelo menos 2 ocorrências de caminho alternando 5 vezes entre 2 zonas vizinhas: ' +
    s.lateralCount +
    '/' +
    s.total +
    ' (' +
    Math.round(s.lateralPct) +
    '%) · clique para filtrar a tabela'
  );
}

/**
 * Ícone de Lateralização (spec 0043), 24×24: duas linhas horizontais âmbar (#f0b90b), faixa translúcida âmbar
 * entre elas e ziguezague claro (#d1d4dc) com pequenos pontos nos vértices.
 */
export const LATERAL_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">' +
  '<defs><linearGradient id="lateral-band-0043" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0" stop-color="#f0b90b" stop-opacity="0.55"/>' +
  '<stop offset="0.5" stop-color="#f0b90b" stop-opacity="0.10"/>' +
  '<stop offset="1" stop-color="#f0b90b" stop-opacity="0.55"/>' +
  '</linearGradient></defs>' +
  '<rect x="2" y="5" width="20" height="14" fill="url(#lateral-band-0043)"/>' +
  '<line x1="2" y1="5" x2="22" y2="5" stroke="#f0b90b" stroke-width="1.6"/>' +
  '<line x1="2" y1="19" x2="22" y2="19" stroke="#f0b90b" stroke-width="1.6"/>' +
  '<polyline points="3,16.5 6.2,7.5 9.4,16.5 12.6,7.5 15.8,16.5 19,7.5 21.4,14" fill="none" stroke="#d1d4dc" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/>' +
  '<g fill="#d1d4dc">' +
  '<circle cx="3" cy="16.5" r="1"/>' +
  '<circle cx="6.2" cy="7.5" r="1"/>' +
  '<circle cx="9.4" cy="16.5" r="1"/>' +
  '<circle cx="12.6" cy="7.5" r="1"/>' +
  '<circle cx="15.8" cy="16.5" r="1"/>' +
  '<circle cx="19" cy="7.5" r="1"/>' +
  '<circle cx="21.4" cy="14" r="1"/>' +
  '</g>' +
  '</svg>';
