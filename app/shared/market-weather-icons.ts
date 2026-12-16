/**
 * Ícones SVG do tempo do mercado, desenhados no código (sem dependência e sem emoji).
 */
const svg = (body: string): string => '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' + body + '</svg>';

const SUN = '<g fill="#f7c948" stroke="#f7c948" stroke-width="2" stroke-linecap="round"><circle cx="16" cy="16" r="6" stroke="none"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"/></g>';
const SUN_PART = '<g fill="#f7c948" stroke="#f7c948" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="11" r="5.5" stroke="none"/><path d="M12 1.5v2.5M2 11h2.5M4.9 3.9l1.8 1.8M4.9 18.1l1.8-1.8M19.1 3.9l-1.8 1.8"/></g>';
const CLOUD_WHITE = '<g transform="translate(1 4) scale(1)" fill="#e8ecf3" stroke="#b8c0cf" stroke-width="1.2"><circle cx="9" cy="13" r="5.5"/><circle cx="15" cy="9" r="7"/><circle cx="22" cy="13" r="5.5"/><rect x="4" y="12" width="23" height="7" rx="3.5" stroke="none"/></g>';
const CLOUD_WHITE_RIGHT = '<g transform="translate(5 8) scale(0.9)" fill="#e8ecf3" stroke="#b8c0cf" stroke-width="1.2"><circle cx="9" cy="13" r="5.5"/><circle cx="15" cy="9" r="7"/><circle cx="22" cy="13" r="5.5"/><rect x="4" y="12" width="23" height="7" rx="3.5" stroke="none"/></g>';
const CLOUD_DARK = '<g transform="translate(2 1) scale(1)" fill="#5b6475" stroke="#3f4654" stroke-width="1.2"><circle cx="9" cy="13" r="5.5"/><circle cx="15" cy="9" r="7"/><circle cx="22" cy="13" r="5.5"/><rect x="4" y="12" width="23" height="7" rx="3.5" stroke="none"/></g>';
const RAIN_SOME = '<g fill="#4da3ff"><path d="M9 22 q-2.2 3 0 4.4 q2.2 -1.4 0 -4.4z"/><path d="M16 23 q-2.2 3 0 4.4 q2.2 -1.4 0 -4.4z"/><path d="M23 22 q-2.2 3 0 4.4 q2.2 -1.4 0 -4.4z"/></g>';
const RAIN = '<g fill="#4da3ff"><path d="M7 21 q-2.2 3 0 4.4 q2.2 -1.4 0 -4.4z"/><path d="M13 22 q-2.2 3 0 4.4 q2.2 -1.4 0 -4.4z"/><path d="M25 21 q-2.2 3 0 4.4 q2.2 -1.4 0 -4.4z"/></g>';
const BOLT = '<path fill="#f7c948" stroke="#d9a520" stroke-width="0.6" d="M17.5 19.5h-3.2l1.2-3.5-4 6h3l-1.6 5 5.2-7h-2.6z"/>';

/** SVG de cada situação; índice = nível (1 a 5). */
export const WEATHER_ICONS: Readonly<Record<1 | 2 | 3 | 4 | 5, string>> = {
  1: svg(SUN),
  2: svg(SUN_PART + CLOUD_WHITE_RIGHT),
  3: svg(CLOUD_WHITE),
  4: svg(CLOUD_DARK + RAIN_SOME),
  5: svg(CLOUD_DARK + RAIN + BOLT),
};

/** Estado neutro (base vazia). */
export const WEATHER_NEUTRAL = '—';
