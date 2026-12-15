/** Tipos trocados entre o processo principal e a tela (somente tipos, sem código). */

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
}
