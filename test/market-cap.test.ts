import { describe, it, expect, vi } from 'vitest';
import {
  CMC_LISTING_URL,
  CMC_USER_AGENT,
  fetchListing,
  loadMarketCaps,
  parseListing,
  pickCandidate,
  resolveMarketCaps,
} from '../app/marketcap/coinmarketcap';

// Resposta de exemplo no formato da CoinMarketCap (recortada).
const usd = (marketCap: number) => [{ name: 'USD', price: 1, marketCap }];
const sample = {
  data: {
    totalCount: '9',
    cryptoCurrencyList: [
      { id: 1, name: 'Bitcoin', symbol: 'BTC', cmcRank: 1, quotes: usd(889e9) },
      { id: 1027, name: 'Ethereum', symbol: 'ETH', cmcRank: 2, quotes: usd(168e9) },
      { id: 5176, name: 'Tether Gold', symbol: 'XAUt', cmcRank: 24, quotes: usd(5e9) },
      { id: 7083, name: 'Uniswap', symbol: 'UNI', cmcRank: 40, quotes: usd(4e9) },
      { id: 9999, name: 'Uni Clone', symbol: 'UNI', cmcRank: 900, quotes: usd(9e9) },
      { id: 8888, name: 'Uni Unranked', symbol: 'UNI', cmcRank: 0, quotes: usd(1e12) },
      { id: 777, name: 'Zero Cap', symbol: 'ZZZ', cmcRank: 500, quotes: usd(0) },
      { id: 'x', name: 'sem id numérico', symbol: 'BAD', quotes: usd(1) },
      { id: 5, name: 'sem quote USD', symbol: 'NOQ', cmcRank: 7, quotes: [{ name: 'BTC', marketCap: 3 }] },
    ],
  },
  status: { error_code: '0' },
};

const okResponse = (body: unknown, status = 200) => ({ status, json: async () => body }) as unknown as Response;
const silent = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

describe('parseListing', () => {
  it('interpreta a resposta de exemplo e descarta itens sem id numérico', () => {
    const items = parseListing(sample);
    expect(items).toHaveLength(8);
    expect(items[0]).toEqual({ id: 1, name: 'Bitcoin', symbol: 'BTC', cmcRank: 1, marketCap: 889e9 });
    expect(items.find((i) => i.symbol === 'BAD')).toBeUndefined();
  });
  it('rank zero ou ausente e marketcap zero ou fora de USD ficam sem valor', () => {
    const items = parseListing(sample);
    expect(items.find((i) => i.id === 8888)).toEqual({ id: 8888, name: 'Uni Unranked', symbol: 'UNI', marketCap: 1e12 });
    expect(items.find((i) => i.id === 777)?.marketCap).toBeUndefined();
    expect(items.find((i) => i.id === 5)?.marketCap).toBeUndefined();
  });
  it('lança erro quando o formato geral é inesperado', () => {
    expect(() => parseListing(null)).toThrow(/formato/);
    expect(() => parseListing({})).toThrow(/formato/);
    expect(() => parseListing({ data: { cryptoCurrencyList: 'x' } })).toThrow(/formato/);
  });
});

