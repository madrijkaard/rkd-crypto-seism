import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import * as vm from 'node:vm';
import { CMC_LISTING_URL, loadMarketCaps, loadMarketData, resolveCryptoLogos, resolveMarketCaps, type CmcListingItem } from '../app/marketcap/coinmarketcap';
import { cryptoLogoInitial, cryptoLogoUrl, withoutMultiplierPrefix } from '../app/shared/crypto-logos';

// Spec 0134: logos das criptomoedas na coluna "Par" da tabela principal.

const listing: CmcListingItem[] = [
  { id: 1, symbol: 'BTC', name: 'Bitcoin', cmcRank: 1, marketCap: 889e9 },
  { id: 1027, symbol: 'ETH', name: 'Ethereum', cmcRank: 2, marketCap: 168e9 },
  { id: 5176, symbol: 'XAUt', name: 'Tether Gold', cmcRank: 25, marketCap: 5e9 },
  { id: 8104, symbol: '1INCH', name: '1inch', cmcRank: 150, marketCap: 4e8 },
  { id: 999, symbol: 'INCH', name: 'Outro', cmcRank: 900, marketCap: 1e6 },
  { id: 7083, symbol: 'UNI', name: 'Uniswap', cmcRank: 40, marketCap: 4e9 },
  { id: 9999, symbol: 'UNI', name: 'Uni Clone', cmcRank: 900, marketCap: 9e9 },
  { id: 24478, symbol: 'PEPE', name: 'Pepe', cmcRank: 30, marketCap: 8e9 },
  { id: 30000, symbol: '1000SATS', name: 'Exato', cmcRank: 300, marketCap: 1e7 },
  { id: 30001, symbol: 'SATS', name: 'SATS', cmcRank: 301, marketCap: 1e7 },
  { id: 777, symbol: 'ZZZ', name: 'Sem marketcap', cmcRank: 500 },
  { id: 0, symbol: 'BAD', name: 'ID inválido', cmcRank: 600, marketCap: 1 },
];
const url = (id: number) => 'https://s2.coinmarketcap.com/static/img/coins/64x64/' + id + '.png';
const logger = { info: () => {}, warn: () => {}, error: () => {} };

function fakeFetch(ok = true) {
  const json = {
    data: {
      cryptoCurrencyList: listing.map((c) => ({
        id: c.id, symbol: c.symbol, name: c.name, cmcRank: c.cmcRank,
        quotes: [{ name: 'USD', marketCap: c.marketCap ?? 0 }],
      })),
    },
  };
  return vi.fn(async (_input: string | URL | Request) => ({ status: ok ? 200 : 500, json: async () => json }) as unknown as Response);
}

