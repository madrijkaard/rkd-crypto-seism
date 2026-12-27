// Spec 0101: cor da barra pelo último extremo (azul = topo, laranja = fundo).
// Spec 0102: recorte das Top 50 criptos por marketcap antes do ranking por valorização positiva na coluna "vs BTC".
// Spec 0103: exibe todas as barras do recorte das Top 50 por marketcap (positivas, zero e negativas), ordenadas por vs BTC decrescente.
// Spec 0104: contornos amarelo/azul de proximidade de sinal e ícones de touro/urso no nome do eixo X.
// Spec 0100: gráfico de barras dinâmico das criptos com maior valorização positiva na coluna "vs BTC".
import type { ExtremeKind, MonitorRow } from './monitor-types';
import { cryptoLabel } from './reservoir-layout.js';
import { marketCapOf, marketCapRankMap, sortByMarketCap, type MarketCaps } from './market-cap-sort.js';
import { matchesAdjacentTopZones } from './zone-activity.js';
import { marketSignal, type MarketSignal } from './market-signal.js';

/** Spec 0102: tamanho do recorte das maiores criptos por marketcap consideradas no gráfico. */
export const VS_BTC_MARKETCAP_LIMIT = 50;
/** Quantidade máxima de criptos no universo do gráfico (igual ao recorte por marketcap). */
export const VS_BTC_TOP_LIMIT = VS_BTC_MARKETCAP_LIMIT;

/** Spec 0104: contorno do nome no eixo X ('yellow' = 3 mais ativas vizinhas; 'blue' = a 1 pulo de sinal). */
export type VsBtcLabelOutline = 'yellow' | 'blue';

export interface VsBtcBarEntry {
  symbol: string;
  /** Nome da cripto sem "USDT" (eixo X). */
  label: string;
  /** Variação do dia contra o BTC em % (spec 0103: pode ser positiva, zero ou negativa). */
  pct: number;
  /** true quando o valor foi calculado de forma sintética (marcado com "*"). */
  synthetic: boolean;
  dailyChangePct?: number;
  zone?: number;
  /** Último extremo da cripto (mesma origem da coluna "Extremo" da tabela principal). */
  lastExtreme?: ExtremeKind;
  /** Spec 0102: posição da cripto no ranking por marketcap do snapshot completo (inclui o BTC quando ele é o #1). */
  marketCapRank?: number;
  /** Spec 0104: sinal ativo da cripto ('bull' = compra/touro, 'bear' = venda/urso). */
  signal?: MarketSignal;
  /** Spec 0104: contorno do nome no eixo X quando não há sinal ativo. */
  labelOutline?: VsBtcLabelOutline;
}

export interface VsBtcTopResult {
  entries: VsBtcBarEntry[];
  /** Quantas barras exibidas estão positivas contra o BTC. */
  positiveCount: number;
  /** Spec 0103: quantidade de barras exibidas (até 50). */
  universeCount: number;
}

export interface VsBtcYAxis {
  /** Spec 0103: limite inferior da escala (<= 0). */
  yMin: number;
  yMax: number;
  ticks: number[];
}

/**
 * Spec 0104: estado do nome da cripto no eixo X.
 * - Sinal ativo (touro/urso): { signal }, sem contorno.
 * - Sem sinal, com as 3 zonas mais ativas vizinhas imediatas (qualquer ordem) e zona atual válida:
 *   'blue' quando a zona atual é vizinha imediata de uma das 2 menos ativas do lado de sinal (a 1 pulo de sinal);
 *   'yellow' caso contrário.
 * - Demais casos: {}.
 */
