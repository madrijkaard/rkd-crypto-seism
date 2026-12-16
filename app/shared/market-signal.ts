import type { MonitorRow } from './monitor-types';

/** Sinal da coluna "Sinal": 'bear' = Urso (venda); 'bull' = Touro (compra). */
export type MarketSignal = 'bear' | 'bull';

const ZONE_COUNT = 8;
const TOP_ZONES = 3;
const BOTTOM_ZONES = 2;

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= ZONE_COUNT;

/**
 * Sinal da linha, pelos mesmos dados das colunas "Zona", "3 Mais Ativas" e "2 Menos Ativas".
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

const BEAR =
  '<circle cx="8.5" cy="9" r="4.5"/><circle cx="23.5" cy="9" r="4.5"/>' +
  '<ellipse cx="16" cy="18" rx="10" ry="9"/>' +
  '<g fill="#f3d6d4"><ellipse cx="16" cy="22" rx="4.6" ry="3.4"/></g>' +
  '<g fill="#1b1f2a"><circle cx="12" cy="16.5" r="1.5"/><circle cx="20" cy="16.5" r="1.5"/><ellipse cx="16" cy="21" rx="1.8" ry="1.3"/></g>';

const BULL =
  '<path d="M9 10 C5.5 9 2.5 6.5 2 3.5 c3 .5 5.5 2 7 4 c.6 1 1 1.8 1.4 2.6z"/>' +
  '<path d="M23 10 C26.5 9 29.5 6.5 30 3.5 c-3 .5 -5.5 2 -7 4 c-.6 1 -1 1.8 -1.4 2.6z"/>' +
  '<path d="M8.5 11.5 L3.5 12.5 L7.5 15.5z"/><path d="M23.5 11.5 L28.5 12.5 L24.5 15.5z"/>' +
  '<path d="M8 11 q0 -4 8 -4 q8 0 8 4 l-1 9 q-.5 6 -7 6 q-6.5 0 -7 -6z"/>' +
  '<g fill="#d4efe9"><ellipse cx="16" cy="22.5" rx="5" ry="3.2"/></g>' +
  '<g fill="#1b1f2a"><circle cx="12.3" cy="15.5" r="1.4"/><circle cx="19.7" cy="15.5" r="1.4"/><circle cx="14" cy="22.6" r="0.9"/><circle cx="18" cy="22.6" r="0.9"/></g>';

/** Ícones SVG da coluna "Sinal", desenhados no código (sem dependência e sem emoji), como o ícone do tempo do mercado. */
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
