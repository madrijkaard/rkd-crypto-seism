import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  bubbleFontSize,
  cryptoLabel,
  layoutReservoir,
  reservoirEntries,
  reservoirMeta,
} from '../app/shared/reservoir-layout';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0052: botão de previsão do tempo abre o modal do reservatório de zonas com bolhas das criptos.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, zone: number | undefined, status: MonitorRow['status'] = 'ok'): MonitorRow =>
  ({ symbol, status, zone }) as MonitorRow;

describe('código sem USDT', () => {
  it('remove a moeda de cotação', () => {
    expect(cryptoLabel('BTCUSDT')).toBe('BTC');
    expect(cryptoLabel('ETHUSDC')).toBe('ETH');
    expect(cryptoLabel('SOLFDUSD')).toBe('SOL');
    expect(cryptoLabel('XYZUSDT')).toBe('XYZ');
    expect(cryptoLabel('WEIRD')).toBe('WEIRD');
  });
  it('fonte menor para códigos longos', () => {
    expect(bubbleFontSize('BTC', 34)).toBe(11);
    expect(bubbleFontSize('RENDER', 34)).toBe(8.5);
    expect(bubbleFontSize('PAXG', 34)).toBe(11);
    expect(bubbleFontSize('BANANAS31', 34)).toBe(7);
    expect(bubbleFontSize('BTC', 22)).toBeLessThan(11);
  });
});

describe('paridades do reservatório', () => {
  it('só entram linhas ok com zona válida, de todas as linhas', () => {
    const rows = [
      row('BTCUSDT', 3),
      row('ETHUSDT', 8),
      row('XUSDT', undefined),
      row('YUSDT', 9),
      row('ZUSDT', 2, 'error'),
      row('WUSDT', 2, 'unavailable'),
      row('VUSDT', 2, 'loading'),
    ];
    expect(reservoirEntries(rows)).toEqual([
      { symbol: 'BTCUSDT', label: 'BTC', zone: 3 },
      { symbol: 'ETHUSDT', label: 'ETH', zone: 8 },
    ]);
  });
  it('subtítulo do cabeçalho', () => {
    expect(reservoirMeta('15m', 136)).toBe('15m · 136 paridades');
    const at = new Date(2026, 11, 20, 22, 0, 10).getTime();
    expect(reservoirMeta('15m', 136, at)).toBe('15m · 136 paridades · último ciclo ' + new Date(at).toLocaleTimeString());
    expect(reservoirMeta('1h', 1)).toBe('1h · 1 paridade');
  });
});

describe('layout do reservatório', () => {
  const size = { width: 1140, height: 624 };
  const entries = reservoirEntries([
    ...['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].map((s) => row(s, 1)),
    ...Array.from({ length: 40 }, (_, i) => row('C' + String(i).padStart(2, '0') + 'USDT', 2)),
    row('XRPUSDT', 5),
    row('TBXUSDT', 8),
  ]);
  const layout = layoutReservoir(entries, size);

  it('Z8 fica no topo e Z1 na base', () => {
    const band = size.height / 8;
    const z8 = layout.bubbles.find((b) => b.zone === 8)!;
    const z1 = layout.bubbles.find((b) => b.zone === 1)!;
    const z5 = layout.bubbles.find((b) => b.zone === 5)!;
    expect(z8.y + z8.d / 2).toBeGreaterThanOrEqual(0);
    expect(z8.y + z8.d / 2).toBeLessThan(band);
    expect(z1.y + z1.d / 2).toBeGreaterThan(7 * band);
    expect(z5.y + z5.d / 2).toBeGreaterThan(3 * band);
    expect(z5.y + z5.d / 2).toBeLessThan(4 * band);
  });

  it('cada bolha fica dentro da faixa da sua zona e à direita da coluna de rótulos', () => {
    const band = size.height / 8;
    for (const b of layout.bubbles) {
      const top = (8 - b.zone) * band;
      expect(b.y).toBeGreaterThanOrEqual(top - 0.01);
      expect(b.y + b.d).toBeLessThanOrEqual(top + band + 0.01);
      expect(b.x).toBeGreaterThanOrEqual(64);
      expect(b.x + b.d).toBeLessThanOrEqual(size.width + 0.01);
    }
  });

  it('não há sobreposição entre bolhas', () => {
    const bs = layout.bubbles;
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i];
        const b = bs[j];
        const overlap = a.x < b.x + b.d - 0.01 && b.x < a.x + a.d - 0.01 && a.y < b.y + b.d - 0.01 && b.y < a.y + a.d - 0.01;
        expect(overlap, a.symbol + ' x ' + b.symbol).toBe(false);
      }
  });

  it('diâmetro adaptável entre 22 e 44 px e contagens por zona', () => {
    expect(layout.diameter).toBeGreaterThanOrEqual(22);
    expect(layout.diameter).toBeLessThanOrEqual(44);
    expect(layoutReservoir([row('BTCUSDT', 8)].map((r) => reservoirEntries([r])[0]), size).diameter).toBe(44);
    expect(layout.counts).toEqual([3, 40, 0, 0, 1, 0, 0, 1]);
  });

  it('é determinístico e ordena alfabeticamente dentro da zona', () => {
    expect(layoutReservoir(entries, size)).toEqual(layout);
    const z1 = layout.bubbles.filter((b) => b.zone === 1).sort((a, b) => a.x - b.x).map((b) => b.label);
    expect(z1).toEqual(['BTC', 'ETH', 'SOL']);
  });

  it('zona cheia reduz o diâmetro em vez de sobrepor', () => {
    const many = reservoirEntries(Array.from({ length: 60 }, (_, i) => row('Q' + String(i).padStart(2, '0') + 'USDT', 4)));
    const l = layoutReservoir(many, { width: 700, height: 400 });
    expect(l.diameter).toBeLessThan(44);
    expect(l.diameter).toBeGreaterThanOrEqual(22);
    // Acima do limite, o diâmetro mínimo é mantido e as bolhas ficam mais próximas, sem se sobrepor.
    const bs = l.bubbles;
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i];
        const b = bs[j];
        const overlap = a.x < b.x + b.d - 0.01 && b.x < a.x + a.d - 0.01 && a.y < b.y + b.d - 0.01 && b.y < a.y + a.d - 0.01;
        expect(overlap).toBe(false);
      }
  });
});

