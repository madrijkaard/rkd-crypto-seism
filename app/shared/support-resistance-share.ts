// Percentuais de Suporte e Resistência na linha de status (spec 0040).
import type { MonitorRow } from './monitor-types';
import { marketSignal } from './market-signal.js';

const ZONE_COUNT = 8;
const TOP_ZONES = 3;

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= ZONE_COUNT;

/** Linha ok com zona atual válida e exatamente 3 zonas mais ativas válidas; devolve as 3 mais ativas ou undefined. */
function zoneData(row: MonitorRow): { zone: number; top: number[] } | undefined {
  if (row.status !== 'ok') return undefined;
  const zone = row.zone;
  const top = row.mostActiveZones;
  if (!validZone(zone)) return undefined;
  if (!top || top.length !== TOP_ZONES || !top.every(validZone)) return undefined;
  return { zone, top };
}

/**
 * Suporte: zona atual acima das 3 mais ativas (vizinhas imediatas ou não) e sem sinal de compra (o Touro não aparece).
 * As 2 menos ativas só influenciam indiretamente, pelo marketSignal.
 */
export function isSupportCandidate(row: MonitorRow): boolean {
  const data = zoneData(row);
  if (!data) return false;
  if (data.zone <= Math.max(...data.top)) return false;
  if (marketSignal(row) === 'bull') return false;
  return true;
}

/**
 * Resistência: zona atual abaixo das 3 mais ativas (vizinhas imediatas ou não) e sem sinal de venda (o Urso não aparece).
 * As 2 menos ativas só influenciam indiretamente, pelo marketSignal.
 */
export function isResistanceCandidate(row: MonitorRow): boolean {
  const data = zoneData(row);
  if (!data) return false;
  if (data.zone >= Math.min(...data.top)) return false;
  if (marketSignal(row) === 'bear') return false;
  return true;
}

export interface SupportResistanceShare {
  /** Linhas carregadas (status ok) em Suporte. */
  supportCount: number;
  /** Linhas carregadas (status ok) em Resistência. */
  resistanceCount: number;
  /** Total de criptos carregadas (linhas com status ok): equivale a 100%. */
  total: number;
  /** supportCount / total * 100; undefined quando total = 0. */
  supportPct: number | undefined;
  /** resistanceCount / total * 100; undefined quando total = 0. */
  resistancePct: number | undefined;
}

/**
 * Conta Suporte e Resistência em todas as linhas do snapshot (sem considerar filtros).
 * Base (100%): linhas carregadas, ou seja, com status ok. Linhas loading, unavailable ou error ficam de fora;
 * linhas ok com dados de zona ausentes ou inválidos entram no total, mas não nos numeradores.
 * Sem estado: cada chamada recalcula tudo a partir das linhas recebidas.
 */
export function supportResistanceShare(rows: readonly MonitorRow[]): SupportResistanceShare {
  let supportCount = 0;
  let resistanceCount = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    total++;
    if (isSupportCandidate(row)) supportCount++;
    if (isResistanceCandidate(row)) resistanceCount++;
  }
  if (total === 0) return { supportCount: 0, resistanceCount: 0, total: 0, supportPct: undefined, resistancePct: undefined };
  return {
    supportCount,
    resistanceCount,
    total,
    supportPct: (supportCount / total) * 100,
    resistancePct: (resistanceCount / total) * 100,
  };
}

/**
 * Spec 0072: filtro da tabela pelos botões de Suporte e Resistência.
 * Usa exatamente isSupportCandidate e isResistanceCandidate, os mesmos critérios dos numeradores dos percentuais.
 * Sem nenhum dos dois ligado, devolve as linhas sem alteração; com um ligado, mantém as paridades daquele critério;
 * com os dois ligados, mantém as paridades que são Suporte ou Resistência (OU entre eles).
 */
export function filterSupportResistance(
  rows: readonly MonitorRow[],
  supportOnly: boolean,
  resistanceOnly: boolean,
): MonitorRow[] {
  if (!supportOnly && !resistanceOnly) return [...rows];
  return rows.filter(
    (r) => (supportOnly && isSupportCandidate(r)) || (resistanceOnly && isResistanceCandidate(r)),
  );
}

/** Spec 0072: sufixo da dica dos botões de filtro de Suporte e Resistência. */
export const SR_FILTER_HINT = ' · clique para filtrar a tabela';

/** Dica do Suporte, ex.: "Suporte: zona acima das 3 mais ativas sem sinal de compra: 12/136 (9%)". */
export function supportShareTooltip(s: SupportResistanceShare): string {
  if (s.total === 0 || s.supportPct === undefined) return 'Calculando…';
  return (
    'Suporte: zona acima das 3 mais ativas sem sinal de compra: ' +
    s.supportCount +
    '/' +
    s.total +
    ' (' +
    Math.round(s.supportPct) +
    '%)'
  );
}

/** Dica da Resistência, ex.: "Resistência: zona abaixo das 3 mais ativas sem sinal de venda: 20/136 (15%)". */
export function resistanceShareTooltip(s: SupportResistanceShare): string {
  if (s.total === 0 || s.resistancePct === undefined) return 'Calculando…';
  return (
    'Resistência: zona abaixo das 3 mais ativas sem sinal de venda: ' +
    s.resistanceCount +
    '/' +
    s.total +
    ' (' +
    Math.round(s.resistancePct) +
    '%)'
  );
}

/** Suporte: barra de piso verde-água, linha de gráfico que toca o piso duas vezes e termina em seta para cima. */
const SUPPORT =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><rect x="2" y="24" width="28" height="3.2" rx="1" fill="#26a69a"/><path d="M3 13 L8 22.4 L13 15 L18 22.4 L25.5 8.9" fill="none" stroke="#26a69a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M28.6 3.6 L28.4 11.6 L21.6 7.6 Z" fill="#26a69a" stroke="#26a69a" stroke-width="0.8" stroke-linejoin="round"/></svg>';

/** Resistência: barra de teto vermelha, linha de gráfico que toca o teto duas vezes e termina em seta para baixo. */
const RESISTANCE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><rect x="2" y="4.8" width="28" height="3.2" rx="1" fill="#ef5350"/><path d="M3 19 L8 9.6 L13 17 L18 9.6 L25.5 23.1" fill="none" stroke="#ef5350" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M28.6 28.4 L28.4 20.4 L21.6 24.4 Z" fill="#ef5350" stroke="#ef5350" stroke-width="0.8" stroke-linejoin="round"/></svg>';

/** Ícones SVG de Suporte e Resistência, desenhados no código (sem arquivo externo e sem dependência), como SIGNAL_ICONS. */
export const SUPPORT_RESISTANCE_ICONS: Readonly<{ support: string; resistance: string }> = {
  support: SUPPORT,
  resistance: RESISTANCE,
};
