import type { BtcPanoramaSnapshot } from './btc-panorama';
/** Tipos trocados entre o processo principal e a tela (somente tipos, sem código). */

import type { BtcChangeSource } from './btc-relative';
import type { TakerFlow } from './taker-flow';

export type RowStatus = 'loading' | 'ok' | 'unavailable' | 'error';
export type ExtremeKind = 'top' | 'bottom';

export interface MonitorRow {
  symbol: string;
  status: RowStatus;
  /** Mensagem de erro/indisponibilidade, quando houver. */
  message?: string;
  /** Preço atual (fechamento do candle em aberto). */
  price?: number;
  /** Variação do dia em %, desde a abertura do candle diário. */
  dailyChangePct?: number;
  /**
   * Variação do dia contra o BTC em %. > 0 = valorizou mais que o BTC no dia.
   * Vem do par real (ex.: ETHBTC) ou é calculada a partir de XXXUSDT/BTCUSDT.
   */
  btcChangePct?: number;
  /** Origem de btcChangePct: par real, cálculo sintético ou a própria referência (BTC, sem valor). */
  btcChangeSource?: BtcChangeSource;
  /** Par real contra o BTC usado no valor (ex.: "ETHBTC"), quando btcChangeSource = 'pair'. */
  btcPair?: string;
  /** Zona atual (1..8). */
  zone?: number;
  lastExtreme?: ExtremeKind;
  /** Índice do candle do último extremo (0 = candle atual). */
  candlesSinceExtreme?: number;
  /** (candlesSinceExtreme + 1) / candleCount * 100. */
  sinceExtremePct?: number;
  /** Zonas percorridas desde o último extremo (sem repetições seguidas). */
  path?: number[];
  /** Limites das 8 zonas (9 preços, crescentes). */
  limits?: number[];
  /** Quantos candles a janela tem. */
  windowSize?: number;
  /** Soma, em pontos de preço, do corpo dos candles que caiu em cada zona (Z1..Z8). */
  zoneActivity?: number[];
  /** 3 zonas mais ativas (1..8), da maior para a menor atividade. */
  mostActiveZones?: number[];
  /** 2 zonas menos ativas (1..8), da menor para a maior atividade. */
  leastActiveZones?: number[];
  /** Spec 0129: volumes do candle em formação, em moeda de cotação. */
  takerFlow?: TakerFlow;
}

export interface MonitorProgress {
  done: number;
  total: number;
}

export interface MonitorSnapshot {
  timeframe: string;
  timeframes: string[];
  candleCount: number;
  pollIntervalSeconds: number;
  /** true durante a carga inicial (ou recarga após troca de tempo gráfico). */
  loading: boolean;
  progress: MonitorProgress;
  rows: MonitorRow[];
  /** Horário (ms) do último ciclo de atualização concluído. */
  lastCycleAt?: number;
  /** Pausa por limite de requisições em vigor até este horário (ms), se houver. */
  pausedUntil?: number;
  /** Spec 0127: estado do panorama do BTCUSDT por tempo gráfico. */
  btcPanorama?: BtcPanoramaSnapshot;
}
