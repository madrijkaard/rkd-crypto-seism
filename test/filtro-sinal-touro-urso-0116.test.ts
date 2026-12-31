import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import * as ts from 'typescript';
import {
  filterMarketSignals,
  formatSignalSharePct,
  marketSignalShare,
  signalFilterTooltip,
  syncSignalFilterButton,
} from '../app/shared/market-signal-share';
import { marketSignal } from '../app/shared/market-signal';
import { filterRows, parseFilterTerms } from '../app/shared/table-filter';
import { filterSequentialOccurrences } from '../app/shared/sequential-occurrences';
import { filterSupportResistance } from '../app/shared/support-resistance-share';
import { sortRows } from '../app/shared/table-sort';
import { marketCapRankMap, sortByMarketCap } from '../app/shared/market-cap-sort';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const between = (text: string, start: string, end: string): string => {
  const a = text.indexOf(start);
  expect(a, start).toBeGreaterThanOrEqual(0);
  const b = text.indexOf(end, a + start.length);
  expect(b, end).toBeGreaterThan(a);
  return text.slice(a, b);
};
const fn = (name: string): string => between(renderer, 'function ' + name + '(', '\n}\n') + '\n}\n';

const row = (symbol: string, zone: number, mostActiveZones: number[], leastActiveZones: number[]): MonitorRow => ({
  symbol, status: 'ok', zone, mostActiveZones, leastActiveZones,
});
const bull = (symbol: string): MonitorRow => row(symbol, 8, [5, 6, 7], [1, 8]);
const bear = (symbol: string): MonitorRow => row(symbol, 1, [4, 5, 6], [1, 8]);
const neutral = (symbol: string): MonitorRow => row(symbol, 5, [4, 5, 6], [1, 8]);

const btc = bull('BTCUSDT');
const eth = bear('ETHUSDT');
const sol = bull('SOLUSDT');
const btcx = neutral('BTCXUSDT');
const ALL = [btc, eth, sol, btcx];
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);
const activeFilters: [boolean, boolean][] = [[true, false], [false, true], [true, true]];

function fakeButton(cls: string) {
  const classes = new Set(['signal-share', 'signal-toggle', cls, 'neutral']);
  const attrs = new Map<string, string>([['aria-pressed', 'false']]);
  const listeners = new Map<string, (() => void)[]>();
  return {
    title: '',
    textContent: '',
    classes,
    attrs,
    listeners,
    setAttribute(name: string, value: string) { attrs.set(name, value); },
    classList: {
      toggle(name: string, force?: boolean) {
        const on = force ?? !classes.has(name);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
    addEventListener(event: string, cb: () => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), cb]);
    },
    click() { for (const cb of listeners.get('click') ?? []) cb(); },
  };
}

interface Harness {
  clickBull(): void;
  clickBear(): void;
  state(): [boolean, boolean];
  setRows(rows: MonitorRow[] | undefined): void;
  renderSignalShare(rows: MonitorRow[]): void;
  renders(): number;
}

function harness(initial?: MonitorRow[]) {
  const bullBox = fakeButton('bull-toggle');
  const bearBox = fakeButton('bear-toggle');
  const bullPct = { textContent: '' };
  const bearPct = { textContent: '' };
  const ctx = {
    bullBox, bearBox, bullPct, bearPct,
    snapshot: initial ? { rows: initial } : undefined,
    marketSignalShare, formatSignalSharePct, signalFilterTooltip, syncSignalFilterButton,
    count: 0,
  };
  const code = [
    "let bullOnly = false;\nlet bearOnly = false;",
    fn('setShareText'),
    fn('setTip'),
    fn('renderSignalShare'),
    between(renderer, 'function syncSignalFilterButtons(', '// Spec 0044: ícone clicável de Sobrecomprado'),
    'function render() { count++; }',
    'this.api = {',
    '  clickBull: function () { bullBox.click(); },',
    '  clickBear: function () { bearBox.click(); },',
    '  state: function () { return [bullOnly, bearOnly]; },',
    '  setRows: function (rows) { snapshot = rows ? { rows: rows } : undefined; },',
    '  renderSignalShare: renderSignalShare,',
    '  renders: function () { return count; },',
    '};',
  ].join('\n');
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = vm.createContext({ ...ctx });
  vm.runInContext(js, context);
  return { api: (context as unknown as { api: Harness }).api, bullBox, bearBox, bullPct, bearPct };
}

