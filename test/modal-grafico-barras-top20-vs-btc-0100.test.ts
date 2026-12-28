import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { VS_BTC_CHART_ICON } from '../app/shared/vs-btc-chart-icon';
import {
  VS_BTC_TOP_LIMIT,
  topVsBtcEntries,
  computeVsBtcYAxis,
  formatVsBtcBarPct,
  formatVsBtcAxisTick,
  vsBtcChartEmptyMessage,
  vsBtcChartMeta,
  vsBtcBarTooltip,
} from '../app/shared/vs-btc-bar-chart';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0100: botão e modal com gráfico de barras dinâmico das Top 20 criptos vs BTC.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, btcChangePct: number | undefined, over: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol, status: 'ok', btcChangePct, btcChangeSource: 'pair', ...over }) as MonitorRow;

const many = (n: number, start = 1): MonitorRow[] =>
  Array.from({ length: n }, (_, i) => row('C' + String(i + 1).padStart(2, '0') + 'USDT', start + (n - i)));

describe('spec 0100: seleção Top 20 vs BTC', () => {
  // Spec 0102: o limite passou a ser o recorte das 50 maiores por marketcap.
  it('limite padrão é 50 (Top 50 por marketcap, spec 0102)', () => {
    expect(VS_BTC_TOP_LIMIT).toBe(50);
  });

  it('seleciona as positivas dentre as 50 maiores por marketcap, em ordem decrescente', () => {
    const rows = many(60);
    const { entries, positiveCount, universeCount } = topVsBtcEntries(rows);
    expect(entries).toHaveLength(50);
    expect(positiveCount).toBe(50);
    expect(universeCount).toBe(50);
    for (let i = 1; i < entries.length; i++) expect(entries[i - 1].pct).toBeGreaterThanOrEqual(entries[i].pct);
    expect(entries[0].symbol).toBe('C01USDT');
    expect(entries[49].symbol).toBe('C50USDT');
  });

  // Spec 0103: valores zero e negativos passam a ser exibidos.
  it('ignora a referência BTC, valores ausentes, não finitos e linhas não ok, mas mantém zero e negativos', () => {
    const rows: MonitorRow[] = [
      row('BTCUSDT', 50, { btcChangeSource: 'reference' }),
      row('AAAUSDT', 0),
      row('BBBUSDT', -3),
      row('CCCUSDT', undefined),
      row('DDDUSDT', Number.NaN),
      row('EEEUSDT', Number.POSITIVE_INFINITY),
      row('FFFUSDT', 9, { status: 'loading' }),
      row('GGGUSDT', 8, { status: 'error' }),
      row('HHHUSDT', 7, { status: 'unavailable' }),
      row('SOLUSDT', 2.5),
      row('ETHUSDT', 1.2, { btcChangeSource: 'synthetic' }),
    ];
    const { entries, positiveCount } = topVsBtcEntries(rows);
    expect(entries.map((e) => e.symbol)).toEqual(['SOLUSDT', 'ETHUSDT', 'AAAUSDT', 'BBBUSDT']);
    expect(positiveCount).toBe(2);
    expect(entries[1].synthetic).toBe(true);
    expect(entries[0].synthetic).toBe(false);
  });

  it('desempata por marketcap decrescente e depois por symbol crescente', () => {
    const rows = [row('ZZZUSDT', 3), row('AAAUSDT', 3), row('MMMUSDT', 3), row('BBBUSDT', 3)];
    const caps = { ZZZUSDT: 10, AAAUSDT: 10, MMMUSDT: 500 };
    expect(topVsBtcEntries(rows, caps).entries.map((e) => e.symbol)).toEqual(['MMMUSDT', 'AAAUSDT', 'ZZZUSDT', 'BBBUSDT']);
    expect(topVsBtcEntries(rows).entries.map((e) => e.symbol)).toEqual(['AAAUSDT', 'BBBUSDT', 'MMMUSDT', 'ZZZUSDT']);
  });

  it('nunca inclui a cripto fora das 50 maiores por marketcap, mesmo com vs BTC muito alto', () => {
    const before = many(51);
    const first = topVsBtcEntries(before).entries.map((e) => e.symbol);
    expect(first).toContain('C50USDT');
    expect(first).not.toContain('C51USDT');
    const after = before.map((r) => (r.symbol === 'C50USDT' ? { ...r, btcChangePct: 0.5 } : r.symbol === 'C51USDT' ? { ...r, btcChangePct: 100 } : r));
    const second = topVsBtcEntries(after).entries.map((e) => e.symbol);
    expect(second).toHaveLength(50);
    expect(second).not.toContain('C51USDT');
    expect(second[0]).toBe('C01USDT');
  });

  // Spec 0103: a cripto do recorte que fica negativa continua no gráfico, agora no fim da ordem.
  it('mantém no gráfico a cripto do recorte que fica negativa, posicionada no fim', () => {
    const rows = many(51).map((r) => (r.symbol === 'C05USDT' ? { ...r, btcChangePct: -1 } : r));
    const syms = topVsBtcEntries(rows).entries.map((e) => e.symbol);
    expect(syms).toContain('C05USDT');
    expect(syms[syms.length - 1]).toBe('C05USDT');
    expect(syms).toHaveLength(50);
  });

  it('usa o nome sem USDT e leva variação do dia e zona para a dica', () => {
    const { entries } = topVsBtcEntries([row('ETHUSDT', 1, { dailyChangePct: 2.345, zone: 5 }), row('SOLUSDT', 2)]);
    expect(entries.map((e) => e.label)).toEqual(['SOL', 'ETH']);
    expect(entries.every((e) => !e.label.includes('USDT'))).toBe(true);
    expect(entries[1].dailyChangePct).toBe(2.345);
    expect(entries[1].zone).toBe(5);
    expect(vsBtcBarTooltip(entries[1])).toBe('ETHUSDT · Mcap #1 · vs BTC +1.00% · Variação do dia +2.35% · Zona Z5');
  });

  it('não altera as linhas recebidas', () => {
    const rows = many(5);
    const copy = JSON.stringify(rows);
    topVsBtcEntries(rows);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0100: formatação e mensagens', () => {
  it('formata o percentual no topo da barra', () => {
    expect(formatVsBtcBarPct(4.25)).toBe('+4.25%');
    expect(formatVsBtcBarPct(4.251, true)).toBe('+4.25%*');
    expect(formatVsBtcBarPct(0.5)).toBe('+0.50%');
  });

  it('formata marcações limpas do eixo Y', () => {
    expect(formatVsBtcAxisTick(0)).toBe('0%');
    expect(formatVsBtcAxisTick(2)).toBe('2%');
    expect(formatVsBtcAxisTick(0.5)).toBe('0.5%');
    expect(formatVsBtcAxisTick(1.5)).toBe('1.5%');
    expect(formatVsBtcAxisTick(0.30000000000000004)).toBe('0.3%');
  });

  it('mensagens do estado vazio e subtítulo', () => {
    expect(vsBtcChartEmptyMessage(true)).toBe('Carregando…');
    // Spec 0103: novas mensagens, pois todas as barras do recorte são exibidas.
    expect(vsBtcChartEmptyMessage(false)).toBe('Nenhuma cripto com variação vs BTC disponível no momento');
    expect(vsBtcChartMeta(50, 28, '15m')).toBe('50 maiores por marketcap · 28 acima do BTC · 15m');
    expect(vsBtcChartMeta(40, 12, '15m')).toBe('40 maiores por marketcap · 12 acima do BTC · 15m');
  });
});

describe('spec 0100: escala proporcional do eixo Y', () => {
  const check = (max: number) => {
    const { yMax, ticks } = computeVsBtcYAxis(max);
    expect(yMax).toBeGreaterThan(max);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBe(yMax);
    expect(ticks.length).toBeGreaterThanOrEqual(4);
    expect(ticks.length).toBeLessThanOrEqual(6);
    for (let i = 1; i < ticks.length; i++) expect(ticks[i]).toBeGreaterThan(ticks[i - 1]);
    const step = ticks[1] - ticks[0];
    for (let i = 2; i < ticks.length; i++) expect(ticks[i] - ticks[i - 1]).toBeCloseTo(step, 9);
    return { yMax, ticks };
  };

  it('funciona para variações pequenas, médias e grandes', () => {
    check(0.35);
    check(4.2);
    check(45);
  });

  it('funciona para uma faixa ampla de valores', () => {
    for (const v of [0.001, 0.01, 0.07, 0.2, 0.5, 0.99, 1, 1.7, 3, 8, 12.3, 27, 60, 99, 150, 480]) check(v);
  });

  it('sem valor positivo devolve uma escala padrão a partir de 0', () => {
    const { yMax, ticks } = computeVsBtcYAxis(0);
    expect(yMax).toBeGreaterThan(0);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBe(yMax);
  });
});

describe('spec 0100: ícone, botão, modal e integração', () => {
  it('ícone SVG 22×22 com barras ascendentes e seta dourada', () => {
    expect(VS_BTC_CHART_ICON).toMatch(/^<svg /);
    expect(VS_BTC_CHART_ICON).toContain('width="22" height="22"');
    expect(VS_BTC_CHART_ICON).toContain('viewBox="0 0 24 24"');
    expect(VS_BTC_CHART_ICON).toContain('aria-hidden="true"');
    expect(VS_BTC_CHART_ICON.match(/<rect /g)).toHaveLength(3);
    expect(VS_BTC_CHART_ICON).toContain('#10b981');
    expect(VS_BTC_CHART_ICON).toContain('#22d3ee');
    expect(VS_BTC_CHART_ICON).toContain('#f0b90b');
  });

  it('botão #market-vs-btc imediatamente à direita de #market-layers (spec 0107: a previsão do tempo foi para o fim)', () => {
    const btn = '<button type="button" id="market-vs-btc" class="signal-share vs-btc-toggle" title="Top 50 Marketcap vs BTC · clique para abrir" aria-label="Top 50 Marketcap vs BTC · clique para abrir" aria-haspopup="dialog" aria-controls="vs-btc-chart-modal"><span id="market-vs-btc-icon" class="signal-share-icon"></span></button>';
    expect(html).toContain(btn);
    const start = html.indexOf('id="status-levels"');
    const status = html.slice(start, html.indexOf('<div class="filter">'));
    const ids = [...status.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct'));
    expect(ids[ids.indexOf('market-layers') + 1]).toBe('market-vs-btc');
    // Spec 0105: o botão "Expectativa de Mercado" fica imediatamente à direita do "Top 50 Marketcap vs BTC".
    expect(ids[ids.indexOf('market-vs-btc') + 1]).toBe('market-expectation');
    // Spec 0107: a previsão do tempo fica na última posição, à direita do "Expectativa de Mercado".
    expect(ids[ids.indexOf('market-expectation') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
  });

  it('modal segue a estrutura dos demais modais', () => {
    expect(html).toContain('<div id="vs-btc-chart-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('id="vs-btc-chart-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="vs-btc-chart-title"');
    expect(html).toContain('<h2 id="vs-btc-chart-title">Top 50 Marketcap vs BTC</h2>');
    expect(html).toContain('id="vs-btc-chart-meta"');
    expect(html).toContain('id="vs-btc-chart-close"');
    expect(html).toContain('id="vs-btc-chart-body"');
  });

  it('CSS estiliza o botão e o gráfico de barras', () => {
    expect(css).toMatch(/\.vs-btc-toggle \{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(/\.vs-btc-bar \{[^}]*linear-gradient/);
    expect(css).toMatch(/\.vs-btc-bar \{[^}]*transition:\s*height/);
    expect(css).toMatch(/\.vs-btc-grid \{[^}]*dashed/);
    expect(css).toContain('.vs-btc-value');
    expect(css).toContain('.vs-btc-xlabel');
  });

  it('renderer injeta o ícone, abre/fecha o modal e atualiza a cada render', () => {
    expect(renderer).toContain('vsBtcIcon.innerHTML = VS_BTC_CHART_ICON;');
    expect(renderer).toContain("vsBtcBtn.addEventListener('click', () => openVsBtcChart());");
    expect(renderer).toContain("vsBtcCloseBtn.addEventListener('click', () => closeVsBtcChart());");
    expect(renderer).toContain('if (ev.target === vsBtcBackdrop) closeVsBtcChart();');
    expect(renderer).toContain("if (vsBtcChartOpen && ev.key === 'Escape')");
    const unsafe = renderer.slice(renderer.indexOf('function renderUnsafe()'), renderer.indexOf('function renderUnsafe()') + 6000);
    expect(unsafe).toContain('if (vsBtcChartOpen) renderVsBtcChart();');
    expect(renderer).toContain('topVsBtcEntries(snapshot.rows, marketCaps)');
    expect(renderer).toContain('computeVsBtcYAxis(minPct, maxPct)');
  });
});
