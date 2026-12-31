import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as shared from '../app/shared/stack-chart';
import { zoneChartPoints } from '../app/shared/zone-chart';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0118: remoção da tela aberta pelo botão da pilha; o Plano cartesiano de Zonas e Acumulação continua existindo.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const moduleSource = read('app', 'shared', 'stack-chart.ts');
const zoneSource = read('app', 'shared', 'zone-chart.ts');
const readme = read('README.md');

const identifiers = (s: string) => new Set(s.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []);

function fn(name: string): string {
  const start = renderer.indexOf('\nfunction ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  expect(end, name).toBeGreaterThan(start);
  return renderer.slice(start, end + 3);
}

function between(source: string, startText: string, endText: string): string {
  const start = source.indexOf(startText);
  expect(start, startText).toBeGreaterThan(-1);
  const end = source.indexOf(endText, start + startText.length);
  expect(end, endText).toBeGreaterThan(start);
  return source.slice(start, end);
}

const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)]
  .flatMap((m) => m[1].split(','))
  .map((s) => s.trim());
// Nomes completos: .stack-chart-circle difere de .stack-chart-circles e #stack-chart-groups difere de .stack-chart-groups.
const selectorTokens = new Set(selectors.flatMap((s) => s.match(/[.#][A-Za-z_][\w-]*/g) ?? []));

const removedIds = [
  'market-stack', 'market-stack-icon', 'stack-chart-backdrop', 'stack-chart-modal',
  'stack-chart-title', 'stack-chart-meta', 'stack-chart-close', 'stack-chart-body',
  'stack-chart-selection', 'stack-chart-groups', 'stack-chart', 'stack-chart-detail',
];

describe('spec 0118: tela removida', () => {
  it('o HTML não tem o botão, o modal nem os elementos internos', () => {
    expect(html).not.toContain('market-stack');
    expect(html).not.toMatch(/\bid\s*=\s*["']stack-chart(?:-[^"']*)?["']/);
    expect(html).not.toContain('aria-controls="stack-chart-modal"');
    expect(html).not.toMatch(/class="[^"]*\bstack-toggle\b/);
    expect(html).not.toContain('Volatilidade por Acumulação');
    for (const id of removedIds) expect(html, id).not.toContain('id="' + id + '"');
  });

  it('o renderer não tem mais o estado, as funções nem os eventos da tela', () => {
    const removed = [
      'stackBtn', 'stackIcon', 'stackBackdrop', 'stackCloseBtn', 'stackMetaEl', 'stackBody',
      'stackChartOpen', 'stackChartGroup', 'stackTitleEl', 'stackGroupButtons', 'stackSelectedSymbol',
      'stackSelectionEl', 'stackDetailEl', 'stackChart', 'stackPlot', 'stackEmpty', 'stackCircleEls',
      'stackHighlightEl', 'stackHighlightUpEl', 'buildStackChart', 'renderStackChart', 'renderStackSelection',
      'renderStackDetail', 'openStackChart', 'closeStackChart', 'syncStackGroupButtons',
    ];
    const present = identifiers(renderer);
    for (const name of removed) expect(present.has(name), name).toBe(false);
    expect(renderer).not.toContain('if (stackChartOpen) renderStackChart();');
    for (const id of removedIds) {
      expect(renderer, id).not.toContain("getElementById('" + id + "')");
      expect(renderer, id).not.toContain('.id = \'' + id + '\';');
      expect(renderer, id).not.toContain('#' + id + "'");
    }
    expect(present.has('accumulationLevel')).toBe(false);
  });

  it('o módulo compartilhado mantém somente os utilitários do plano de zonas', () => {
    const removed = [
      'STACK_CHART_TOP_COUNT', 'stackChartTopRows', 'StackChartPoint', 'stackChartPoints', 'zonesTraveled',
      'StackChartXScale', 'stackChartXScale', 'stackChartXRatio', 'NICE_STEPS', 'niceStep', 'ticksBetween',
      'STACK_CHART_HIGHLIGHT_FROM', 'STACK_CHART_HIGHLIGHT_TO', 'STACK_CHART_UP_HIGHLIGHT_FROM',
      'STACK_CHART_UP_HIGHLIGHT_TO', 'StackChartHighlightX', 'stackChartHighlightX',
      'stackChartMeta', 'StackChartNearSignal', 'stackChartPointTooltip',
    ];
    const present = identifiers(moduleSource);
    for (const name of removed) {
      expect(shared, name).not.toHaveProperty(name);
      expect(present.has(name), name).toBe(false);
    }
    expect(Object.keys(shared).sort()).toEqual([
      'STACK_CHART_DEFAULT_GROUP', 'STACK_CHART_GROUPS', 'STACK_CHART_Y_TICKS', 'countedZones',
      'stackChartEmptyMessage', 'stackChartGroupKey', 'stackChartGroupRows', 'stackChartGroupTitle',
      'stackChartYRatio',
    ].sort());
  });

  it('o CSS não tem os seletores exclusivos da tela', () => {
    const removed = [
      '.stack-toggle', '#stack-chart-body', '#stack-chart-selection', '#stack-chart-groups',
      '#stack-chart-detail', '#stack-chart-meta', '#stack-chart-close',
      '.stack-chart-circle', '.stack-chart-circle--selected', '.stack-chart-circle--up',
      '.stack-chart-circle--down', '.stack-chart-circle--neutral', '.stack-chart-circle--near-signal',
      '.stack-chart-highlight', '.stack-chart-highlight--up',
      '.stack-chart-selection-symbol', '.stack-chart-selection-zones',
    ];
    for (const token of removed) expect(selectorTokens.has(token), token).toBe(false);
  });

  it('o README não documenta mais a tela e informa 11 indicadores', () => {
    expect(readme).not.toContain('| Stack button and accumulation scatter plot |');
    expect(readme).toContain('11 indicators appear in this order');
    expect(readme).not.toContain('12 indicators appear');
    expect(readme).not.toContain('the stack button (spec 0073)');
  });
});

describe('spec 0118: barra de status', () => {
  it('tem exatamente 11 indicadores na nova ordem, com a Previsão do Tempo por último', () => {
    const levels = between(html, '<div id="status-levels" class="status-levels">', '<div class="filter">');
    const buttons = [...levels.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(buttons).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold',
      'market-overbought', 'market-accumulation', 'market-layers', 'market-vs-btc',
      'market-expectation', 'market-weather',
    ]);
    expect(buttons).toHaveLength(11);
    expect(buttons[buttons.length - 1]).toBe('market-weather');
  });
});

describe('spec 0118: outras telas preservadas', () => {
  const rows: MonitorRow[] = Array.from({ length: 90 }, (_, i) => ({
    symbol: 'C' + String(i).padStart(3, '0') + 'USDT',
    status: 'ok',
    zone: (i % 8) + 1,
    sinceExtremePct: 10,
    path: [1, 2, 3],
  }));
  const caps: Record<string, number> = {};
  rows.forEach((r, i) => (caps[r.symbol] = i + 1));

  it('o botão e o modal do Plano cartesiano de Zonas e Acumulação continuam presentes', () => {
    expect(html).toMatch(/<button\b[^>]*id="market-layers"[^>]*aria-controls="zone-chart-modal"/);
    for (const id of ['zone-chart-backdrop', 'zone-chart-modal', 'zone-chart-title', 'zone-chart-body', 'zone-chart-selection', 'zone-chart-groups', 'zone-chart-close']) {
      expect(html, id).toContain('id="' + id + '"');
    }
    expect(renderer).toContain("layersBtn.addEventListener('click', () => openZoneChart());");
    expect(renderer).toContain("zoneCloseBtn.addEventListener('click', () => closeZoneChart());");
    expect(fn('openZoneChart')).toContain('renderZoneChart');
    expect(renderer).toContain("const STACK_SELECTION_HINT = 'Clique em um círculo para ver as zonas contabilizadas';");
  });

  it('o plano de zonas usa os grupos, o eixo Y e as zonas contabilizadas', () => {
    const render = fn('renderZoneChart');
    for (const text of [
      'stackChartGroupRows(', 'stackChartGroupKey(', 'stackChartGroupTitle(', 'STACK_CHART_Y_TICKS',
      'stackChartYRatio(', 'stackChartEmptyMessage(', '.stack-chart-circles',
    ]) expect(render, text).toContain(text);
    expect(zoneSource).toContain('countedZones(');
    expect(fn('renderZoneDetail')).toContain('zoneHighlights(p.countedZones)');

    const [p] = zoneChartPoints([{ symbol: 'BTCUSDT', status: 'ok', zone: 3, sinceExtremePct: 7.5, path: [5, 4, 3] }]);
    expect(p.countedZones).toEqual([5, 4, 3]);
    expect(shared.countedZones([5, 4, 3])).toEqual([5, 4, 3]);
  });

  it('o plano de zonas não cria os contornos da tela removida', () => {
    const build = fn('buildZoneChart');
    expect(build).toContain("chart.className = 'stack-chart zone-chart';");
    expect(build).toContain("highlight.className = 'zone-chart-highlight';");
    expect(build).toContain("highlightDown.className = 'zone-chart-highlight zone-chart-highlight--down';");
    for (const name of ['buildZoneChart', 'renderZoneChart', 'renderZoneDetail']) {
      expect(fn(name), name).not.toContain('stack-chart-highlight');
    }
  });

  it('os utilitários compartilhados mantêm os mesmos valores', () => {
    for (const g of [20, 40, 60, 80] as const) {
      const group = shared.stackChartGroupRows(rows, caps, g);
      expect(group).toHaveLength(g);
      expect(group[0].symbol).toBe('C089USDT');
      expect(shared.stackChartGroupTitle(g)).toBe('Top ' + g + ' por Marketcap');
    }
    expect(shared.stackChartGroupRows(rows, caps, 'all')).toHaveLength(90);
    expect(shared.stackChartGroupTitle('all')).toBe('Todas por Marketcap');
    expect(shared.STACK_CHART_DEFAULT_GROUP).toBe(20);
    expect(shared.STACK_CHART_Y_TICKS).toEqual([0, 20, 40, 60, 80, 100]);
    expect(shared.stackChartYRatio(-10)).toBe(1);
    expect(shared.stackChartYRatio(0)).toBe(1);
    expect(shared.stackChartYRatio(25)).toBe(0.75);
    expect(shared.stackChartYRatio(100)).toBe(0);
    expect(shared.stackChartYRatio(120)).toBe(0);
    expect(shared.stackChartEmptyMessage(true)).toBe('Carregando…');
    expect(shared.stackChartEmptyMessage(false)).toBe('Nenhuma cripto disponível');
  });

  it('os estilos compartilhados continuam no CSS', () => {
    for (const s of [
      '.stack-chart', '.stack-chart-plot', '.stack-chart-grid', '.stack-chart-grid.h', '.stack-chart-grid.v',
      '.stack-chart-tick', '.stack-chart-tick.x', '.stack-chart-tick.y', '.stack-chart-axis-label',
      '.stack-chart-axis-label.x', '.stack-chart-axis-label.y', '.stack-chart-circles',
      '.stack-chart-empty', '.stack-chart-empty[hidden]', '.stack-chart-toolbar', '.stack-chart-selection',
      '.stack-chart-groups', '.stack-chart-toolbar #zone-chart-selection', '#zone-chart-detail.stack-chart-detail',
    ]) expect(selectors, s).toContain(s);
  });

  it('as outras telas continuam sendo redesenhadas ao redimensionar e ao atualizar os dados', () => {
    const live = [
      'if (zoneChartOpen) renderZoneChart();',
      'if (vsBtcChartOpen) renderVsBtcChart();',
      'if (expectationReservoirOpen) renderExpectationReservoir();',
    ];
    const resize = between(renderer, between(renderer, 'function stackEl(', '\n}\n') + '\n}\n', 'function applyZoneAura(');
    const render = fn('renderUnsafe');
    const marketCap = between(renderer, '.getMarketCaps()', 'window.seism.getSnapshot()');
    expect(resize).toContain("window.addEventListener('resize'");
    for (const text of live) {
      expect(resize, text).toContain(text);
      expect(render, text).toContain(text);
      expect(marketCap, text).toContain(text);
    }
    for (const block of [render, marketCap]) {
      expect(block).toContain('if (reservoirOpen) renderReservoir(false);');
      expect(block).toContain('if (accOpen) renderAccumulationReservoir();');
    }
  });

  it('os demais modais têm botão de abertura e eventos próprios', () => {
    const modals = [
      ['market-accumulation', 'accumulation-reservoir-modal', "accumulationBtn.addEventListener('click', () => openAccumulationReservoir());", "accCloseBtn.addEventListener('click', () => closeAccumulationReservoir());"],
      ['market-expectation', 'expectation-reservoir-modal', "expectationBtn.addEventListener('click', () => openExpectationReservoir());", "expectationCloseBtn.addEventListener('click', () => closeExpectationReservoir());"],
      ['market-vs-btc', 'vs-btc-chart-modal', "vsBtcBtn.addEventListener('click', () => openVsBtcChart());", "vsBtcCloseBtn.addEventListener('click', () => closeVsBtcChart());"],
      ['market-weather', 'reservoir-modal', "weatherBox.addEventListener('click', () => openReservoir());", "reservoirCloseBtn.addEventListener('click', () => closeReservoir());"],
    ];
    for (const [button, modal, open, close] of modals) {
      expect(html, button).toContain('id="' + button + '"');
      expect(html, modal).toContain('id="' + modal + '"');
      expect(renderer, open).toContain(open);
      expect(renderer, close).toContain(close);
    }
  });

  it('a tabela, o rastreamento de movimento, os sinais e o alarme continuam presentes', () => {
    expect(fn('setAccumulationCell')).toContain('accumulationStackIcon(levels)');
    expect(selectorTokens.has('.accumulation-stack')).toBe(true);
    const snapshot = between(renderer, 'window.seism.onSnapshot(', '// Marketcap: pedido uma única vez');
    expect(snapshot).toContain('trackReservoirMovement(snap);');
    expect(snapshot).toContain('checkMarketSoundAlarm(snap);');
    const track = fn('trackReservoirMovement');
    expect(track).toContain('movementTracker.setTimeframe(snap.timeframe);');
    expect(track).toContain('movementTracker.update(snap.rows);');
    const acc = fn('renderAccumulationReservoir');
    for (const name of ['isNearSignalInAccumulationReservoir', 'accumulationReservoirDivergence', 'accumulationReservoirConfluence']) {
      expect(acc, name).toContain(name + '(');
    }
    expect(renderer).toContain('expectationReservoirDivergence(row)');
  });
});
