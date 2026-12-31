import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import * as counts from '../app/shared/accumulation-counts';
import {
  accumulationCounts,
  expectationReservoirCounts,
  accumulationCountsTooltip,
  expectationReservoirCountsTooltip,
  accumulationCountTexts,
} from '../app/shared/accumulation-counts';
import {
  accumulationLevel,
  accumulationReservoirEntries,
  accumulationReservoirDivergence,
  accumulationReservoirConfluence,
} from '../app/shared/accumulation-reservoir';
import {
  expectationLevel,
  expectationReservoirEntries,
  expectationReservoirDivergence,
  expectationReservoirConfluence,
} from '../app/shared/expectation-reservoir';
import { layoutReservoir } from '../app/shared/reservoir-layout';
import { marketSignal } from '../app/shared/market-signal';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const THREE = 'Acumulação em 3 Zonas mais Ativas';
const TWO = 'Acumulação em 2 Zonas mais Ativas';

let seq = 0;
const three = (zone: number | undefined, extra: Partial<MonitorRow> = {}): MonitorRow => ({
  symbol: 'C' + String(++seq) + 'USDT',
  status: 'ok',
  zone,
  mostActiveZones: [5, 3, 4],
  ...extra,
}) as MonitorRow;
const two = (zone: number | undefined, extra: Partial<MonitorRow> = {}): MonitorRow =>
  three(zone, { mostActiveZones: [8, 4, 5], ...extra });

const fn = (name: string): string => {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  return renderer.slice(start, renderer.indexOf('\n}\n', start) + 3);
};

const button = (id: string): string => {
  const at = html.indexOf('id="' + id + '"');
  expect(at, id).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<button', at), html.indexOf('</button>', at) + '</button>'.length);
};

const text = (c: counts.AccumulationCounts) => accumulationCountTexts(c).join(' / ');

describe('spec 0128: contagens da tela de 3 zonas', () => {
  it('conta somente os níveis 5 e 1 e ignora os níveis intermediários', () => {
    const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((z) => three(z));
    expect(rows.map(accumulationLevel)).toEqual([5, 5, 5, 4, 3, 2, 1, 1]);
    expect(accumulationCounts(rows)).toEqual({ top: 3, bottom: 2, available: true });
  });

  it('ignora criptos com sinal de compra ou venda, linhas não ok, zonas inválidas e zonas não vizinhas', () => {
    const bull = three(8, { leastActiveZones: [7, 8] });
    const bear = three(1, { leastActiveZones: [1, 2] });
    expect(marketSignal(bull)).toBe('bull');
    expect(marketSignal(bear)).toBe('bear');
    const ignored = [
      bull,
      bear,
      ...(['loading', 'error', 'unavailable'] as RowStatus[]).flatMap((status) => [
        three(7, { status }),
        three(1, { status }),
      ]),
      three(undefined),
      three(0),
      three(9),
      three(8, { mostActiveZones: [2, 4, 5] }),
      three(1, { mostActiveZones: [1, 4, 8] }),
      three(7, { mostActiveZones: undefined }),
    ];
    expect(accumulationCounts(ignored)).toEqual({ top: 0, bottom: 0, available: true });
    expect(accumulationCounts([three(7), three(2), ...ignored])).toEqual({ top: 1, bottom: 1, available: true });
  });

  it('inclui divergência e confluência nos dois níveis', () => {
    const divTop = three(7, { leastActiveZones: [1, 2] });
    const divBottom = three(1, { leastActiveZones: [7, 8] });
    const conTop = three(6, { leastActiveZones: [7, 8] });
    const conBottom = three(1, { leastActiveZones: [2, 3], mostActiveZones: [4, 5, 6] });
    expect([divTop, divBottom].map(accumulationReservoirDivergence)).toEqual(['level5', 'level1']);
    expect([conTop, conBottom].map(accumulationReservoirConfluence)).toEqual(['level5', 'level1']);
    expect(accumulationCounts([three(7), three(8), divTop, three(1), divBottom]))
      .toEqual({ top: 3, bottom: 2, available: true });
    expect(accumulationCounts([conTop, conBottom])).toEqual({ top: 1, bottom: 1, available: true });
  });
});

