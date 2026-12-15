import type { Candle } from './candle';

/** Interface comum de qualquer fonte de candles (uma por exchange). */
export interface CandleSource {
  /** Identificador da exchange (ex.: "binance"). */
  readonly exchange: string;
  /** Devolve os `limit` candles mais recentes, em ordem cronológica crescente. */
  fetchLatest(symbol: string, timeframe: string, limit: number, signal?: AbortSignal): Promise<Candle[]>;
  /** Períodos gráficos aceitos pela exchange. */
  supportedTimeframes(): readonly string[];
  /** Máximo de candles que a exchange devolve numa única requisição. */
  maxCandlesPerRequest(): number;
}

export type CandleSourceErrorKind = 'network' | 'http' | 'rate_limit' | 'banned' | 'invalid_response' | 'aborted';

/** Erro claro devolvido por um adaptador; nunca derruba a aplicação sozinho. */
export class CandleSourceError extends Error {
  readonly kind: CandleSourceErrorKind;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  constructor(kind: CandleSourceErrorKind, message: string, opts: { status?: number; retryAfterSeconds?: number; cause?: unknown } = {}) {
    super(message, opts.cause !== undefined ? { cause: opts.cause } : undefined);
    this.name = 'CandleSourceError';
    this.kind = kind;
    this.status = opts.status;
    this.retryAfterSeconds = opts.retryAfterSeconds;
  }
}
