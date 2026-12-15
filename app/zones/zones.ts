import type { Candle } from '../candles/candle';

/** Resultado do modelo de zonas (indicador "Movement Exhaustion Model in Candlesticks"). */
export interface ZoneAnalysis {
  lookback: number;
  priceMax: number;
  priceMin: number;
  /** Índices no estilo Pine: 0 = candle mais recente (aberto), lookback-1 = mais antigo. */
  idxMax: number;
  idxMin: number;
  /** idxMax < idxMin (empate conta como fundo). */
  lastWasTop: boolean;
  /** lastWasTop ? idxMax : idxMin. */
  candlesSinceLastLimit: number;
  /** 9 limites crescentes: [priceMin, z1..z7, priceMax]. */
  limits: number[];
  currentClose: number;
  /** Zona do preço atual (1..8; -1 se fora do intervalo). */
  currentZone: number;
  /** Zonas percorridas do candle do extremo (inclusive) até o atual, sem repetições seguidas nem -1. */
  path: number[];
}

/**
 * Limites das 8 zonas, calculados exatamente como no Pine Script (médias sucessivas no log),
 * o que dá 7 linhas igualmente espaçadas no logaritmo do preço (1/8 .. 7/8). Extremos são os preços originais.
 */
export function zoneLimits(priceMin: number, priceMax: number): number[] {
  const logMin = Math.log(priceMin);
  const logMax = Math.log(priceMax);
  const logMiddle = (logMin + logMax) / 2;
  const logMidMin = (logMin + logMiddle) / 2;
  const logMidMax = (logMax + logMiddle) / 2;
  const logMidMinInner = (logMidMin + logMiddle) / 2;
  const logMidMaxInner = (logMidMax + logMiddle) / 2;
  const logBelowMin = (logMin + logMidMin) / 2;
  const logAboveMax = (logMax + logMidMax) / 2;
  return [
    priceMin,
    Math.exp(logBelowMin), // priceZone1 (1/8)
    Math.exp(logMidMin), // priceZone2 (2/8)
    Math.exp(logMidMinInner), // priceZone3 (3/8)
    Math.exp(logMiddle), // priceZone4 (4/8)
    Math.exp(logMidMaxInner), // priceZone5 (5/8)
    Math.exp(logMidMax), // priceZone6 (6/8)
    Math.exp(logAboveMax), // priceZone7 (7/8)
    priceMax,
  ];
}

/** getZone do Pine: primeira z com limites[z] <= preço <= limites[z+1] => z+1; senão -1. */
export function getZone(price: number, limits: readonly number[]): number {
  for (let z = 0; z <= 7; z++) {
    if (price >= limits[z] && price <= limits[z + 1]) return z + 1;
  }
  return -1;
}

/** Percentual "candles desde o extremo": do candle do extremo (inclusive) até o atual, sobre candleCount (= 100%). */
export function sinceExtremePercent(candlesSinceLastLimit: number, candleCount: number): number {
  return ((candlesSinceLastLimit + 1) / candleCount) * 100;
}

/** Remove -1 e repetições seguidas, mantendo a ordem. */
export function dedupePath(zonesOldestFirst: readonly number[]): number[] {
  const out: number[] = [];
  for (const z of zonesOldestFirst) {
    if (z === -1) continue;
    if (out.length === 0 || out[out.length - 1] !== z) out.push(z);
  }
  return out;
}

/**
 * Calcula as zonas sobre os candles (ordem cronológica, o último é o candle em aberto).
 * lookback = min(candleCount, candles.length): usa a janela inteira mantida na sessão.
 */
export function analyzeZones(candles: readonly Candle[], candleCount = candles.length): ZoneAnalysis | undefined {
  const lookback = Math.min(candleCount, candles.length);
  if (lookback <= 0) return undefined;
  // bar(i) no estilo Pine: i = 0 é o mais recente.
  const bar = (i: number) => candles[candles.length - 1 - i];

  let priceMax = -Infinity;
  let priceMin = Infinity;
  for (let i = 0; i < lookback; i++) {
    const c = bar(i);
    if (c.high > priceMax) priceMax = c.high;
    if (c.low < priceMin) priceMin = c.low;
  }
  if (!(priceMin > 0) || !Number.isFinite(priceMax)) return undefined;

  // Igual ao Pine: a atribuição sobrescreve, então no empate fica a ocorrência mais antiga (maior i).
  let idxMax = -1;
  let idxMin = -1;
  for (let i = 0; i < lookback; i++) {
    if (bar(i).high === priceMax) idxMax = i;
    if (bar(i).low === priceMin) idxMin = i;
  }

  const lastWasTop = idxMax < idxMin;
  const candlesSinceLastLimit = lastWasTop ? idxMax : idxMin;
  const limits = zoneLimits(priceMin, priceMax);
  const currentClose = bar(0).close;
  const currentZone = getZone(currentClose, limits);

  const total = Math.min(candlesSinceLastLimit + 1, lookback);
  const zonesOldestFirst: number[] = [];
  for (let i = total - 1; i >= 0; i--) zonesOldestFirst.push(getZone(bar(i).close, limits));

  return {
    lookback,
    priceMax,
    priceMin,
    idxMax,
    idxMin,
    lastWasTop,
    candlesSinceLastLimit,
    limits,
    currentClose,
    currentZone,
    path: dedupePath(zonesOldestFirst),
  };
}