describe('spec 0134: resolução e busca dos logos', () => {
  it('monta a URL pública a partir do ID da CoinMarketCap', () => {
    expect(resolveCryptoLogos(['BTCUSDT'], listing)).toEqual({ BTCUSDT: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1.png' });
  });

  it('usa a mesma moeda do marketcap para símbolos repetidos e IDs fixados', () => {
    expect(resolveCryptoLogos(['UNIUSDT'], listing).UNIUSDT).toBe(url(7083));
    expect(resolveCryptoLogos(['UNIUSDT'], listing, { UNI: 9999 }).UNIUSDT).toBe(url(9999));
    expect(resolveCryptoLogos(['UNIUSDT'], listing, { UNI: 123456 }).UNIUSDT).toBe(url(7083));
  });

  it('resolve XAUT, códigos com números e outras cotações', () => {
    expect(resolveCryptoLogos(['XAUTUSDT', '1INCHUSDT', 'ETHUSDC', 'BTCFDUSD'], listing)).toEqual({
      XAUTUSDT: url(5176), '1INCHUSDT': url(8104), ETHUSDC: url(1027), BTCFDUSD: url(1),
    });
  });

  it('remove o prefixo multiplicador somente para o logo e prioriza a correspondência exata', () => {
    const symbols = ['1000PEPEUSDT', '1000SATSUSDT', '1MPEPEUSDT', '1000000PEPEUSDT', '1000NOPEUSDT'];
    expect(resolveCryptoLogos(symbols, listing)).toEqual({
      '1000PEPEUSDT': url(24478), '1000SATSUSDT': url(30000), '1MPEPEUSDT': url(24478), '1000000PEPEUSDT': url(24478),
    });
    expect(resolveMarketCaps(symbols, listing).unresolved).toContain('1000PEPEUSDT');
    expect(withoutMultiplierPrefix('1INCH')).toBeUndefined();
    expect(withoutMultiplierPrefix('BANANAS31')).toBeUndefined();
  });

  it('não gera logo para paridade desconhecida ou ID inválido', () => {
    expect(resolveCryptoLogos(['NOPEUSDT', 'BTCETH', 'BADUSDT'], listing)).toEqual({});
    for (const id of [0, -1, 1.5, NaN, Infinity]) expect(cryptoLogoUrl(id)).toBeUndefined();
  });

  it('mostra o logo de moeda identificada sem marketcap válido', () => {
    expect(resolveCryptoLogos(['ZZZUSDT'], listing)).toEqual({ ZZZUSDT: url(777) });
    expect(resolveMarketCaps(['ZZZUSDT'], listing)).toMatchObject({ marketCaps: {}, unresolved: ['ZZZUSDT'] });
  });

  it('obtém marketcap e logos com uma única chamada', async () => {
    const f = fakeFetch();
    const data = await loadMarketData(['BTCUSDT', 'ETHUSDT'], undefined, f as unknown as typeof fetch, logger);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe(CMC_LISTING_URL);
    expect(data).toEqual({ marketCaps: { BTCUSDT: 889e9, ETHUSDT: 168e9 }, logos: { BTCUSDT: url(1), ETHUSDT: url(1027) } });
    await expect(loadMarketCaps(['BTCUSDT'], undefined, fakeFetch() as unknown as typeof fetch, logger)).resolves.toEqual({ BTCUSDT: 889e9 });
  });

  it('devolve objetos vazios quando a busca falha', async () => {
    await expect(loadMarketData(['BTCUSDT'], undefined, fakeFetch(false) as unknown as typeof fetch, logger)).resolves.toEqual({ marketCaps: {}, logos: {} });
    const network = vi.fn(async () => { throw new Error('sem rede'); });
    await expect(loadMarketData(['BTCUSDT'], undefined, network as unknown as typeof fetch, logger)).resolves.toEqual({ marketCaps: {}, logos: {} });
  });

  it('usa a primeira letra como inicial do substituto', () => {
    expect(cryptoLogoInitial('BTCUSDT')).toBe('B');
    expect(cryptoLogoInitial('1000PEPEUSDT')).toBe('P');
    expect(cryptoLogoInitial('XAUTUSDT')).toBe('X');
    expect(cryptoLogoInitial('123')).toBe('1');
  });
});

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

class FakeElement {
  className = '';
  textContent = '';
  dataset: Record<string, string> = {};
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  attrs: Record<string, string> = {};
  listeners: Record<string, () => void> = {};
  src = '';
  width = 0;
  height = 0;
  alt = '';
  append(...items: FakeElement[]) {
    for (const item of items) { item.parentElement = this; this.children.push(item); }
  }
  prepend(item: FakeElement) { item.parentElement = this; this.children.unshift(item); }
  get firstElementChild() { return this.children[0] ?? null; }
  get classList() { return { contains: (c: string) => this.className.split(' ').includes(c) }; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(k: string, fn: () => void) { this.listeners[k] = fn; }
  replaceWith(item: FakeElement) {
    const parent = this.parentElement!;
    parent.children[parent.children.indexOf(this)] = item;
    item.parentElement = parent;
    this.parentElement = null;
  }
}
class FakeImage extends FakeElement {}

describe('spec 0134: exibição na tabela principal', () => {
  function harness() {
    const start = renderer.indexOf('function createPairLogoFallback');
    const end = renderer.indexOf('function setText(', start);
    const code = ts.transpileModule(renderer.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const context: Record<string, any> = {
      cryptoLogoInitial,
      cryptoLogos: { BTCUSDT: url(1), ETHUSDT: url(1027) },
      failedCryptoLogos: new Set<string>(),
      HTMLImageElement: FakeImage,
      document: { createElement: (tag: string) => (tag === 'img' ? new FakeImage() : new FakeElement()) },
    };
    vm.createContext(context);
    vm.runInContext(code, context);
    const view = (symbol: string) => {
      const pairLabel = new FakeElement();
      const codeEl = new FakeElement();
      codeEl.className = 'pair-code';
      codeEl.textContent = symbol;
      pairLabel.append(context.createPairLogoFallback(symbol), codeEl);
      return { pairLabel };
    };
    return { context, view };
  }

  it('coloca o logo de 20 px imediatamente antes do código e reutiliza a imagem', () => {
    const { context, view } = harness();
    const v = view('BTCUSDT');
    context.renderPairLogo(v, 'BTCUSDT');
    const img = v.pairLabel.children[0];
    expect(img).toBeInstanceOf(FakeImage);
    expect([img.width, img.height, img.alt, img.src]).toEqual([20, 20, '', url(1)]);
    expect(v.pairLabel.children[1].textContent).toBe('BTCUSDT');
    context.renderPairLogo(v, 'BTCUSDT');
    expect(v.pairLabel.children[0]).toBe(img);
  });

  it('usa a inicial quando não há logo ou quando a imagem falha, sem tentar de novo', () => {
    const { context, view } = harness();
    const missing = view('1000NOPEUSDT');
    context.renderPairLogo(missing, '1000NOPEUSDT');
    expect(missing.pairLabel.children[0].className).toBe('pair-logo-fallback');
    expect(missing.pairLabel.children[0].textContent).toBe('N');

    const v = view('ETHUSDT');
    context.renderPairLogo(v, 'ETHUSDT');
    v.pairLabel.children[0].listeners.error();
    expect(v.pairLabel.children[0].className).toBe('pair-logo-fallback');
    expect(v.pairLabel.children[0].textContent).toBe('E');
    context.renderPairLogo(v, 'ETHUSDT');
    expect(v.pairLabel.children[0].className).toBe('pair-logo-fallback');
  });

  it('define o estilo circular e aplica o logo somente à tabela principal', () => {
    expect(css).toContain('.pair-logo, .pair-logo-fallback { width: 20px; height: 20px; flex: none; border-radius: 50%; box-sizing: border-box; }');
    expect(css).toContain('.pair-label { display: inline-flex; align-items: center; gap: 6px;');
    expect(css).toContain('tr.row-unavailable .pair-code { text-decoration: line-through; }');
    expect(renderer).toContain('pairLabel.append(createPairLogoFallback(symbol), pairCode);');
    expect(renderer.match(/renderPairLogo\(/g)).toHaveLength(3);
    expect(html).not.toContain('pair-logo');
    expect(renderer.match(/\.getCryptoLogos\(\)/g)).toHaveLength(1);
  });

  it('entrega os logos pelo IPC usando a mesma busca do marketcap', () => {
    const main = read('app', 'main', 'electron-main.ts');
    const preload = read('app', 'main', 'preload.ts');
    expect(main.match(/loadMarketData\(/g)).toHaveLength(1);
    expect(main).toContain('ipcMain.handle(IPC.getCryptoLogos, async () => (await marketDataPromise).logos);');
    expect(preload).toContain("getCryptoLogos: 'cryptologos:get'");
    expect(preload).toContain("getCryptoLogos: () => ipcRenderer.invoke(IPC.getCryptoLogos)");
  });

  it('permite na CSP somente as imagens de moedas da CoinMarketCap, além das fontes anteriores', () => {
    expect(html).toContain(
      "content=\"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://s2.coinmarketcap.com/static/img/coins/\"",
    );
  });
});
