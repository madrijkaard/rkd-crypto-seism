import type { MonitorRow } from './monitor-types';
import { hasAdjacentTopZones } from './zone-activity.js';

/** Sinal da coluna "Sinal": 'bear' = Urso (venda); 'bull' = Touro (compra). */
export type MarketSignal = 'bear' | 'bull';

const ZONE_COUNT = 8;
const TOP_ZONES = 3;
const BOTTOM_ZONES = 2;

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= ZONE_COUNT;

/**
 * Sinal da linha, pelos mesmos dados das colunas "Zona", "3 Mais Ativas" e "2 Menos Ativas".
 * Pré-requisito (spec 0039): as 3 mais ativas precisam ser vizinhas imediatas (bloco contíguo de 3 zonas, em qualquer ordem);
 * se não forem, a linha fica sem sinal.
 * Urso (venda): zona atual menor que todas as 3 mais ativas e presente nas 2 menos ativas.
 * Touro (compra): zona atual maior que todas as 3 mais ativas e presente nas 2 menos ativas.
 * Demais casos (zona no meio ou igual a uma das 3, fora das 2 menos ativas, linha não ok, dados ausentes ou incompletos): undefined.
 */
export function marketSignal(row: MonitorRow): MarketSignal | undefined {
  if (row.status !== 'ok') return undefined;
  const zone = row.zone;
  const top = row.mostActiveZones;
  const bottom = row.leastActiveZones;
  if (!validZone(zone)) return undefined;
  if (!top || top.length !== TOP_ZONES || !top.every(validZone)) return undefined;
  if (!bottom || bottom.length !== BOTTOM_ZONES || !bottom.every(validZone)) return undefined;
  if (!hasAdjacentTopZones(top)) return undefined;
  if (!bottom.includes(zone)) return undefined;
  if (zone < Math.min(...top)) return 'bear';
  if (zone > Math.max(...top)) return 'bull';
  return undefined;
}

/** Dica da célula da coluna "Sinal". */
export const SIGNAL_TOOLTIPS: Readonly<Record<MarketSignal, string>> = {
  bear: 'Urso: indica venda',
  bull: 'Touro: indica compra',
};

const svg = (color: string, body: string): string =>
  '<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true" fill="' + color + '">' + body + '</svg>';

/** Urso (venda): silhueta geométrica/facetada de frente, com orelhas curtas, sobrancelhas bravas, mandíbula larga e nariz em recorte (Opção 1, spec 0022). */
const BEAR =
  '<path fill-rule="evenodd" d="M5.2 9.4 A3.2 3.2 0 0 1 10.8 6.6 L12.4 7 L19.6 7 L21.2 6.6 A3.2 3.2 0 0 1 26.8 9.4 L26.2 11.4 L27.4 15 L26.4 19.4 L24 22.6 L23.2 26.8 L21.2 28.6 L10.8 28.6 L8.8 26.8 L8 22.6 L5.6 19.4 L4.6 15 L5.8 11.4 Z M8 13 L14.2 15.2 L13.5 16.8 L8.3 14.8 Z M24 13 L17.8 15.2 L18.5 16.8 L23.7 14.8 Z M13.8 20.8 L18.2 20.8 L18.2 23.4 L16.8 24.2 L16.8 26.6 L15.2 26.6 L15.2 24.2 L13.8 23.4 Z"/>';

/** Touro (compra): silhueta geométrica/facetada de frente, com chifres angulosos para cima, orelhas laterais, olhos em fenda e focinho reto (Opção 1, spec 0022). */
const BULL =
  '<path fill-rule="evenodd" d="M1 3 L7.6 5.6 L11 8.4 L21 8.4 L24.4 5.6 L31 3 L28.8 7.8 L24.6 11.2 L27.4 10.6 L31 12.2 L27.6 14.4 L24.8 14.6 L24 19.2 L22.4 22.6 L20.8 26.6 L18.8 28 L13.2 28 L11.2 26.6 L9.6 22.6 L8 19.2 L7.2 14.6 L4.4 14.4 L1 12.2 L4.6 10.6 L7.4 11.2 L3.2 7.8 Z M9.4 14.6 L14.6 16.4 L13.9 18 L9.7 16.3 Z M22.6 14.6 L17.4 16.4 L18.1 18 L22.3 16.3 Z M13.4 24.2 L15 23.8 L14.8 25.8 L13.6 26 Z M18.6 24.2 L17 23.8 L17.2 25.8 L18.4 26 Z"/>';

/** Ícones SVG da coluna "Sinal", desenhados no código (sem dependência e sem emoji), como o ícone do tempo do mercado. Desde a spec 0022, silhuetas geométricas/facetadas sérias. */
export const SIGNAL_ICONS: Readonly<Record<MarketSignal, string>> = {
  bear: svg('#ef5350', BEAR),
  bull: svg('#26a69a', BULL),
};

/** Valor para ordenar a coluna "Sinal": Urso = 0, Touro = 1, sem sinal = undefined (vai para o fim). */
export function signalSortValue(signal: MarketSignal | undefined): number | undefined {
  if (signal === 'bear') return 0;
  if (signal === 'bull') return 1;
  return undefined;
}
