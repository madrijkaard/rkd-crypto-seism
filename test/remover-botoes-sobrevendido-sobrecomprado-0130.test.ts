import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import * as ts from 'typescript';
import { filterRows, parseFilterTerms } from '../app/shared/table-filter';
import { filterSupportResistance } from '../app/shared/support-resistance-share';
import { filterMarketSignals, formatSignalSharePct } from '../app/shared/market-signal-share';
import { sortRows } from '../app/shared/table-sort';
import { sortByMarketCap } from '../app/shared/market-cap-sort';
import { rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights';
import { zoneChartShare } from '../app/shared/zone-chart-share';
import type { MonitorRow } from '../app/shared/monitor-types';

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
function between(s: string, a: string, b: string): string {
  const i = s.indexOf(a);
  expect(i, a).toBeGreaterThan(-1);
  const j = s.indexOf(b, i + a.length);
  expect(j, b).toBeGreaterThan(i);
  return s.slice(i, j);
}
const fn = (name: string): string => between(renderer, 'function ' + name + '(', '\n}\n');

const UP = [1, 2, 3, 4, 5];
const DOWN = [8, 7, 6, 5, 4];
const market = (symbol: string, p: number[]): MonitorRow => ({
  symbol, status: 'ok', zone: 5, mostActiveZones: [4, 5, 6], leastActiveZones: [1, 8], path: p,
});
const capSymbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'SUPUSDT', 'RESUSDT', 'XRPUSDT', 'ADABTC'];
const rows: MonitorRow[] = [
  { ...market('RESUSDT', DOWN), zone: 1, mostActiveZones: [7, 3, 2], leastActiveZones: [8, 1] },
  { ...market('XRPUSDT', [1, 2, 3, 4, 5]), zone: 8, mostActiveZones: [5, 6, 7], leastActiveZones: [1, 8] },
  { ...market('BTCUSDT', UP), zone: 8, mostActiveZones: [5, 6, 7], leastActiveZones: [1, 8] },
  { ...market('ETHUSDT', DOWN), zone: 1, mostActiveZones: [4, 5, 6], leastActiveZones: [1, 8] },
  market('SOLUSDT', [1, 2, 3, 4, 5, 4, 3, 2, 1]),
  { ...market('SUPUSDT', UP), zone: 8, mostActiveZones: [7, 3, 2], leastActiveZones: [1, 4] },
  { ...market('ADABTC', [4, 4]), zone: 1, mostActiveZones: [4, 5, 6], leastActiveZones: [1, 8] },
];
const marketCaps = Object.fromEntries(capSymbols.map((s, i) => [s, 1000 - i * 100]));

type State = Partial<Record<'supportOnly' | 'resistanceOnly' | 'bullOnly' | 'bearOnly', boolean>>;
const noResultsRow = { symbol: 'NO_RESULTS' };

