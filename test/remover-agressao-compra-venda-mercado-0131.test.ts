import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CandleSourceError } from '../app/candles/candle-source';
import { CandleWindow } from '../app/candles/candle-window';
import { mapBinanceKline } from '../app/sources/binance/binance-candle-source';

const root = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('static/index.html');
const css = read('static/styles.css');
const renderer = read('app/renderer/renderer.ts');
const readme = read('README.md');

function walk(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(ts|js|html|css|json|md)$/.test(e.name) ? [p] : [];
  });
}

const kline = [1797298200000, '45524.87000000', '45668.11000000', '45500.00000000', '45606.21000000', '127.84', 1797299099999, '5827813', 62319, '66.29', '3022492', '0'];

describe('spec 0131: remoção de Agressão de Compra e Venda a Mercado', () => {
  it('remove o botão e o modal do HTML e registra a remoção no histórico', () => {
    expect(html).not.toContain('market-taker');
    expect(html).not.toContain('taker-flow');
    expect(html.replace(/<!--[\s\S]*?-->/g, '')).not.toContain('Agressão de Compra e Venda a Mercado');
    expect(html).toContain('Spec 0131:');
  });

  it('a barra tem 9 indicadores, com a Previsão do Tempo logo após o Panorama do BTCUSDT', () => {
    const start = html.indexOf('<div id="status-levels"');
    const end = html.indexOf('<div class="filter">', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const ids = [...html.slice(start, end).matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-accumulation',
      'market-expectation', 'market-layers', 'market-panorama', 'market-weather',
    ]);
    expect(ids).toHaveLength(9);
    expect(ids[ids.indexOf('market-panorama') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
  });

  it('remove os módulos e todas as referências exclusivas do aplicativo', () => {
    for (const p of ['app/shared/taker-flow.ts', 'app/shared/taker-flow-icon.ts']) {
      expect(fs.existsSync(path.join(root, p)), p).toBe(false);
    }
    for (const p of [...walk('app'), 'static/index.html', 'static/styles.css']) {
      expect(read(p).match(/taker|quoteVolume|marketCapsLoaded/gi) ?? [], p).toEqual([]);
    }
  });

  it('continua lendo os tempos e os preços dos klines da Binance', () => {
    expect(mapBinanceKline(kline, 1797299100000)).toEqual({
      openTime: 1797298200000, closeTime: 1797299099999,
      open: 45524.87, high: 45668.11, low: 45500, close: 45606.21, isClosed: true,
    });
    expect(mapBinanceKline(kline, 1797298300000).isClosed).toBe(false);
    expect(() => mapBinanceKline([1, 2], 1797299100000)).toThrow(CandleSourceError);
    const invalid = [...kline];
    invalid[4] = 'abc';
    expect(() => mapBinanceKline(invalid, 1797299100000)).toThrow(CandleSourceError);
  });

  it('continua atualizando o candle atual e preservando a abertura', () => {
    const initial = mapBinanceKline(kline, 1797298300000);
    const w = new CandleWindow(5, '15m');
    w.loadInitial([initial]);
    w.apply([{ ...initial, openTime: initial.openTime, open: 1, high: 45700, low: 45400, close: 45650, isClosed: true }]);
    expect(w.current()).toEqual({
      openTime: initial.openTime, closeTime: initial.closeTime,
      open: initial.open, high: 45700, low: 45400, close: 45650, isClosed: true,
    });
  });

  it('mantém os outros modais, o marketcap e os estilos compartilhados', () => {
    const modals = [
      ['market-panorama', 'btc-panorama-modal'],
      ['market-weather', 'reservoir-modal'],
      ['market-accumulation', 'accumulation-reservoir-modal'],
      ['market-expectation', 'expectation-reservoir-modal'],
      ['market-layers', 'zone-chart-modal'],
    ];
    for (const [button, modal] of modals) {
      expect(html, button).toMatch(new RegExp('<button[^>]*id="' + button + '"[^>]*aria-controls="' + modal + '"'));
      expect(html, modal).toContain('id="' + modal + '"');
    }
    expect(renderer).toContain('window.seism');
    expect(renderer).toContain('.getMarketCaps()');
    expect(renderer).toContain('marketCaps = caps ?? {};');
    expect(renderer).toContain('if (btcPanoramaOpen) renderBtcPanorama();');
    expect(html).toContain('id="tooltip"');
    for (const c of ['.signal-share', '.signal-share-icon', '.reservoir-backdrop', '.reservoir-modal', '.reservoir-head', '#reservoir-meta', '#reservoir-close', '#reservoir-body']) {
      expect(css, c).toContain(c);
    }
  });

  it('documenta no README os 9 indicadores sem a tela removida', () => {
    expect(readme).not.toContain('| Market buy and sell aggression modal |');
    expect(readme).not.toMatch(/agressão de compra e venda|market buy and sell aggression/i);
    expect(readme).toContain('9 indicators appear in this order');
    expect(readme).not.toContain('10 indicators appear in this order');
    const start = readme.indexOf('9 indicators appear in this order');
    const panorama = readme.indexOf('the BTCUSDT panorama button', start);
    const weather = readme.indexOf('the market weather icon', start);
    expect(panorama).toBeGreaterThan(start);
    expect(weather).toBeGreaterThan(panorama);
  });
});