describe('resolução do símbolo', () => {
  const listing = parseListing(sample);

  it('resolve BTCUSDT e ETHUSDT pelo ativo base', () => {
    const r = resolveMarketCaps(['BTCUSDT', 'ETHUSDT'], listing);
    expect(r.marketCaps).toEqual({ BTCUSDT: 889e9, ETHUSDT: 168e9 });
    expect(r.unresolved).toEqual([]);
  });
  it('símbolo repetido: vale a moeda de menor cmcRank válido (rank 0 não vale)', () => {
    expect(resolveMarketCaps(['UNIUSDT'], listing).marketCaps).toEqual({ UNIUSDT: 4e9 });
  });
  it('compara o símbolo sem diferenciar maiúsculas (XAUT x XAUt)', () => {
    expect(resolveMarketCaps(['XAUTUSDT'], listing).marketCaps).toEqual({ XAUTUSDT: 5e9 });
  });
  it('sem nenhum rank válido, vale a de maior marketcap', () => {
    const c = pickCandidate([
      { id: 1, symbol: 'A', name: 'a', marketCap: 5 },
      { id: 2, symbol: 'A', name: 'b', marketCap: 50 },
    ]);
    expect(c?.id).toBe(2);
  });
  it('o ID fixado na configuração tem prioridade sobre o menor rank', () => {
    const r = resolveMarketCaps(['UNIUSDT'], listing, { UNI: 9999 });
    expect(r.marketCaps).toEqual({ UNIUSDT: 9e9 });
    expect(r.warnings).toEqual([]);
  });
  it('a chave do ID fixado não diferencia maiúsculas', () => {
    expect(resolveMarketCaps(['UNIUSDT'], listing, { uni: 9999 }).marketCaps).toEqual({ UNIUSDT: 9e9 });
  });
  it('ID fixado inexistente: avisa e volta para o menor rank', () => {
    const r = resolveMarketCaps(['UNIUSDT'], listing, { UNI: 123456 });
    expect(r.marketCaps).toEqual({ UNIUSDT: 4e9 });
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toMatch(/123456/);
  });
  it('paridade sem moeda, sem marketcap válido ou de cotação desconhecida vai para unresolved', () => {
    const r = resolveMarketCaps(['NAOEXISTEUSDT', 'ZZZUSDT', 'NOQUSDT', 'BTCEUR', 'BTCUSDT'], listing);
    expect(r.marketCaps).toEqual({ BTCUSDT: 889e9 });
    expect(r.unresolved).toEqual(['NAOEXISTEUSDT', 'ZZZUSDT', 'NOQUSDT', 'BTCEUR']);
  });
});

describe('fetchListing (sem rede)', () => {
  it('chama a URL da fonte com User-Agent de navegador e interpreta a resposta', async () => {
    const fetchFn = vi.fn(async () => okResponse(sample));
    const items = await fetchListing(fetchFn as unknown as typeof fetch);
    expect(items.length).toBe(8);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CMC_LISTING_URL);
    expect(CMC_LISTING_URL).toContain('limit=5000');
    expect((init.headers as Record<string, string>)['User-Agent']).toBe(CMC_USER_AGENT);
  });
  it('status diferente de 200 lança erro', async () => {
    const fetchFn = (async () => okResponse({}, 403)) as unknown as typeof fetch;
    await expect(fetchListing(fetchFn)).rejects.toThrow(/HTTP 403/);
  });
  it('estoura o tempo e aborta a requisição', async () => {
    const fetchFn = ((_u: string, init: RequestInit) =>
      new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted'))))) as unknown as typeof fetch;
    await expect(fetchListing(fetchFn, { timeoutMs: 20 })).rejects.toThrow(/tempo esgotado/);
  });
});

describe('loadMarketCaps: fallback', () => {
  it('sucesso: devolve os marketcaps e registra os sem valor', async () => {
    const log = silent();
    const fetchFn = (async () => okResponse(sample)) as unknown as typeof fetch;
    const caps = await loadMarketCaps(['BTCUSDT', 'ZZZUSDT'], undefined, fetchFn, log);
    expect(caps).toEqual({ BTCUSDT: 889e9 });
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('ZZZUSDT'));
    expect(log.error).not.toHaveBeenCalled();
  });
  it('falha de rede: devolve {} e registra o erro, sem lançar', async () => {
    const log = silent();
    const fetchFn = (async () => {
      throw new Error('ECONNRESET');
    }) as unknown as typeof fetch;
    await expect(loadMarketCaps(['BTCUSDT'], undefined, fetchFn, log)).resolves.toEqual({});
    expect(log.error).toHaveBeenCalledWith(expect.stringContaining('ECONNRESET'));
  });
  it('resposta fora do formato: devolve {} e registra o erro', async () => {
    const log = silent();
    const fetchFn = (async () => okResponse({ oops: true })) as unknown as typeof fetch;
    await expect(loadMarketCaps(['BTCUSDT'], undefined, fetchFn, log)).resolves.toEqual({});
    expect(log.error).toHaveBeenCalledTimes(1);
  });
  it('timeout: devolve {} e registra o erro', async () => {
    const log = silent();
    const fetchFn = ((_u: string, init: RequestInit) =>
      new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted'))))) as unknown as typeof fetch;
    await expect(loadMarketCaps(['BTCUSDT'], undefined, fetchFn, log, { timeoutMs: 10 })).resolves.toEqual({});
    expect(log.error).toHaveBeenCalledWith(expect.stringContaining('tempo esgotado'));
  });
});
