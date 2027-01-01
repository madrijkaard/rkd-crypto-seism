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

/** Spec 0129: volume decimal não negativo, recebido como número ou texto decimal não vazio. */
function parseVolume(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  if (typeof value === 'string' && !/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) return undefined;
  const n = Number(typeof value === 'string' ? value.trim() : value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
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
  const candle: Candle = { openTime, closeTime, open, high, low, close, isClosed: closeTime < now };
  // Spec 0129: volumes em moeda de cotação. Ausentes ou inválidos não invalidam os preços.
  if (item.length > 10) {
    const quoteVolume = parseVolume(item[7]);
    const takerBuyQuoteVolume = parseVolume(item[10]);
    if (quoteVolume !== undefined && takerBuyQuoteVolume !== undefined && takerBuyQuoteVolume <= quoteVolume) {
      candle.quoteVolume = quoteVolume;
      candle.takerBuyQuoteVolume = takerBuyQuoteVolume;
    }
  }
  return candle;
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

  buildUrl(symbol: string, timeframe: string, limit: number, extra: Record<string, string> = {}): string {
    const params = new URLSearchParams({ symbol, interval: timeframe, limit: String(limit), ...extra });
    return `${this.baseUrl}/api/v3/klines?${params.toString()}`;
  }

  async fetchLatest(symbol: string, timeframe: string, limit: number, signal?: AbortSignal): Promise<Candle[]> {
    if (!this.supportedTimeframes().includes(timeframe)) {
      throw new CandleSourceError('invalid_response', `Binance: período gráfico "${timeframe}" não suportado.`);
    }
    const payload = await this.getJson(this.buildUrl(symbol, timeframe, limit), signal);
    return mapBinanceKlines(payload, this.now());
  }

  /** Candle diário atual. A Binance aceita timeZone em klines (padrão 0 = UTC): o dia começa às 00:00 do fuso. Peso 2. */
  async fetchDailyCandle(symbol: string, timeZone: string, signal?: AbortSignal): Promise<Candle> {
    const extra: Record<string, string> = timeZone === '0' ? {} : { timeZone };
    const payload = await this.getJson(this.buildUrl(symbol, '1d', 1, extra), signal);
    const list = mapBinanceKlines(payload, this.now());
    if (list.length === 0) throw new CandleSourceError('invalid_response', `Binance: nenhum candle diário para ${symbol}.`);
    return list[list.length - 1];
  }

  /** Paridades em negociação no mercado à vista (GET /api/v3/exchangeInfo, peso 20). */
  async listTradableSymbols(signal?: AbortSignal): Promise<Set<string>> {
    const url = `${this.baseUrl}/api/v3/exchangeInfo?permissions=SPOT&symbolStatus=TRADING&showPermissionSets=false`;
    const payload = (await this.getJson(url, signal, 60_000)) as { symbols?: { symbol?: unknown; status?: unknown }[] };
    if (!payload || !Array.isArray(payload.symbols)) {
      throw new CandleSourceError('invalid_response', 'Binance: exchangeInfo sem a lista de paridades.');
    }
    const out = new Set<string>();
    for (const s of payload.symbols) {
      if (typeof s.symbol === 'string' && (s.status === undefined || s.status === 'TRADING')) out.add(s.symbol);
    }
    return out;
  }

  /**
   * Preço atual de várias paridades numa só requisição: GET /api/v3/ticker/price?symbols=[...]
   * (peso 4, independente da quantidade). Paridades sem preço válido ficam fora do resultado.
   */
  async fetchPrices(symbols: readonly string[], signal?: AbortSignal): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (symbols.length === 0) return out;
    const params = new URLSearchParams({ symbols: JSON.stringify([...symbols]) });
    const payload = await this.getJson(this.baseUrl + '/api/v3/ticker/price?' + params.toString(), signal);
    if (!Array.isArray(payload)) {
      throw new CandleSourceError('invalid_response', 'Binance: resposta de ticker/price não é uma lista.');
    }
    for (const item of payload as { symbol?: unknown; price?: unknown }[]) {
      const price = Number(item?.price);
      if (typeof item?.symbol === 'string' && Number.isFinite(price) && price > 0) out.set(item.symbol, price);
    }
    return out;
  }

  /** GET com tempo limite, cancelamento e tradução de erros HTTP para CandleSourceError. */
  private async getJson(url: string, signal?: AbortSignal, timeoutMs = this.timeoutMs): Promise<unknown> {
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await this.fetchFn(url, { signal: combined });
    } catch (err) {
      if (signal?.aborted) {
        throw new CandleSourceError('aborted', 'Binance: requisição cancelada (encerramento da aplicação).', { cause: err });
      }
      if (timeout.aborted) {
        throw new CandleSourceError('network', `Binance: tempo esgotado após ${timeoutMs} ms ao chamar ${url}.`, { cause: err });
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
      if (response.status === 400 && isInvalidSymbolBody(body)) {
        throw new CandleSourceError('invalid_symbol', `Binance: paridade inexistente (HTTP 400, código -1121).${apiMsg}`, { status: 400 });
      }
      throw new CandleSourceError('http', `Binance: resposta HTTP ${response.status}.${apiMsg}`, { status: response.status });
    }

    try {
      return JSON.parse(body);
    } catch (err) {
      throw new CandleSourceError('invalid_response', 'Binance: resposta não é JSON válido.', { cause: err });
    }
  }
}

/** Corpo de erro da Binance para paridade inexistente: {"code":-1121,"msg":"Invalid symbol."}. */
function isInvalidSymbolBody(body: string): boolean {
  try {
    return (JSON.parse(body) as { code?: unknown })?.code === -1121;
  } catch {
    return false;
  }
}