describe('tela', () => {
  it('#market-weather é botão de #status-levels, com ícone e percentual (spec 0107: último da linha, desde a spec 0125 após o botão Criptos em Sobrecompra ou Sobrevenda)', () => {
    expect(html).toContain('<button type="button" id="market-weather" class="weather weather-toggle"');
    expect(html).not.toContain('<span id="market-weather"');
    const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));
    const ids = [...status.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct') && !id.endsWith('-2x'));
    expect(ids).toContain('market-weather');
    // Spec 0107: a previsão do tempo passou para a última posição. Spec 0125: imediatamente à direita do botão "Criptos em Sobrecompra ou Sobrevenda".
    expect(ids[ids.indexOf('market-layers') + 1]).toBe('market-panorama');
    expect(ids[ids.indexOf('market-panorama') + 1]).toBe('market-taker');
    expect(ids[ids.indexOf('market-taker') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
    const btn = html.slice(html.indexOf('id="market-weather"'), html.indexOf('</button>', html.indexOf('id="market-weather"')));
    expect(btn).toContain('id="market-weather-icon"');
    expect(btn).toContain('id="market-weather-pct"');
  });

  it('o modal existe, começa escondido, com título e botão de fechar', () => {
    expect(html).toContain('<div id="reservoir-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('role="dialog" aria-modal="true"');
    expect(html).toContain('<h2 id="reservoir-title">Reservatório de zonas</h2>');
    expect(html).toContain('id="reservoir-meta"');
    expect(html).toMatch(/id="reservoir-close"[^>]*>×<\/button>/);
    expect(html).toContain('id="rows"');
    expect(html).toContain('id="symbol-filter"');
  });

  it('CSS do modal, do reservatório e da transição das bolhas', () => {
    expect(css).toMatch(/\.reservoir-modal\s*\{[^}]*width:\s*92vw[^}]*height:\s*88vh/);
    expect(css).toMatch(/\.reservoir-backdrop\s*\{[^}]*position:\s*fixed[^}]*justify-content:\s*center/);
    expect(css).toMatch(/\.reservoir-backdrop\[hidden\]\s*\{\s*display:\s*none/);
    expect(css).toMatch(/\.reservoir-bubble\s*\{[^}]*transition:\s*transform 900ms cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce\)[\s\S]*\.reservoir-bubble\s*\{\s*transition:\s*none/);
    expect(css).toContain('.reservoir-tank');
    expect(css).toMatch(/\.weather-toggle\s*\{[^}]*cursor:\s*pointer/);
  });

  it('renderer abre, fecha e move as bolhas reaproveitando os elementos', () => {
    expect(renderer).toContain("const bubbleEls = new Map<string, HTMLDivElement>();");
    expect(renderer).toContain("weatherBox.addEventListener('click', () => openReservoir());");
    expect(renderer).toContain("reservoirCloseBtn.addEventListener('click', () => closeReservoir());");
    expect(renderer).toContain('ev.target === reservoirBackdrop');
    expect(renderer).toContain("ev.key === 'Escape'");
    expect(renderer).toContain("'translate3d('");
    expect(renderer).toContain('bubbleEls.get(b.symbol)');
    expect(renderer).toContain('if (reservoirOpen) renderReservoir(false);');
    expect(renderer).toContain("window.addEventListener('resize'");
    expect(renderer).toContain('for (let z = 8; z >= 1; z--)');
    expect(renderer).toContain('const weatherBox = $<HTMLButtonElement>');
  });
});