describe('spec 0128: contagens da tela de 2 zonas', () => {
  it('conta Acima e Abaixo e ignora o Meio', () => {
    const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((z) => two(z));
    expect(rows.map(expectationLevel)).toEqual([3, 3, 3, 2, 2, 1, 1, 1]);
    expect(expectationReservoirCounts(rows)).toEqual({ top: 3, bottom: 3, available: true });
  });

  it('não exclui por sinal nesta tela e ignora as linhas que não entram nela', () => {
    const rows = [
      two(7, { leastActiveZones: [6, 7] }),
      two(1, { leastActiveZones: [1, 2] }),
      two(8, { status: 'loading' }),
      two(1, { status: 'error' }),
      two(undefined),
      two(9),
      three(8),
      two(1, { mostActiveZones: [1, 4, 8] }),
    ];
    expect(expectationReservoirCounts(rows)).toEqual({ top: 1, bottom: 1, available: true });
  });

  it('inclui divergência e confluência nos dois compartimentos', () => {
    const divTop = two(7, { leastActiveZones: [1, 2] });
    const divBottom = two(1, { leastActiveZones: [6, 7] });
    const conTop = two(6, { leastActiveZones: [6, 7] });
    const conBottom = two(1, { leastActiveZones: [1, 2] });
    expect([divTop, divBottom].map(expectationReservoirDivergence)).toEqual(['level3', 'level1']);
    expect([conTop, conBottom].map(expectationReservoirConfluence)).toEqual(['level3', 'level1']);
    expect(expectationReservoirCounts([divTop, divBottom, conTop, conBottom, two(4)]))
      .toEqual({ top: 2, bottom: 2, available: true });
  });
});

describe('spec 0128: correspondência com os modais', () => {
  it('as contagens são iguais às de layoutReservoir para as entradas de cada modal', () => {
    const rows: MonitorRow[] = [];
    for (let z = 1; z <= 8; z++) {
      rows.push(three(z), three(z, { leastActiveZones: [1, 2] }), three(z, { leastActiveZones: [7, 8] }));
      rows.push(two(z), two(z, { leastActiveZones: [1, 2] }), two(z, { mostActiveZones: [1, 2, 6] }));
    }
    rows.push(three(7, { status: 'error' }), two(1, { status: 'loading' }));
    const frozen = Object.freeze([...rows]);
    const a = layoutReservoir(accumulationReservoirEntries(frozen), { width: 1200, height: 800 }, 5);
    const b = layoutReservoir(expectationReservoirEntries(frozen), { width: 1200, height: 800 }, 3);
    expect(accumulationCounts(frozen)).toEqual({ top: a.counts[4], bottom: a.counts[0], available: true });
    expect(expectationReservoirCounts(frozen)).toEqual({ top: b.counts[2], bottom: b.counts[0], available: true });
    expect(a.counts[4]).toBeGreaterThan(0);
    expect(a.counts[0]).toBeGreaterThan(0);
    expect(b.counts[2]).toBeGreaterThan(0);
    expect(b.counts[0]).toBeGreaterThan(0);
    expect(frozen).toHaveLength(rows.length);
  });
});

describe('spec 0128: estados e dicas', () => {
  const cases = [
    {
      name: THREE,
      count: accumulationCounts,
      tip: accumulationCountsTooltip,
      top: three(7),
      bottom: three(1),
      partial: 'Nível 5: 1 · Nível 1: 0',
      both: 'Nível 5: 1 · Nível 1: 1',
      zero: 'Nível 5: 0 · Nível 1: 0',
    },
    {
      name: TWO,
      count: expectationReservoirCounts,
      tip: expectationReservoirCountsTooltip,
      top: two(7),
      bottom: two(1),
      partial: 'Acima: 1 · Abaixo: 0',
      both: 'Acima: 1 · Abaixo: 1',
      zero: 'Acima: 0 · Abaixo: 0',
    },
  ];

  for (const c of cases) {
    const expected = (detail: string) => c.name + ' · ' + detail + ' · clique para abrir a ' + c.name;

    it(c.name + ': mostra traços sem dados e 0 em compartimentos vazios', () => {
      for (const rows of [[], [three(7, { status: 'loading' }), two(1, { status: 'error' })]]) {
        expect(text(c.count(rows))).toBe('— / —');
        expect(c.tip(c.count(rows), true)).toBe(expected('Calculando…'));
        expect(c.tip(c.count(rows), false)).toBe(expected('Nenhuma cripto disponível'));
      }
      const empty = [three(4), two(4)];
      expect(text(c.count(empty))).toBe('0 / 0');
      expect(c.tip(c.count(empty), false)).toBe(expected(c.zero));
      expect(text(c.count([c.top]))).toBe('1 / 0');
      expect(text(c.count([c.bottom]))).toBe('0 / 1');
      expect(c.tip(c.count([c.top, c.bottom]), false)).toBe(expected(c.both));
    });

    it(c.name + ': mostra os dados parciais durante a carga', () => {
      const rows = [c.top, ...Array.from({ length: 5 }, () => three(undefined, { status: 'loading' }))];
      expect(text(c.count(rows))).toBe('1 / 0');
      expect(c.tip(c.count(rows), true)).toBe(expected(c.partial));
    });
  }
});

