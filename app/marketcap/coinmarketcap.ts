/**
 * Marketcap das paridades via CoinMarketCap (processo main).
 *
 * Usa a API de dados do próprio site (sem chave, não documentada): uma única chamada devolve até 5000 moedas.
 * Busca, interpretação e resolução são funções puras/injetáveis, sem dependência do Electron, para serem testadas sem rede.
 */
import { splitUsdSymbol } from '../shared/btc-relative';
import type { MarketCaps } from '../shared/market-cap-sort';
import { cryptoLogoUrl, withoutMultiplierPrefix, type CryptoLogos } from '../shared/crypto-logos';
import type { Logger } from '../logging/logger';

export const CMC_LISTING_URL =
  'https://api.coinmarketcap.com/data-api/v3/cryptocurrency/listing?start=1&limit=5000&convert=USD&cryptoType=all&tagType=all&listingStatus=active';
export const CMC_TIMEOUT_MS = 15_000;
export const CMC_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

/** Moeda da listagem da CoinMarketCap, só com o que o app usa. */
export interface CmcListingItem {
  id: number;
  symbol: string;
  name: string;
  /** Posição na CoinMarketCap; só vale se for finito e maior que zero. */
  cmcRank?: number;
  /** Marketcap em USD (item de quotes[] com name = "USD"). */
  marketCap?: number;
}

/** Fixação opcional de IDs da CoinMarketCap por símbolo (config: marketCap.cmcIds). */
export type CmcIdOverrides = Readonly<Record<string, number>>;

export interface ResolveResult {
  marketCaps: MarketCaps;
  /** Paridades sem moeda ou sem marketcap válido. */
  unresolved: string[];
  warnings: string[];
}

const isPositive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Interpreta a resposta da API; lança Error se o formato geral não for o esperado. */
export function parseListing(json: unknown): CmcListingItem[] {
  const list = (json as { data?: { cryptoCurrencyList?: unknown } } | null | undefined)?.data?.cryptoCurrencyList;
  if (!Array.isArray(list)) throw new Error('resposta fora do formato esperado (data.cryptoCurrencyList ausente)');
  const items: CmcListingItem[] = [];
  for (const raw of list) {
    const r = raw as { id?: unknown; symbol?: unknown; name?: unknown; cmcRank?: unknown; quotes?: unknown } | null;
    if (!r || typeof r.id !== 'number' || typeof r.symbol !== 'string' || r.symbol === '') continue;
    const usd = Array.isArray(r.quotes) ? (r.quotes as { name?: unknown; marketCap?: unknown }[]).find((q) => q?.name === 'USD') : undefined;
    const item: CmcListingItem = { id: r.id, symbol: r.symbol, name: typeof r.name === 'string' ? r.name : r.symbol };
    if (isPositive(r.cmcRank)) item.cmcRank = r.cmcRank;
    if (usd && isPositive(usd.marketCap)) item.marketCap = usd.marketCap;
    items.push(item);
  }
  return items;
}