describe('spec 0116: filterMarketSignals', () => {
  it('as linhas de exemplo têm os sinais esperados', () => {
    expect(ALL.map(marketSignal)).toEqual(['bull', 'bear', 'bull', undefined]);
  });

  it('sem filtro, devolve uma cópia de todas as linhas', () => {
    const rows: MonitorRow[] = [
      ...ALL,
      { ...bull('L'), status: 'loading' },
      { ...bear('U'), status: 'unavailable' },
      { ...bull('E'), status: 'error' },
    ];
    const out = filterMarketSignals(rows, false, false);
    expect(out).toEqual(rows);
    expect(out).not.toBe(rows);
  });

  it('Touro mostra compras, Urso mostra vendas e os dois mostram a união', () => {
    expect(syms(filterMarketSignals(ALL, true, false))).toEqual(['BTCUSDT', 'SOLUSDT']);
    expect(syms(filterMarketSignals(ALL, false, true))).toEqual(['ETHUSDT']);
    expect(syms(filterMarketSignals(ALL, true, true))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
  });

  it('exclui linhas loading, unavailable e error e dados incompletos', () => {
    const rows: MonitorRow[] = [...ALL, { symbol: 'EMPTY', status: 'ok' }, { ...btc, symbol: 'PARTIAL', leastActiveZones: undefined }];
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      rows.push({ ...bull('B-' + st), status: st }, { ...bear('S-' + st), status: st });
    }
    expect(syms(filterMarketSignals(rows, true, false))).toEqual(['BTCUSDT', 'SOLUSDT']);
    expect(syms(filterMarketSignals(rows, false, true))).toEqual(['ETHUSDT']);
    expect(syms(filterMarketSignals(rows, true, true))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
  });

  it('preserva a ordem, não altera a entrada e bate com os percentuais', () => {
    const rows = [sol, btcx, eth, btc];
    const copy = JSON.stringify(rows);
    const share = marketSignalShare(rows);
    expect(syms(filterMarketSignals(rows, true, true))).toEqual(['SOLUSDT', 'ETHUSDT', 'BTCUSDT']);
    expect(filterMarketSignals(rows, true, false)).toHaveLength(share.bullCount);
    expect(filterMarketSignals(rows, false, true)).toHaveLength(share.bearCount);
    expect(filterMarketSignals(rows, true, true)).toHaveLength(share.bullCount + share.bearCount);
    filterMarketSignals(rows, false, false);
    expect(JSON.stringify(rows)).toBe(copy);
    expect(filterMarketSignals(rows, true, false)[0]).toBe(sol);
  });
});

describe('spec 0116: combinação, ordenação e ranking', () => {
  it('combina com o filtro de texto por E', () => {
    const text = (q: string) => filterRows(ALL, q);
    expect(syms(filterMarketSignals(text(' BTC, eth ,'), true, false))).toEqual(['BTCUSDT']);
    expect(syms(filterMarketSignals(text(' BTC, eth ,'), false, true))).toEqual(['ETHUSDT']);
    expect(syms(filterMarketSignals(text(' BTC, eth ,'), true, true))).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(filterMarketSignals(text('sol'), false, true)).toEqual([]);
  });

  it('faz interseção com Sobrecomprado e Sobrevendido', () => {
    const rows = [
      { ...btc, path: [1, 2, 3, 4, 5] },
      { ...eth, path: [5, 4, 3, 2, 1] },
      sol,
      { ...btcx, path: [1, 2, 3, 4, 5] },
    ];
    const combine = (over: boolean, under: boolean, b: boolean, s: boolean) =>
      syms(filterMarketSignals(filterSequentialOccurrences(rows, over, under), b, s));
    expect(combine(true, false, true, false)).toEqual(['BTCUSDT']);
    expect(combine(true, false, false, true)).toEqual([]);
    expect(combine(false, true, false, true)).toEqual(['ETHUSDT']);
    expect(combine(false, true, true, false)).toEqual([]);
    expect(combine(true, true, true, true)).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(combine(false, false, true, false)).toEqual(['BTCUSDT', 'SOLUSDT']);
  });

  it('faz interseção com Suporte e Resistência, que fica vazia', () => {
    const rows = [...ALL, row('SUPUSDT', 7, [1, 2, 3], [1, 8]), row('RESUSDT', 2, [6, 7, 8], [1, 8])];
    for (const [support, resistance] of activeFilters) {
      const sr = filterSupportResistance(rows, support, resistance);
      expect(sr.length).toBeGreaterThan(0);
      expect(filterMarketSignals(sr, false, false)).toEqual(sr);
      for (const [b, s] of activeFilters) expect(filterMarketSignals(sr, b, s)).toEqual([]);
    }
  });

  it('mantém a ordenação e o ranking original por marketcap', () => {
    const rows = [sol, btcx, eth, btc];
    expect(syms(filterMarketSignals(sortRows(rows, 'symbol', 'asc'), true, true))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
    expect(syms(filterMarketSignals(sortRows(rows, 'symbol', 'desc'), true, false))).toEqual(['SOLUSDT', 'BTCUSDT']);
    expect(syms(filterMarketSignals(sortRows(rows, 'signal', 'asc'), true, true))).toEqual(['ETHUSDT', 'BTCUSDT', 'SOLUSDT']);
    expect(syms(filterMarketSignals(sortRows(rows, 'signal', 'desc'), true, true))).toEqual(['BTCUSDT', 'SOLUSDT', 'ETHUSDT']);

    const caps = { BTCXUSDT: 400, SOLUSDT: 300, ETHUSDT: 200, BTCUSDT: 100 };
    const ranks = marketCapRankMap(rows, caps);
    const filtered = filterMarketSignals(sortByMarketCap(rows, caps), true, false);
    expect(syms(filtered)).toEqual(['SOLUSDT', 'BTCUSDT']);
    expect(filtered.map((r) => ranks.get(r.symbol))).toEqual([2, 4]);
    expect(fn('renderUnsafe')).toContain('const marketCapRanks = marketCapRankMap(snap.rows, marketCaps);');
  });
});

describe('spec 0116: botões, CSS e dicas', () => {
  it('Touro e Urso são botões nativos no início da linha de status, com os mesmos filhos', () => {
    const levels = between(html, '<div id="status-levels"', '</div>');
    for (const [name, kind] of [['bull', 'compra'], ['bear', 'venda']]) {
      const tip = 'Calculando… · Filtrar criptos com sinal de ' + kind;
      expect(levels).toContain(
        '<button type="button" id="market-' + name + '" class="signal-share signal-toggle ' + name + '-toggle" aria-pressed="false" aria-controls="rows" title="' + tip + '" aria-label="' + tip + '">' +
        '<span id="market-' + name + '-icon" class="signal-share-icon"></span><span id="market-' + name + '-pct" class="signal-share-pct">—</span></button>',
      );
      expect(html).not.toContain('<span id="market-' + name + '"');
    }
    expect(levels).toContain('<!-- Spec 0116');
    const positions = ['market-bull', 'market-bear', 'market-support'].map((id) => levels.indexOf('id="' + id + '"'));
    expect(positions[0]).toBeGreaterThan(-1);
    expect(positions[1]).toBeGreaterThan(positions[0]);
    expect(positions[2]).toBeGreaterThan(positions[1]);
    expect(html).toContain('<tbody id="rows">');
  });

  it('sincroniza aria-pressed e active preservando as outras classes', () => {
    for (const cls of ['bull-toggle', 'bear-toggle']) {
      const el = fakeButton(cls);
      syncSignalFilterButton(el, true);
      expect(el.attrs.get('aria-pressed')).toBe('true');
      expect([...el.classes].sort()).toEqual(['active', cls, 'neutral', 'signal-share', 'signal-toggle'].sort());
      syncSignalFilterButton(el, false);
      expect(el.attrs.get('aria-pressed')).toBe('false');
      expect([...el.classes].sort()).toEqual([cls, 'neutral', 'signal-share', 'signal-toggle'].sort());
    }
  });

  it('cada clique alterna somente o próprio botão e redesenha', () => {
    const h = harness(ALL);
    expect(h.api.state()).toEqual([false, false]);
    h.api.clickBull();
    expect(h.api.state()).toEqual([true, false]);
    expect(h.bullBox.attrs.get('aria-pressed')).toBe('true');
    expect(h.bearBox.attrs.get('aria-pressed')).toBe('false');
    expect(h.bullBox.title).toBe('Sinais de compra (Touro): 2/4 (50%) · Remover filtro de criptos com sinal de compra');
    h.api.clickBear();
    expect(h.api.state()).toEqual([true, true]);
    expect(h.bearBox.classes.has('active')).toBe(true);
    h.api.clickBull();
    expect(h.api.state()).toEqual([false, true]);
    expect(h.bullBox.classes.has('active')).toBe(false);
    expect(h.bullBox.title).toBe('Sinais de compra (Touro): 2/4 (50%) · Filtrar criptos com sinal de compra');
    h.api.clickBear();
    expect(h.api.state()).toEqual([false, false]);
    expect(h.api.renders()).toBe(4);
  });

  it('clique antes do primeiro snapshot liga o botão e atualiza a dica de carregamento', () => {
    const h = harness();
    h.api.clickBear();
    expect(h.api.state()).toEqual([false, true]);
    expect(h.bearBox.attrs.get('aria-pressed')).toBe('true');
    expect(h.bearBox.title).toBe('Calculando… · Remover filtro de criptos com sinal de venda');
    h.api.setRows(ALL);
    h.api.renderSignalShare(ALL);
    expect(h.bearBox.title).toBe('Sinais de venda (Urso): 1/4 (25%) · Remover filtro de criptos com sinal de venda');
    expect(h.bearBox.attrs.get('aria-label')).toBe(h.bearBox.title);
    expect(h.bullPct.textContent).toBe('50%');
    expect(h.bearPct.textContent).toBe('25%');
  });

  it('usa somente cliques nativos, uma vez por botão, fora da renderização', () => {
    expect(renderer).toContain("const bullBox = $<HTMLButtonElement>('#market-bull');");
    expect(renderer).toContain("const bearBox = $<HTMLButtonElement>('#market-bear');");
    for (const box of ['bullBox', 'bearBox']) {
      expect(renderer.match(new RegExp(box + '\\.addEventListener\\(', 'g'))).toHaveLength(1);
      expect(renderer).toContain(box + ".addEventListener('click'");
      expect(fn('renderUnsafe')).not.toContain(box + '.addEventListener');
      expect(renderer).not.toMatch(new RegExp(box + '\\.(disabled|tabIndex|innerHTML|outerHTML)\\s*='));
    }
    expect(renderer).toContain('bullIcon.innerHTML = SIGNAL_ICONS.bull;');
    expect(renderer).toContain('bearIcon.innerHTML = SIGNAL_ICONS.bear;');
  });

  it('CSS: cursor, hover, estados ativos e foco visível', () => {
    expect(css).toContain('.signal-toggle { background: none; border: 1px solid transparent; border-radius: 6px; padding: 2px 4px; margin: -2px -4px; font: inherit; cursor: pointer; }');
    const bullHover = '.bull-toggle:hover { background: rgba(38, 166, 154, 0.12); }';
    const bearHover = '.bear-toggle:hover { background: rgba(239, 83, 80, 0.12); }';
    const bullActive = '.bull-toggle.active, .bull-toggle[aria-pressed="true"] { background: rgba(38, 166, 154, 0.18); border-color: #26a69a; }';
    const bearActive = '.bear-toggle.active, .bear-toggle[aria-pressed="true"] { background: rgba(239, 83, 80, 0.18); border-color: #ef5350; }';
    for (const rule of [bullHover, bearHover, bullActive, bearActive]) expect(css).toContain(rule);
    expect(css.indexOf(bullActive)).toBeGreaterThan(css.indexOf(bullHover));
    expect(css.indexOf(bearActive)).toBeGreaterThan(css.indexOf(bearHover));
    expect(css).toContain('.signal-toggle:focus-visible { outline: 1px solid var(--accent); outline-offset: 1px; }');
  });

  it('dicas ativas, inativas e durante o carregamento', () => {
    const rows = Array.from({ length: 136 }, (_, i) => i < 12 ? bull('B' + i) : i < 32 ? bear('S' + i) : neutral('N' + i));
    const share = marketSignalShare(rows);
    expect(signalFilterTooltip(share, 'bull', false)).toBe('Sinais de compra (Touro): 12/136 (9%) · Filtrar criptos com sinal de compra');
    expect(signalFilterTooltip(share, 'bear', false)).toBe('Sinais de venda (Urso): 20/136 (15%) · Filtrar criptos com sinal de venda');
    expect(signalFilterTooltip(share, 'bull', true)).toBe('Sinais de compra (Touro): 12/136 (9%) · Remover filtro de criptos com sinal de compra');
    expect(signalFilterTooltip(share, 'bear', true)).toBe('Sinais de venda (Urso): 20/136 (15%) · Remover filtro de criptos com sinal de venda');
    for (const empty of [undefined, marketSignalShare([])]) {
      expect(signalFilterTooltip(empty, 'bull', false)).toBe('Calculando… · Filtrar criptos com sinal de compra');
      expect(signalFilterTooltip(empty, 'bear', false)).toBe('Calculando… · Filtrar criptos com sinal de venda');
      expect(signalFilterTooltip(empty, 'bull', true)).toBe('Calculando… · Remover filtro de criptos com sinal de compra');
      expect(signalFilterTooltip(empty, 'bear', true)).toBe('Calculando… · Remover filtro de criptos com sinal de venda');
    }
  });
});

type FilterState = Partial<Record<'bullOnly' | 'bearOnly' | 'supportOnly' | 'resistanceOnly' | 'overboughtOnly' | 'oversoldOnly', boolean>>;
const noResultsRow = { symbol: 'NO_RESULTS' };

function show(rows: MonitorRow[], state: FilterState = {}, query = ''): string[] {
  const code = between(fn('renderUnsafe'), '  const ordered = ', '  // Spec 0098:');
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let children: string[] = [];
  const ctx = {
    snap: { rows },
    sortKey: undefined, sortDir: 'asc', zoneVariationState: {}, zoneVariationFillMap: () => ({}),
    sortRows, sortByMarketCap, marketCaps: {},
    filterRows, parseFilterTerms, filterSequentialOccurrences, filterSupportResistance, filterMarketSignals,
    filterQuery: query,
    overboughtOnly: false, oversoldOnly: false, supportOnly: false, resistanceOnly: false,
    bullOnly: false, bearOnly: false,
    ...state,
    currentOrder: [] as string[],
    views: new Map(rows.map((r) => [r.symbol, { tr: { symbol: r.symbol } }])),
    document: {
      createDocumentFragment: () => {
        const items: { symbol: string }[] = [];
        return { items, appendChild: (item: { symbol: string }) => items.push(item) };
      },
    },
    noResultsRow,
    tbody: { replaceChildren: (frag: { items: { symbol: string }[] }) => { children = frag.items.map((i) => i.symbol); } },
  };
  vm.runInNewContext(js, ctx);
  return children;
}

describe('spec 0116: atualização da tabela e duração', () => {
  it('reaplica o mesmo filtro aos ciclos sucessivos', () => {
    const x = (r: MonitorRow) => [r, eth];
    const onlyBull = { bullOnly: true };
    expect(show(x(neutral('XUSDT')), onlyBull)).toEqual(['NO_RESULTS']);
    expect(show(x(bull('XUSDT')), onlyBull)).toEqual(['XUSDT']);
    expect(show(x(bear('XUSDT')), onlyBull)).toEqual(['NO_RESULTS']);
    expect(show(x(bear('XUSDT')), { bullOnly: true, bearOnly: true })).toEqual(['XUSDT', 'ETHUSDT']);
    expect(show(x(bull('XUSDT')), { bearOnly: true })).toEqual(['ETHUSDT']);
    expect(show(x(neutral('XUSDT')), { bullOnly: true, bearOnly: true })).toEqual(['ETHUSDT']);
    expect(show(x(neutral('XUSDT')))).toEqual(['XUSDT', 'ETHUSDT']);
  });

  it('renderiza o filtro como última etapa e sincroniza os botões em cada renderUnsafe', () => {
    const r = fn('renderUnsafe');
    const chain = [
      'const ordered = ',
      'const textFiltered = filterRows(ordered, filterQuery);',
      'const sequentialFiltered = filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly);',
      'const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);',
      'const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);',
    ].map((s) => r.indexOf(s));
    for (const p of chain) expect(p).toBeGreaterThan(-1);
    expect([...chain].sort((a, b) => a - b)).toEqual(chain);
    expect(r).toContain('syncSignalFilterButtons();');
    const snapshotEvent = between(renderer, 'window.seism.onSnapshot(', '\n});');
    expect(snapshotEvent).toContain('snapshot = snap;');
    expect(snapshotEvent).toContain('render();');
  });

  it('mantém o filtro ao trocar o tempo gráfico e não o persiste', () => {
    const tf = between(renderer, "tfSelect.addEventListener('change'", '\n});');
    expect(tf).not.toMatch(/bullOnly|bearOnly/);
    expect(renderer).toContain('let bullOnly = false;');
    expect(renderer).toContain('let bearOnly = false;');
    expect(renderer.match(/\bbullOnly\s*=(?!=)/g)).toHaveLength(2);
    expect(renderer.match(/\bbearOnly\s*=(?!=)/g)).toHaveLength(2);
    for (const line of renderer.split('\n').filter((l) => /localStorage|sessionStorage/.test(l))) {
      expect(line).not.toMatch(/bullOnly|bearOnly|bullBox|bearBox/);
    }
    const controls = between(renderer, 'function syncSignalFilterButtons(', '// Spec 0044: ícone clicável de Sobrecomprado');
    expect(controls).not.toMatch(/localStorage|sessionStorage|persist|save/i);
  });
});

describe('spec 0116: tabela sem resultados', () => {
  it('reutiliza a mensagem existente quando só o Touro ou o Urso está ativo', () => {
    expect(filterMarketSignals([], true, true)).toEqual([]);
    expect(filterMarketSignals([btcx], true, false)).toEqual([]);
    expect(filterMarketSignals([btcx], false, true)).toEqual([]);
    expect(show([btcx], { bullOnly: true })).toEqual(['NO_RESULTS']);
    expect(show([btcx], { bearOnly: true })).toEqual(['NO_RESULTS']);
    expect(show([], { bullOnly: true, bearOnly: true })).toEqual(['NO_RESULTS']);
    expect(show(ALL, { bullOnly: true, supportOnly: true })).toEqual(['NO_RESULTS']);
    expect(show(ALL, { bullOnly: true }, 'sol')).toEqual(['SOLUSDT']);
    expect(show([], {})).toEqual([]);
    expect(renderer).toContain('const filterActive = parseFilterTerms(filterQuery).length > 0 || overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;');
    expect(renderer).toContain('const noResults = visible.length === 0 && filterActive;');
    const message = between(renderer, 'const noResultsRow = ', '})();');
    expect(message).toContain("tr.className = 'no-results';");
    expect(message).toContain("td.textContent = 'Nenhuma paridade encontrada';");
  });
});

describe('spec 0116: demais elementos', () => {
  it('modais, percentuais e alarme não dependem do filtro de sinal', () => {
    for (const name of ['renderReservoir', 'renderAccumulationReservoir', 'renderStackChart', 'renderZoneChart', 'renderVsBtcChart', 'renderExpectationReservoir', 'renderSignalShare', 'checkMarketSoundAlarm']) {
      const body = fn(name);
      expect(body, name).not.toMatch(/\bvisible\b|filterMarketSignals/);
      if (name !== 'renderSignalShare') expect(body, name).not.toMatch(/bullOnly|bearOnly/);
    }
    const r = fn('renderUnsafe');
    expect(r).toContain('renderSignalShare(snap.rows);');
    expect(r).toContain('renderWeather(snap.rows);');
    expect(fn('checkMarketSoundAlarm')).toContain('marketSoundAlarmGate.check(snap.rows, Date.now())');
    const controls = between(renderer, 'function syncSignalFilterButtons(', '// Spec 0044: ícone clicável de Sobrecomprado');
    expect(controls).not.toMatch(/Alarm|Modal|Open\s*=/);
    expect(fn('updateView')).toContain('setSignal(v.signal, marketSignal(row))');
  });
});
