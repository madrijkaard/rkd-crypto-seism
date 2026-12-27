// Spec 0101: cor da barra pelo último extremo (azul = topo, laranja = fundo).
// Spec 0102: recorte das Top 50 criptos por marketcap antes do ranking por valorização positiva na coluna "vs BTC".
// Spec 0100: gráfico de barras dinâmico das criptos com maior valorização positiva na coluna "vs BTC".
import type { ExtremeKind, MonitorRow } from './monitor-types';
import { cryptoLabel } from './reservoir-layout.js';
import { marketCapOf, sortByMarketCap, type MarketCaps } from './market-cap-sort.js';

/** Spec 0102: tamanho do recorte das maiores criptos por marketcap consideradas no gráfico. */
export const VS_BTC_MARKETCAP_LIMIT = 50;
/** Quantidade máxima de criptos no universo do gráfico (igual ao recorte por marketcap). */
export const VS_BTC_TOP_LIMIT = VS_BTC_MARKETCAP_LIMIT;

export interface VsBtcBarEntry {
  symbol: string;
  /** Nome da cripto sem "USDT" (eixo X). */
  label: string;
  /** Variação do dia contra o BTC em % (> 0). */
  pct: number;
  /** true quando o valor foi calculado de forma sintética (marcado com "*"). */
  synthetic: boolean;
  dailyChangePct?: number;
  zone?: number;
  /** Último extremo da cripto (mesma origem da coluna "Extremo" da tabela principal). */
  lastExtreme?: ExtremeKind;
  /** Spec 0102: posição (1..50) da cripto no ranking por marketcap do snapshot completo. */
  marketCapRank?: number;
}

export interface VsBtcTopResult {
  entries: VsBtcBarEntry[];
  /** Quantas criptos do recorte das Top 50 por marketcap estão positivas contra o BTC. */
  positiveCount: number;
  /** Spec 0102: quantidade efetiva de criptos no recorte por marketcap (até 50). */
  universeCount: number;
}

export interface VsBtcYAxis {
  yMax: number;
  ticks: number[];
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Spec 0102: primeiro seleciona as `limit` (padrão 50) maiores criptos do snapshot por marketcap (mesma regra de
 * sortByMarketCap: maior para menor, sem marketcap válido no fim em ordem estável). Depois, somente dentro desse
 * recorte, mantém as criptos com maior btcChangePct > 0. Considera apenas status ok, exclui a referência BTC e
 * valores ausentes, não finitos, zero ou negativos. Criptos fora do recorte nunca aparecem, mesmo com btcChangePct alto.
 * Ordem: btcChangePct decrescente; empate por marketcap decrescente (sem marketcap válido por último) e depois symbol crescente.
 */
export function topVsBtcEntries(
  rows: readonly MonitorRow[],
  marketCaps?: Readonly<MarketCaps>,
  limit = VS_BTC_MARKETCAP_LIMIT,
): VsBtcTopResult {
  const caps = marketCaps ?? {};
  const max = Math.max(0, Math.floor(limit));
  const topByCap = sortByMarketCap(rows, caps).slice(0, max);
  const ranks = new Map<string, number>();
  topByCap.forEach((row, index) => {
    if (!ranks.has(row.symbol)) ranks.set(row.symbol, index + 1);
  });
  const eligible = topByCap.filter(
    (row) =>
      row.status === 'ok' &&
      row.btcChangeSource !== 'reference' &&
      finite(row.btcChangePct) &&
      row.btcChangePct > 0,
  );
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
    return e;
  });
  return { entries, positiveCount: entries.length, universeCount: topByCap.length };
}

/** Arredonda para evitar ruído de ponto flutuante (ex.: 0.30000000000000004). */
const clean = (v: number): number => Number(v.toPrecision(12));

const NICE_MULTIPLIERS = [1, 2, 2.5, 5, 10];

/**
 * Escala proporcional do eixo Y: de 0 até yMax, com folga de ~15% acima de maxPct (para o valor no topo da
 * barra mais alta nunca ser cortado), arredondada para um passo "bonito" (1, 2, 2,5 ou 5 × 10^n) que gera
 * de 4 a 6 marcações. Sempre yMax > maxPct quando maxPct > 0; ticks[0] === 0 e o último tick é yMax.
 */
export function computeVsBtcYAxis(maxPct: number): VsBtcYAxis {
  const max = finite(maxPct) && maxPct > 0 ? maxPct : 0;
  if (max === 0) return { yMax: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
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
      // Prefere 5 marcações e, em seguida, a menor folga acima do alvo.
      const score = Math.abs(count - 5) * 10 + (yMax - target) / target;
      if (!best || score < best.score) best = { yMax, step, intervals, score };
    }
  }
  if (!best) {
    // Salvaguarda: passo igual a um quarto do alvo arredondado para cima.
    const step = clean(target / 4);
    best = { yMax: clean(step * 4), step, intervals: 4, score: 0 };
    if (best.yMax <= max) best.yMax = clean(max * 1.15);
  }
  const ticks: number[] = [];
  for (let i = 0; i <= best.intervals; i++) ticks.push(i === best.intervals ? best.yMax : clean(i * best.step));
  return { yMax: best.yMax, ticks };
}

/** Percentual no topo da barra, no padrão da coluna "vs BTC": "+4.25%" ou "+4.25%*". */
export function formatVsBtcBarPct(pct: number, synthetic = false): string {
  const s = pct.toFixed(2);
  return (pct > 0 ? '+' + s : s) + '%' + (synthetic ? '*' : '');
}

/** Rótulo limpo de uma marcação do eixo Y: "0%", "2%", "0.5%", "1.5%". */
export function formatVsBtcAxisTick(tick: number): string {
  if (!finite(tick)) return '';
  const s = Number(tick.toFixed(6)).toString();
  return s + '%';
}

/** Mensagem do estado vazio do gráfico. */
export function vsBtcChartEmptyMessage(loading: boolean): string {
  return loading ? 'Carregando…' : 'Nenhuma das Top 50 por marketcap valorizando acima do BTC no momento';
}

/** Subtítulo do modal: "28 das Top 50 por marketcap acima do BTC · 15m" (universeCount < 50 quando o snapshot tem menos criptos). */
export function vsBtcChartMeta(positiveCount: number, universeCount: number, timeframe: string): string {
  const head = positiveCount + ' das Top ' + universeCount + ' por marketcap acima do BTC';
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
  return parts.join(' · ');
}
