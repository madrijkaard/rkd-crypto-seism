import type { Candle } from '../../candles/candle';
import { CandleSource, CandleSourceError } from '../../candles/candle-source';

export const BINANCE_DEFAULT_BASE_URL = 'https://api.binance.com';

export const BINANCE_TIMEFRAMES = [
  '1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M',
] as const;

export const BINANCE_MAX_KLINES = 1000;

export type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface BinanceOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
  now?: () => number;
  timeoutMs?: number;
}

/** Converte um item da resposta de /api/v3/klines para o modelo Candle. */
export function mapBinanceKline(item: unknown, now: number): Candle {
  if (!Array.isArray(item) || item.length < 7) {
    throw new CandleSourceError('invalid_response', 'Binance: item de kline com formato inesperado.');
  }
  const openTime = Number(item[0]);
  const closeTime = Number(item[6]);
  const open = Number(item[1]);
  const high = Number(item[2]);
  const low = Number(item[3]);
  const close = Number(item[4]);
  if (![openTime, closeTime, open, high, low, close].every((v) => Number.isFinite(v))) {
    throw new CandleSourceError('invalid_response', 'Binance: kline com valores não numéricos.');
  }
  return { openTime, closeTime, open, high, low, close, isClosed: closeTime < now };
}

export function mapBinanceKlines(payload: unknown, now: number): Candle[] {
  if (!Array.isArray(payload)) {
    throw new CandleSourceError('invalid_response', 'Binance: resposta não é uma lista de klines.');
  }
  return payload.map((item) => mapBinanceKline(item, now)).sort((a, b) => a.openTime - b.openTime);
}

export class BinanceCandleSource implements CandleSource {
  readonly exchange = 'binance';
  private readonly baseUrl: string;
  private readonly fetchFn: FetchLike;
  private readonly now: () => number;
  private readonly timeoutMs: number;

  constructor(options: BinanceOptions = {}) {
    this.baseUrl = (options.baseUrl ?? BINANCE_DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.fetchFn = options.fetchFn ?? ((url, init) => fetch(url, init));
    this.now = options.now ?? (() => Date.now());
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  supportedTimeframes(): readonly string[] {
    return BINANCE_TIMEFRAMES;
  }

  maxCandlesPerRequest(): number {
    return BINANCE_MAX_KLINES;
  }

  buildUrl(symbol: string, timeframe: string, limit: number): string {
    const params = new URLSearchParams({ symbol, interval: timeframe, limit: String(limit) });
    return `${this.baseUrl}/api/v3/klines?${params.toString()}`;
  }

  async fetchLatest(symbol: string, timeframe: string, limit: number, signal?: AbortSignal): Promise<Candle[]> {
    if (!this.supportedTimeframes().includes(timeframe)) {
      throw new CandleSourceError('invalid_response', `Binance: período gráfico "${timeframe}" não suportado.`);
    }
    const url = this.buildUrl(symbol, timeframe, limit);
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await this.fetchFn(url, { signal: combined });
    } catch (err) {
      if (signal?.aborted) {
        throw new CandleSourceError('aborted', 'Binance: requisição cancelada (encerramento da aplicação).', { cause: err });
      }
      if (timeout.aborted) {
        throw new CandleSourceError('network', `Binance: tempo esgotado após ${this.timeoutMs} ms ao chamar ${url}.`, { cause: err });
      }
      const cause = (err as { cause?: { message?: string; code?: string } })?.cause;
      const detail = cause?.code ?? cause?.message ?? (err as Error)?.message ?? String(err);
      throw new CandleSourceError('network', `Binance: falha de rede ao chamar ${url} (${detail}).`, { cause: err });
    }

    const body = await response.text().catch(() => '');
    if (!response.ok) {
      const retryAfterHeader = response.headers.get('retry-after');
      const retryAfterSeconds = retryAfterHeader && Number.isFinite(Number(retryAfterHeader)) ? Number(retryAfterHeader) : undefined;
      const suffix = retryAfterSeconds !== undefined ? ` Tentar de novo após ${retryAfterSeconds} s.` : '';
      const apiMsg = body ? ` Resposta: ${body.slice(0, 200)}` : '';
      if (response.status === 429) {
        throw new CandleSourceError('rate_limit', `Binance: limite de requisições excedido (HTTP 429).${suffix}`, { status: 429, retryAfterSeconds });
      }
      if (response.status === 418) {
        throw new CandleSourceError('banned', `Binance: IP bloqueado por excesso de requisições (HTTP 418).${suffix}`, { status: 418, retryAfterSeconds });
      }
      throw new CandleSourceError('http', `Binance: resposta HTTP ${response.status}.${apiMsg}`, { status: response.status });
    }

    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch (err) {
      throw new CandleSourceError('invalid_response', 'Binance: resposta não é JSON válido.', { cause: err });
    }
    return mapBinanceKlines(payload, this.now());
  }
}