/** Faz a chamada única à CoinMarketCap com timeout. Lança Error em timeout, rede, status != 200 ou formato inesperado. */
export async function fetchListing(
  fetchFn: typeof fetch,
  options: { url?: string; timeoutMs?: number; userAgent?: string } = {},
): Promise<CmcListingItem[]> {
  const timeoutMs = options.timeoutMs ?? CMC_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(options.url ?? CMC_LISTING_URL, {
      headers: { 'User-Agent': options.userAgent ?? CMC_USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status !== 200) throw new Error('CoinMarketCap respondeu HTTP ' + res.status);
    return parseListing(await res.json());
  } catch (err) {
    if (controller.signal.aborted) throw new Error('tempo esgotado (' + timeoutMs / 1000 + ' s) ao buscar o marketcap');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Escolhe, entre moedas de mesmo símbolo, a de menor cmcRank válido; sem rank válido, a de maior marketcap. */
export function pickCandidate(candidates: readonly CmcListingItem[]): CmcListingItem | undefined {
  let best: CmcListingItem | undefined;
  for (const c of candidates) {
    if (!best) {
      best = c;
      continue;
    }
    const a = c.cmcRank;
    const b = best.cmcRank;
    if (a !== undefined && (b === undefined || a < b)) best = c;
    else if (a === undefined && b === undefined && (c.marketCap ?? 0) > (best.marketCap ?? 0)) best = c;
  }
  return best;
}

interface CoinChooser {
  /** Moeda pelo ID fixado ou pelo código exato. */
  exact(base: string, warnings?: string[]): CmcListingItem | undefined;
}

function coinChooser(listing: readonly CmcListingItem[], cmcIds: CmcIdOverrides): CoinChooser {
  const bySymbol = new Map<string, CmcListingItem[]>();
  const byId = new Map<number, CmcListingItem>();
  for (const item of listing) {
    const key = item.symbol.toUpperCase();
    const list = bySymbol.get(key);
    if (list) list.push(item);
    else bySymbol.set(key, [item]);
    byId.set(item.id, item);
  }
  const pinned = new Map<string, number>();
  for (const [k, v] of Object.entries(cmcIds)) pinned.set(k.trim().toUpperCase(), v);

  return {
    exact(base: string, warnings?: string[]): CmcListingItem | undefined {
      let chosen: CmcListingItem | undefined;
      const pinnedId = pinned.get(base);
      if (pinnedId !== undefined) {
        chosen = byId.get(pinnedId);
        if (!chosen) warnings?.push('ID ' + pinnedId + ' fixado para ' + base + ' não existe na CoinMarketCap; usando o menor rank');
      }
      chosen ??= pickCandidate(bySymbol.get(base) ?? []);
      return chosen;
    },
  };
}

/** Descobre o marketcap de cada paridade. IDs fixados na configuração têm prioridade sobre o menor rank. */
export function resolveMarketCaps(
  symbols: readonly string[],
  listing: readonly CmcListingItem[],
  cmcIds: CmcIdOverrides = {},
): ResolveResult {
  const chooser = coinChooser(listing, cmcIds);
  const marketCaps: MarketCaps = {};
  const unresolved: string[] = [];
  const warnings: string[] = [];
  for (const symbol of symbols) {
    const base = splitUsdSymbol(symbol)?.base.toUpperCase();
    if (!base) {
      unresolved.push(symbol);
      continue;
    }
    const chosen = chooser.exact(base, warnings);
    if (chosen && isPositive(chosen.marketCap)) marketCaps[symbol] = chosen.marketCap;
    else unresolved.push(symbol);
  }
  return { marketCaps, unresolved, warnings };
}

/**
 * Spec 0134: logo de cada paridade, pela mesma moeda usada no marketcap.
 * Sem correspondência exata, tenta remover o prefixo multiplicador somente para o logo (1000PEPE -> PEPE).
 */
export function resolveCryptoLogos(
  symbols: readonly string[],
  listing: readonly CmcListingItem[],
  cmcIds: CmcIdOverrides = {},
): CryptoLogos {
  const chooser = coinChooser(listing, cmcIds);
  const logos: CryptoLogos = {};
  for (const symbol of symbols) {
    const base = splitUsdSymbol(symbol)?.base.toUpperCase();
    if (!base) continue;
    let chosen = chooser.exact(base);
    if (!chosen) {
      const stripped = withoutMultiplierPrefix(base);
      if (stripped) chosen = chooser.exact(stripped);
    }
    if (chosen) {
      const url = cryptoLogoUrl(chosen.id);
      if (url) logos[symbol] = url;
    }
  }
  return logos;
}

export interface MarketData {
  marketCaps: MarketCaps;
  logos: CryptoLogos;
}

type LoadOptions = { url?: string; timeoutMs?: number };

/** Spec 0134: uma única busca da listagem para o marketcap e os logos. Nunca lança. */
export async function loadMarketData(
  symbols: readonly string[],
  cmcIds: CmcIdOverrides | undefined,
  fetchFn: typeof fetch,
  logger: Pick<Logger, 'info' | 'warn' | 'error'>,
  options: LoadOptions = {},
): Promise<MarketData> {
  try {
    const listing = await fetchListing(fetchFn, options);
    const { marketCaps, unresolved, warnings } = resolveMarketCaps(symbols, listing, cmcIds);
    const logos = resolveCryptoLogos(symbols, listing, cmcIds);
    for (const w of warnings) logger.warn('Marketcap: ' + w);
    if (unresolved.length > 0) logger.warn('Marketcap: sem valor para ' + unresolved.length + ' paridade(s): ' + unresolved.join(', '));
    logger.info('Marketcap: ' + Object.keys(marketCaps).length + '/' + symbols.length + ' paridades com valor (CoinMarketCap)');
    return { marketCaps, logos };
  } catch (err) {
    logger.error('Marketcap indisponível, a tabela segue na ordem atual: ' + (err instanceof Error ? err.message : String(err)));
    return { marketCaps: {}, logos: {} };
  }
}

/** Busca e resolve o marketcap das paridades. Nunca lança: em falha registra o erro e devolve {}. */
export async function loadMarketCaps(
  symbols: readonly string[],
  cmcIds: CmcIdOverrides | undefined,
  fetchFn: typeof fetch,
  logger: Pick<Logger, 'info' | 'warn' | 'error'>,
  options: LoadOptions = {},
): Promise<MarketCaps> {
  return (await loadMarketData(symbols, cmcIds, fetchFn, logger, options)).marketCaps;
}