class FakeElement {
  writes = 0;
  title = '';
  attrs: Record<string, string> = {};
  children: Record<string, FakeElement> = {};
  private content = '';
  constructor(initial = '') { this.content = initial; }
  get textContent(): string { return this.content; }
  set textContent(v: string) { this.content = v; this.writes++; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  querySelector(selector: string): FakeElement {
    return this.children[selector];
  }
}

function simulatedRenderer(open: boolean) {
  const make = () => {
    const el = new FakeElement();
    el.children['.accumulation-count-top'] = new FakeElement('—');
    el.children['.accumulation-count-separator'] = new FakeElement(' / ');
    el.children['.accumulation-count-bottom'] = new FakeElement('—');
    return el;
  };
  const a = make();
  const b = make();
  const buttonA = new FakeElement();
  const buttonB = new FakeElement();
  const context = vm.createContext({
    ...counts,
    accumulationPctEl: a,
    expectationPctEl: b,
    accumulationBtn: buttonA,
    expectationBtn: buttonB,
    accumulationReservoirOpen: open,
    expectationReservoirOpen: open,
    filterQuery: 'BTC',
  });
  const code = ['setShareText', 'setTip', 'setAccumulationCounts', 'renderAccumulation', 'renderExpectationReservoirShare']
    .map(fn).join('\n');
  vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, context);
  const render = (rows: MonitorRow[], loading = false) => {
    context.rows = rows;
    context.snap = { rows, loading };
    vm.runInContext('renderAccumulation(snap.rows, snap.loading); renderExpectationReservoirShare(snap);', context);
  };
  const shown = (el: FakeElement) =>
    el.children['.accumulation-count-top'].textContent +
    el.children['.accumulation-count-separator'].textContent +
    el.children['.accumulation-count-bottom'].textContent;
  return { a, b, buttonA, buttonB, render, shown };
}

describe('spec 0128: atualização no renderer', () => {
  for (const open of [false, true]) {
    it('atualiza os dois botões a cada ciclo com o modal ' + (open ? 'aberto' : 'fechado'), () => {
      const r = simulatedRenderer(open);
      r.render([], true);
      expect(r.shown(r.a)).toBe('— / —');
      expect(r.shown(r.b)).toBe('— / —');
      expect(r.buttonA.title).toBe(THREE + ' · Calculando… · clique para abrir a ' + THREE);

      const rows = [three(7), three(8), three(1), two(8), two(2), two(3), three(4)];
      r.render(rows, true);
      expect(r.shown(r.a)).toBe('2 / 1');
      expect(r.shown(r.b)).toBe('1 / 2');
      expect(r.buttonA.title).toBe(THREE + ' · Nível 5: 2 · Nível 1: 1 · clique para abrir a ' + THREE);
      expect(r.buttonB.title).toBe(TWO + ' · Acima: 1 · Abaixo: 2 · clique para abrir a ' + TWO);
      expect(r.buttonA.attrs['aria-label']).toBe(r.buttonA.title);
      expect(r.buttonB.attrs['aria-label']).toBe(r.buttonB.title);

      const writes = [r.a, r.b].map((e) => Object.values(e.children).map((c) => c.writes));
      r.render(rows);
      expect([r.a, r.b].map((e) => Object.values(e.children).map((c) => c.writes))).toEqual(writes);

      r.render([three(2)]);
      expect(r.shown(r.a)).toBe('0 / 1');
      expect(r.shown(r.b)).toBe('0 / 0');

      r.render([three(undefined, { status: 'loading' })], true);
      expect(r.shown(r.a)).toBe('— / —');
      expect(r.shown(r.b)).toBe('— / —');

      r.render([]);
      expect(r.buttonA.title).toBe(THREE + ' · Nenhuma cripto disponível · clique para abrir a ' + THREE);
      expect(r.buttonB.attrs['aria-label']).toBe(
        TWO + ' · Nenhuma cripto disponível · clique para abrir a ' + TWO,
      );
      expect(r.a.writes).toBe(0);
      expect(r.b.writes).toBe(0);
    });
  }

  it('renderUnsafe atualiza com o snapshot completo, independentemente de filtros e modais', () => {
    const all = fn('renderUnsafe');
    const filter = all.indexOf('const ordered =');
    expect(filter).toBeGreaterThan(-1);
    for (const call of ['\n  renderAccumulation(snap.rows, snap.loading);', '\n  renderExpectationReservoirShare(snap);']) {
      expect(all.indexOf(call), call).toBeGreaterThan(-1);
      expect(all.indexOf(call), call).toBeLessThan(filter);
    }
    for (const name of ['renderAccumulation', 'renderExpectationReservoirShare', 'setAccumulationCounts']) {
      expect(fn(name), name).not.toMatch(/ReservoirOpen|filterMarketSignals|\bvisible\b|filterQuery|neutral/);
    }
  });
});

