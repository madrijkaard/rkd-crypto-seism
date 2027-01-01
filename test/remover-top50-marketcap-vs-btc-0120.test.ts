import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { topMarketCapSymbols } from '../app/shared/reservoir-top-marketcap';
import { marketSignal } from '../app/shared/market-signal';
import { IPC } from '../app/shared/bridge-types';
import type { MonitorRow } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

function walk(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(ts|js|html|css|json|md)$/.test(e.name) ? [p] : [];
  });
}
function between(s: string, a: string, b: string): string {
  const i = s.indexOf(a);
  expect(i, a).toBeGreaterThan(-1);
  const j = s.indexOf(b, i + a.length);
  expect(j, b).toBeGreaterThan(i);
  return s.slice(i, j);
}
function fn(name: string): string {
  return between(renderer, 'function ' + name + '(', '\n}\n');
}
const removed = /\b(?:VS_BTC_\w+|vsBtc[A-Z]\w*|renderVsBtcChart|openVsBtcChart|closeVsBtcChart|buildVsBtcChart|topVsBtcEntries|computeVsBtcYAxis|formatVsBtc\w*|VsBtc\w+)\b|vs-btc-/g;

describe('spec 0120: remoção do Top 50 Marketcap vs BTC', () => {
  it('remove o botão e o modal do HTML', () => {
    expect(html).not.toContain('market-vs-btc');
    expect(html).not.toContain('vs-btc-chart');
    expect(html.replace(/<!--[\s\S]*?-->/g, '')).not.toContain('Top 50 Marketcap vs BTC');
    expect(html).toContain('Spec 0120:');
  });

  it('remove os módulos exclusivos e todas as referências do aplicativo', () => {
    for (const p of ['app/shared/vs-btc-bar-chart.ts', 'app/shared/vs-btc-chart-icon.ts']) {
      expect(fs.existsSync(path.join(root, p)), p).toBe(false);
    }
    for (const p of [...walk('app'), 'static/index.html', 'static/styles.css']) {
      expect(read(p).match(removed) ?? [], p).toEqual([]);
    }
    expect(renderer).not.toContain('vsBtcChartOpen');
  });

  it('remove a documentação da tela e informa 10 indicadores', () => {
    expect(readme).not.toContain('Top 50 Marketcap vs BTC');
    expect(readme).not.toContain('Top 50 Marketcap vs BTC bar chart button and modal');
    expect(readme).toContain('10 indicators appear in this order');
    expect(readme).not.toContain('11 indicators appear in this order');
  });

  it('a barra de status tem os 11 indicadores na ordem, com a Previsão do Tempo por último', () => {
    const levels = between(html, '<div id="status-levels"', '<div class="filter">');
    const ids = [...levels.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold',
      'market-overbought', 'market-accumulation', 'market-expectation', 'market-layers', 'market-panorama', 'market-taker', 'market-weather',
    ]);
    expect(ids).toHaveLength(12);
    expect(ids[ids.length - 1]).toBe('market-weather');
  });
});

