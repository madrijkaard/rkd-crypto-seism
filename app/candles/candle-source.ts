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
  /**
   * Opcional. Candle diário atual (o dia corrente, ainda aberto) no fuso indicado
   * (formato "0", "-3", "+05:30"). Usado na variação do dia.
   */
  fetchDailyCandle?(symbol: string, timeZone: string, signal?: AbortSignal): Promise<Candle>;
  /** Opcional. Conjunto de paridades em negociação no mercado à vista. */
  listTradableSymbols?(signal?: AbortSignal): Promise<Set<string>>;
  /**
   * Opcional. Preço atual de várias paridades numa única requisição (símbolo → preço).
   * Usado na variação do dia contra o BTC dos pares reais (ex.: ETHBTC).
   */
  fetchPrices?(symbols: readonly string[], signal?: AbortSignal): Promise<Map<string, number>>;
}

export type CandleSourceErrorKind = 'network' | 'http' | 'rate_limit' | 'banned' | 'invalid_response' | 'invalid_symbol' | 'aborted';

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