describe('spec 0128: HTML, CSS e remoção dos módulos antigos', () => {
  it('os dois botões começam sem dados, com o ícone antes das contagens', () => {
    const inner =
      '<span class="accumulation-count-top">—</span><span class="accumulation-count-separator"> / </span>' +
      '<span class="accumulation-count-bottom">—</span>';
    for (const [id, name] of [['market-accumulation', THREE], ['market-expectation', TWO]]) {
      const b = button(id);
      const tip = name + ' · Calculando… · clique para abrir a ' + name;
      expect(b).toContain('title="' + tip + '"');
      expect(b).toContain('aria-label="' + tip + '"');
      expect(b).toContain(
        '<span id="' + id + '-icon" class="signal-share-icon"></span><span id="' + id +
        '-pct" class="signal-share-pct">' + inner + '</span></button>',
      );
      expect(b).not.toContain('neutral');
      expect(b).toContain('type="button"');
    }
  });

  it('usa azul, branco e laranja em fonte tabular sem quebra de linha', () => {
    expect(css).toContain('.accumulation-count-top { color: #4dabff; }');
    expect(css).toContain('.accumulation-count-separator { color: #ffffff; }');
    expect(css).toContain('.accumulation-count-bottom { color: #ff9f1c; }');
    const rule = css.match(/#market-accumulation-pct, #market-expectation-pct\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('min-width: 0');
    expect(rule).toContain('font-variant-numeric: tabular-nums');
    expect(rule).toContain('white-space: nowrap');
  });

  it('remove os módulos anteriores e mantém os recursos compartilhados', () => {
    for (const file of ['accumulation', 'expectation-reservoir'].map((name) => name + '-share.ts')) {
      expect(fs.existsSync(path.join(root, 'app', 'shared', file)), file).toBe(false);
      expect(renderer).not.toContain(file.replace('.ts', '.js'));
    }
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'accumulation-counts.ts'))).toBe(true);
    expect(read('app', 'shared', 'accumulation-counts.ts')).toContain('accumulationReservoirEntries(rows)');
    expect(read('app', 'shared', 'accumulation-counts.ts')).toContain('expectationReservoirEntries(rows)');
    expect(renderer).toContain('function setShareText');
    expect(read('app', 'shared', 'market-signal-share.ts')).toContain('export function formatSignalSharePct');
    expect(css).toContain('.signal-share.neutral .signal-share-pct');
  });

  it('documenta as novas contagens no README', () => {
    const lines = read('README.md').split('\n');
    const a = lines.find((l) => l.startsWith('| "Zona de Acumulação" button with counts |')) ?? '';
    const b = lines.find((l) => l.startsWith('| "' + TWO + '" modal |')) ?? '';
    for (const line of [a, b]) {
      expect(line).toContain('Since spec 0128');
      expect(line).toContain('#4dabff');
      expect(line).toContain('#ff9f1c');
      expect(line).toContain('— / —');
      expect(line).toContain('full snapshot');
      expect(line).toContain('divergence and confluence');
    }
    expect(a).toContain(THREE + ' · Nível 5: 12 · Nível 1: 8');
    expect(b).toContain(TWO + ' · Acima: 20 · Abaixo: 8');
  });
});