describe('spec 0120: preservação', () => {
  it('mantém os demais modais e seus eventos', () => {
    const modals = [
      ['market-accumulation', 'accumulation-reservoir-modal', 'openAccumulationReservoir', 'closeAccumulationReservoir'],
      ['market-layers', 'zone-chart-modal', 'openZoneChart', 'closeZoneChart'],
      ['market-expectation', 'expectation-reservoir-modal', 'openExpectationReservoir', 'closeExpectationReservoir'],
      ['market-weather', 'reservoir-modal', 'openReservoir', 'closeReservoir'],
    ];
    for (const [button, modal, open, close] of modals) {
      expect(html, button).toContain('id="' + button + '"');
      expect(html, button).toContain('aria-controls="' + modal + '"');
      expect(html, modal).toContain('id="' + modal + '"');
      expect(fn(open)).toBeTruthy();
      expect(fn(close)).toBeTruthy();
      expect((renderer.match(new RegExp('\\b' + close + '\\(', 'g')) ?? []).length, close).toBeGreaterThanOrEqual(3);
    }
    expect(renderer).toContain("accumulationBtn.addEventListener('click', () => openAccumulationReservoir());");
    expect(renderer).toContain("expectationBtn.addEventListener('click', () => openExpectationReservoir());");
    expect(renderer).toContain("weatherBox.addEventListener('click', () => openReservoir());");
  });

  it('mantém as atualizações ao vivo das outras telas', () => {
    const render = fn('renderUnsafe');
    const caps = between(renderer, '.getMarketCaps()', 'window.seism.getSnapshot()');
    const live = [
      'if (zoneChartOpen) renderZoneChart();',
      'if (expectationReservoirOpen) renderExpectationReservoir();',
    ];
    for (const text of live) {
      expect(render).toContain(text);
      expect(caps).toContain(text);
    }
    for (const text of ['if (reservoirOpen) renderReservoir(false);', 'if (accOpen) renderAccumulationReservoir();']) {
      expect(render).toContain(text);
      expect(caps).toContain(text);
    }
    const resize = between(renderer, 'function stackEl(', 'function applyZoneAura(');
    for (const text of live) expect(resize).toContain(text);
    expect(renderer).toContain("window.addEventListener('resize', () => {\n  if (accOpen) renderAccumulationReservoir();\n});");
    expect(renderer).toContain('renderReservoir(');
  });

  it('mantém o contorno do top 10 no Reservatório de zonas', () => {
    const rows: MonitorRow[] = Array.from({ length: 12 }, (_, i) => ({
      symbol: 'C' + i + 'USDT', status: 'ok', zone: 4, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 8],
    }));
    const caps = Object.fromEntries(rows.map((r, i) => [r.symbol, 1200 - i * 100]));
    const top = topMarketCapSymbols(rows, caps);
    expect(top.size).toBe(10);
    expect(top.has('C0USDT')).toBe(true);
    expect(top.has('C10USDT')).toBe(false);
    const zones = fn('renderReservoir');
    expect(zones).toContain('topMarketCapSymbols(snap.rows, marketCaps)');
    expect(zones).toContain("el.classList.toggle('reservoir-bubble--top10', isTop)");
    expect(css).toContain('.reservoir-bubble.reservoir-bubble--top10');
  });

  it('mantém as colunas da tabela, a fila do BTC, os sinais, os filtros e o alarme', () => {
    expect(html).toMatch(/<th data-key="btcChange"[^>]*>vs BTC /);
    expect(html).toMatch(/<th data-key="lastExtreme"[^>]*>Extremo /);
    expect(html).toContain('id="btc-variation-queue"');
    expect(fs.existsSync(path.join(root, 'app/shared/btc-relative.ts'))).toBe(true);
    expect(marketSignal({ symbol: 'AUSDT', status: 'ok', zone: 8, mostActiveZones: [3, 4, 5], leastActiveZones: [7, 8] })).toBe('bull');
    expect(renderer).toContain('marketSignal(');
    expect(fn('checkMarketSoundAlarm')).toContain('marketSoundAlarmGate.check(snap.rows, Date.now())');
    expect(fs.existsSync(path.join(root, 'app/shared/table-filter.ts'))).toBe(true);
    expect(renderer).toContain('bullOnly');
  });

  it('mantém os canais IPC e os estilos de movimento reduzido restantes', () => {
    const main = read('app', 'main', 'electron-main.ts');
    const preload = read('app', 'main', 'preload.ts');
    for (const name of Object.keys(IPC) as (keyof typeof IPC)[]) {
      expect(preload, name).toContain('IPC.' + name);
      expect(main, name).toContain('IPC.' + name);
    }
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.extreme-reservoir-water { transition: none; }');
    expect(reduced).toContain('.expectation-dot { transition: none; }');
    expect(reduced).toContain('.expectation-dot-inner { animation: none; transition: none; }');
  });
});