export function vsBtcLabelState(row: MonitorRow): { signal?: MarketSignal; labelOutline?: VsBtcLabelOutline } {
  const sig = marketSignal(row);
  if (sig) return { signal: sig };
  if (!matchesAdjacentTopZones(row)) return {};
  const zone = row.zone;
  if (typeof zone !== 'number' || !Number.isInteger(zone) || zone < 1 || zone > 8) return {};
  const top = row.mostActiveZones as number[];
  const low = Math.min(...top);
  const high = Math.max(...top);
  const bottom = row.leastActiveZones;
  const validBottom =
    Array.isArray(bottom) &&
    bottom.length === 2 &&
    bottom.every((z) => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8);
  const oneJump = validBottom && bottom.some((z) => Math.abs(zone - z) === 1 && (z > high || z < low));
  return { labelOutline: oneJump ? 'blue' : 'yellow' };
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Spec 0103: ordena o snapshot por marketcap decrescente (mesma regra de sortByMarketCap), exclui a referência BTC e
 * pega as `limit` (padrão 50) maiores criptos restantes, de modo que existam 50 barras quando há pelo menos 50 criptos
 * além do BTC. Dentro desse recorte, mantém todas as linhas com status ok e btcChangePct finito, inclusive zero e
 * negativas. Criptos fora do recorte nunca aparecem, mesmo com btcChangePct alto.
 * Ordem: btcChangePct decrescente (maior positiva, zero, mais negativa); empate por marketcap decrescente
 * (sem marketcap válido por último) e depois symbol crescente.
 * marketCapRank é a posição original no ranking por marketcap do snapshot completo (marketCapRankMap).
 */
export function topVsBtcEntries(
  rows: readonly MonitorRow[],
  marketCaps?: Readonly<MarketCaps>,
  limit = VS_BTC_MARKETCAP_LIMIT,
): VsBtcTopResult {
  const caps = marketCaps ?? {};
  const max = Math.max(0, Math.floor(limit));
  const ranked = sortByMarketCap(rows, caps);
  const ranks = marketCapRankMap(rows, caps);
  const topByCap = ranked.filter((row) => row.btcChangeSource !== 'reference').slice(0, max);
  const eligible = topByCap.filter((row) => row.status === 'ok' && finite(row.btcChangePct));
  const sorted = eligible.slice().sort((a, b) => {
    const pa = a.btcChangePct as number;
    const pb = b.btcChangePct as number;
    if (pa !== pb) return pb - pa;
    const ca = marketCapOf(caps, a.symbol);
    const cb = marketCapOf(caps, b.symbol);
    if ((ca === undefined) !== (cb === undefined)) return ca === undefined ? 1 : -1;
    if (ca !== undefined && cb !== undefined && ca !== cb) return cb - ca;
    return a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0;
  });
  const entries = sorted.map((row) => {
    const e: VsBtcBarEntry = {
      symbol: row.symbol,
      label: cryptoLabel(row.symbol),
      pct: row.btcChangePct as number,
      synthetic: row.btcChangeSource === 'synthetic',
    };
    if (finite(row.dailyChangePct)) e.dailyChangePct = row.dailyChangePct;
    if (finite(row.zone)) e.zone = row.zone;
    if (row.lastExtreme === 'top' || row.lastExtreme === 'bottom') e.lastExtreme = row.lastExtreme;
    const rank = ranks.get(row.symbol);
    if (rank !== undefined) e.marketCapRank = rank;
    const labelState = vsBtcLabelState(row);
    if (labelState.signal) e.signal = labelState.signal;
    if (labelState.labelOutline) e.labelOutline = labelState.labelOutline;
    return e;
  });
  return { entries, positiveCount: entries.filter((e) => e.pct > 0).length, universeCount: entries.length };
}

/** Arredonda para evitar ruído de ponto flutuante (ex.: 0.30000000000000004). */
const clean = (v: number): number => Number(v.toPrecision(12));

const NICE_MULTIPLIERS = [1, 2, 2.5, 5, 10];

/**
 * Escolhe yMax e um passo bonito para uma escala de 0 até acima de max (> 0), com folga de ~15%.
 * Prefere 5 marcações (4 a 6) e, em seguida, a menor folga acima do alvo.
 */
function positiveScale(max: number): { yMax: number; step: number; intervals: number } {
  const target = max * 1.15;
  const exp = Math.floor(Math.log10(target / 4));
  let best: { yMax: number; step: number; intervals: number; score: number } | undefined;
  for (let e = exp - 2; e <= exp + 2; e++) {
    for (const m of NICE_MULTIPLIERS) {
      const step = clean(m * Math.pow(10, e));
      if (!(step > 0)) continue;
      let intervals = Math.ceil(clean(target / step) - 1e-9);
      let yMax = clean(intervals * step);
      if (yMax <= max) {
        intervals += 1;
        yMax = clean(intervals * step);
      }
      const count = intervals + 1;
      if (count < 4 || count > 6) continue;
      const score = Math.abs(count - 5) * 10 + (yMax - target) / target;
      if (!best || score < best.score) best = { yMax, step, intervals, score };
    }
  }
  if (!best) {
    // Salvaguarda: passo igual a um quarto do alvo arredondado para cima.
    const step = clean(target / 4);
    let yMax = clean(step * 4);
    if (yMax <= max) yMax = clean(max * 1.15);
    best = { yMax, step, intervals: 4, score: 0 };
  }
  return { yMax: best.yMax, step: best.step, intervals: best.intervals };
}

/**
 * Spec 0103: escala do eixo Y que sempre inclui o 0 (yMin <= 0 <= yMax).
 * - Chamada com um único argumento: tratada como minPct = 0 e maxPct = argumento (compatível com a spec 0100).
 * - Todos >= 0: yMin = 0 e yMax > maxPct (folga ~15%, 4 a 6 marcações).
 * - Todos <= 0: yMax = 0 e yMin < minPct (espelho da regra acima).
 * - Positivos e negativos: um único passo bonito (1, 2, 2,5 ou 5 × 10^n), yMin = -negIntervals × step e
 *   yMax = posIntervals × step, com 4 a 8 marcações e o 0 como marcação exata.
 * - Todos zero ou inválidos: { yMin: 0, yMax: 1, ticks: [0, 0.25, 0.5, 0.75, 1] }.
 */
export function computeVsBtcYAxis(minPct: number, maxPct?: number): VsBtcYAxis {
  let lo: number;
  let hi: number;
  if (maxPct === undefined) {
    lo = 0;
    hi = minPct;
  } else {
    lo = minPct;
    hi = maxPct;
  }
  const max = finite(hi) && hi > 0 ? hi : 0;
  const min = finite(lo) && lo < 0 ? lo : 0;
  if (max === 0 && min === 0) return { yMin: 0, yMax: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
  if (min === 0) {
    const { yMax, step, intervals } = positiveScale(max);
    const ticks: number[] = [];
    for (let i = 0; i <= intervals; i++) ticks.push(i === intervals ? yMax : clean(i * step));
    return { yMin: 0, yMax, ticks };
  }
  if (max === 0) {
    const { yMax, step, intervals } = positiveScale(-min);
    const ticks: number[] = [];
    for (let i = intervals; i >= 0; i--) ticks.push(i === intervals ? clean(-yMax) : i === 0 ? 0 : clean(-i * step));
    return { yMin: clean(-yMax), yMax: 0, ticks };
  }
  // Misto: passo único para os dois lados.
  const posTarget = max * 1.15;
  const negTarget = -min * 1.15;
  const spanTarget = posTarget + negTarget;
  const exp = Math.floor(Math.log10(spanTarget / 5));
  let best: { step: number; pos: number; neg: number; score: number } | undefined;
  for (let e = exp - 2; e <= exp + 3; e++) {
    for (const m of NICE_MULTIPLIERS) {
      const step = clean(m * Math.pow(10, e));
      if (!(step > 0)) continue;
      let pos = Math.max(1, Math.ceil(clean(posTarget / step) - 1e-9));
      if (clean(pos * step) <= max) pos += 1;
      let neg = Math.max(1, Math.ceil(clean(negTarget / step) - 1e-9));
      if (clean(neg * step) <= -min) neg += 1;
      const count = pos + neg + 1;
      if (count < 4 || count > 8) continue;
      const slack = (clean(pos * step) - posTarget + clean(neg * step) - negTarget) / spanTarget;
      const score = Math.abs(count - 6) * 10 + slack;
      if (!best || score < best.score) best = { step, pos, neg, score };
    }
  }
  if (!best) {
    const step = clean(spanTarget / 5);
    let pos = Math.max(1, Math.ceil(clean(posTarget / step) - 1e-9));
    if (clean(pos * step) <= max) pos += 1;
    let neg = Math.max(1, Math.ceil(clean(negTarget / step) - 1e-9));
    if (clean(neg * step) <= -min) neg += 1;
    best = { step, pos, neg, score: 0 };
  }
  const { step, pos, neg } = best;
  const yMax = clean(pos * step);
  const yMin = clean(-neg * step);
  const ticks: number[] = [];
  for (let i = -neg; i <= pos; i++) ticks.push(i === pos ? yMax : i === -neg ? yMin : i === 0 ? 0 : clean(i * step));
  return { yMin, yMax, ticks };
}

/** Percentual junto da barra, no padrão da coluna "vs BTC": "+4.25%", "0.00%", "-1.30%" (com "*" quando sintético). Nunca "-0.00%". */
export function formatVsBtcBarPct(pct: number, synthetic = false): string {
  const rounded = Number(pct.toFixed(2));
  const zero = !Number.isFinite(rounded) || Math.abs(rounded) < 0.005;
  const s = zero ? '0.00' : Math.abs(pct).toFixed(2);
  const sign = zero ? '' : pct > 0 ? '+' : '-';
  return sign + s + '%' + (synthetic ? '*' : '');
}

/** Rótulo limpo de uma marcação do eixo Y: "-4%", "-2%", "0%", "2%", "0.5%", "1.5%". */
export function formatVsBtcAxisTick(tick: number): string {
  if (!finite(tick)) return '';
  let v = Number(tick.toFixed(6));
  if (v === 0) v = 0; // evita "-0"
  return v.toString() + '%';
}

/** Mensagem do estado vazio do gráfico. */
export function vsBtcChartEmptyMessage(loading: boolean): string {
  // Spec 0103: o gráfico só fica vazio quando nenhuma cripto do recorte tem variação vs BTC disponível.
  return loading ? 'Carregando…' : 'Nenhuma cripto com variação vs BTC disponível no momento';
}

/** Subtítulo do modal (spec 0103): "50 maiores por marketcap · 7 acima do BTC · 15m". */
export function vsBtcChartMeta(shownCount: number, positiveCount: number, timeframe: string): string {
  const shown = finite(shownCount) && shownCount > 0 ? Math.floor(shownCount) : 0;
  const pos = finite(positiveCount) && positiveCount > 0 ? Math.floor(positiveCount) : 0;
  const head = shown + ' maiores por marketcap · ' + pos + ' acima do BTC';
  return timeframe ? head + ' · ' + timeframe : head;
}

/** Classe modificadora da barra conforme o último extremo: azul para topo, laranja para fundo. */
export function vsBtcBarExtremeClass(lastExtreme?: ExtremeKind): string {
  if (lastExtreme === 'top') return 'vs-btc-bar--top';
  if (lastExtreme === 'bottom') return 'vs-btc-bar--bottom';
  return '';
}

/** Dica nativa da barra: "SOLUSDT · vs BTC +4.25% · Variação do dia +6.10% · Zona Z5". */
export function vsBtcBarTooltip(e: VsBtcBarEntry): string {
  const parts = [e.symbol];
  if (e.marketCapRank !== undefined) parts.push('Mcap #' + e.marketCapRank);
  parts.push('vs BTC ' + formatVsBtcBarPct(e.pct, e.synthetic));
  if (e.dailyChangePct !== undefined) {
    const d = e.dailyChangePct;
    parts.push('Variação do dia ' + (d > 0 ? '+' : '') + d.toFixed(2) + '%');
  }
  if (e.zone !== undefined) parts.push('Zona Z' + e.zone);
  if (e.lastExtreme === 'top') parts.push('Extremo Topo');
  else if (e.lastExtreme === 'bottom') parts.push('Extremo Fundo');
  // Spec 0104: estado de sinal ou de proximidade de sinal do nome no eixo X.
  if (e.signal === 'bull') parts.push('Sinal Compra (Touro)');
  else if (e.signal === 'bear') parts.push('Sinal Venda (Urso)');
  else if (e.labelOutline === 'blue') parts.push('A 1 pulo de sinal');
  else if (e.labelOutline === 'yellow') parts.push('3 zonas mais ativas vizinhas');
  return parts.join(' · ');
}