function show(input: MonitorRow[], state: State = {}, query = ''): string[] {
  const code = between(fn('renderUnsafe'), '  const ordered = ', '  // Spec 0098:');
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let children: string[] = [];
  const ctx = {
    snap: { rows: input },
    sortKey: undefined, sortDir: 'asc', zoneVariationState: {}, zoneVariationFillMap: () => ({}),
    sortRows, sortByMarketCap, marketCaps,
    filterRows, parseFilterTerms, filterSupportResistance, filterMarketSignals,
    filterQuery: query,
    supportOnly: false, resistanceOnly: false, bullOnly: false, bearOnly: false,
    ...state,
    currentOrder: [] as string[],
    views: new Map(input.map((r) => [r.symbol, { tr: { symbol: r.symbol } }])),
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

describe('spec 0130: remoção de Sobrevendido e Sobrecomprado', () => {
  it('remove os botões, os percentuais e as dicas do HTML', () => {
    for (const s of [
      'market-oversold', 'market-overbought', 'market-oversold-icon', 'market-oversold-pct',
      'market-overbought-icon', 'market-overbought-pct', 'Sobrevendido: pelo menos', 'Sobrecomprado: pelo menos',
    ]) expect(html, s).not.toContain(s);
    expect(html).not.toContain('sequential-zones-filter');
    expect(renderer).not.toContain('sequential-zones-filter');
    expect(renderer).not.toContain('sequentialZonesOnly');
    expect(html).toContain('id="market-accumulation"');
    expect(html).toContain('Spec 0130:');
  });

  it('a barra tem 10 indicadores na ordem, com a Previsão do Tempo por último', () => {
    const levels = between(html, '<div id="status-levels"', '<div class="filter">');
    const ids = [...levels.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-accumulation',
      'market-expectation', 'market-layers', 'market-panorama', 'market-taker', 'market-weather',
    ]);
    expect(ids).toHaveLength(10);
  });

  it('remove os módulos e todos os identificadores exclusivos', () => {
    for (const p of ['overbought-oversold-icons', 'sequential-occurrences', 'sequential-share']) {
      expect(fs.existsSync(path.join(root, 'app', 'shared', p + '.ts')), p).toBe(false);
    }
    const removed = /\b(?:OVERBOUGHT_ICON|OVERSOLD_ICON|GAUGE_ARC|overboughtBtn|oversoldBtn|overboughtOnly|oversoldOnly|overboughtPctEl|oversoldPctEl|renderDirectionShare|syncDirectionButtons|sequentialOccurrencesShare|filterSequentialOccurrences|filterSequentialDirection|matchesOverbought|matchesOversold|matchesOverboughtTwice|matchesOversoldTwice|limitSequentialRuns)\b|direction-toggle|overbought-toggle|oversold-toggle/g;
    for (const p of [...walk('app'), 'static/index.html', 'static/styles.css']) {
      expect(read(p).match(removed) ?? [], p).toEqual([]);
    }
  });
});

describe('spec 0130: filtros restantes da tabela principal', () => {
  it('sem filtros, mostra todas as linhas ordenadas, com ou sem sobrecompra e sobrevenda', () => {
    expect(show(rows)).toEqual(capSymbols);
  });

  it('busca por texto mostra as paridades de qualquer termo separado por vírgula', () => {
    expect(show(rows, {}, 'eth, sol')).toEqual(['ETHUSDT', 'SOLUSDT']);
  });

  it('Suporte e Resistência combinam com OR entre si', () => {
    expect(show(rows, { supportOnly: true })).toEqual(['SUPUSDT']);
    expect(show(rows, { resistanceOnly: true })).toEqual(['RESUSDT']);
    expect(show(rows, { supportOnly: true, resistanceOnly: true })).toEqual(['SUPUSDT', 'RESUSDT']);
  });

  it('Touro e Urso combinam com OR entre si', () => {
    expect(show(rows, { bullOnly: true })).toEqual(['BTCUSDT', 'XRPUSDT']);
    expect(show(rows, { bearOnly: true })).toEqual(['ETHUSDT', 'ADABTC']);
    expect(show(rows, { bullOnly: true, bearOnly: true })).toEqual(['BTCUSDT', 'ETHUSDT', 'XRPUSDT', 'ADABTC']);
  });

  it('texto, Suporte/Resistência e Touro/Urso combinam com AND', () => {
    expect(show(rows, { supportOnly: true, resistanceOnly: true }, 'res, btc')).toEqual(['RESUSDT']);
    expect(show(rows, { supportOnly: true, bullOnly: true })).toEqual(['NO_RESULTS']);
    expect(show(rows, { resistanceOnly: true }, 'sup')).toEqual(['NO_RESULTS']);
    expect(show(rows, { bullOnly: true, bearOnly: true }, 'eth, xrp')).toEqual(['ETHUSDT', 'XRPUSDT']);

    const code = fn('renderUnsafe');
    const stages = [
      'const textFiltered = filterRows(ordered, filterQuery);',
      'const srFiltered = filterSupportResistance(textFiltered, supportOnly, resistanceOnly);',
      'const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);',
    ].map((stage) => code.indexOf(stage));
    expect(stages[0]).toBeGreaterThan(-1);
    expect(stages[1]).toBeGreaterThan(stages[0]);
    expect(stages[2]).toBeGreaterThan(stages[1]);
  });

  it('mostra "Nenhuma paridade encontrada" somente com algum filtro ativo', () => {
    expect(show(rows, {}, 'inexistente')).toEqual(['NO_RESULTS']);
    expect(show([], { supportOnly: true })).toEqual(['NO_RESULTS']);
    expect(show([], { resistanceOnly: true })).toEqual(['NO_RESULTS']);
    expect(show([], { bullOnly: true })).toEqual(['NO_RESULTS']);
    expect(show([], { bearOnly: true })).toEqual(['NO_RESULTS']);
    expect(show([], {})).toEqual([]);
    expect(show([], {}, ' , ')).toEqual([]);
  });
});

describe('spec 0130: preservação', () => {
  it('mantém os outros quatro filtros e os estilos compartilhados', () => {
    for (const id of ['market-bull', 'market-bear', 'market-support', 'market-resistance']) {
      expect(html).toMatch(new RegExp('<button[^>]*id="' + id + '"[^>]*aria-pressed="false"'));
    }
    for (const v of ['bullBox', 'bearBox', 'supportBox', 'resistanceBox']) {
      expect(renderer).toContain(v + ".addEventListener('click'");
    }
    for (const c of ['.sr-toggle', '.support-toggle', '.resistance-toggle', '.signal-toggle', '.bull-toggle', '.bear-toggle', '.signal-share', '.signal-share-icon', '.signal-share-pct', '.signal-share.neutral .signal-share-pct']) {
      expect(css, c).toContain(c);
    }
    expect(formatSignalSharePct(undefined)).toBe('—');
    expect(formatSignalSharePct(100 / 3)).toBe('33%');
  });

  it('mantém os contornos, as cores das linhas, a lateralização e a coluna Extremo', () => {
    const h = zoneHighlights([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(h.sequentialUp).toEqual([0, 1, 2, 3, 4]);
    expect(h.sequentialDown).toEqual([4, 5, 6, 7, 8]);
    expect(rowHighlightClass(market('A', UP))).toBe('row-seq-up');
    expect(rowHighlightClass(market('A', DOWN))).toBe('row-seq-down');
    expect(rowHighlightClass(market('A', [3, 4, 3, 4, 3, 4, 3, 4, 3, 4]))).toBe('row-rep-5x');
    expect(fn('applyZoneAura')).toContain("isSequential ? 'Sobrecompra/Sobrevenda' : ''");
    expect(html).toMatch(/<th data-key="lastExtreme"[^>]*>Extremo /);
  });

  it('mantém a tela Criptos em Sobrecompra ou Sobrevenda e o alarme sonoro', () => {
    expect(html).toMatch(/<button[^>]*id="market-layers"[^>]*aria-controls="zone-chart-modal"/);
    expect(html).toContain('id="zone-chart-modal"');
    expect(fn('renderUnsafe')).toContain('renderZoneChartShare(snap)');
    expect(zoneChartShare([])).toEqual({ total: 0, blueCount: 0, bluePct: undefined, orangeCount: 0, orangePct: undefined });
    expect(fn('checkMarketSoundAlarm')).toContain('marketSoundAlarmGate.check(snap.rows, Date.now())');
  });

  it('atualiza o README sem remover a documentação das funcionalidades preservadas', () => {
    expect(readme).not.toContain('| "Sobrecomprado" and "Sobrevendido" buttons |');
    expect(readme).toContain('the four filter buttons of the status line ("Bull", "Bear", "Support" and "Resistance")');
    expect(readme).toContain('Criptos em Sobrecompra ou Sobrevenda');
    expect(readme).toContain('10 indicators appear in this order');
    const start = readme.indexOf('10 indicators appear in this order');
    const end = readme.indexOf(' The "Zona de Acumulação" button replaced', start);
    expect(end).toBeGreaterThan(start);
    const list = readme.slice(start, end);
    const order = ['the bull and bear icons', 'the Support and Resistance percentages', 'the "Zona de Acumulação" button', 'the "Acumulação em 2 Zonas mais Ativas" button', 'the layers button', 'the BTCUSDT panorama button', 'the market buy and sell aggression button', 'the market weather'];
    const positions = order.map((s) => list.indexOf(s));
    for (const p of positions) expect(p).toBeGreaterThan(-1);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});
