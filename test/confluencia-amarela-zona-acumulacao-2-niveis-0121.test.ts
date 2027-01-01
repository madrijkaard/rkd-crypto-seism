import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import * as expectation from '../app/shared/expectation-reservoir';
import {
  expectationConfluenceTooltip,
  expectationDivergenceTooltip,
  expectationLevel,
  expectationReservoirConfluence,
  expectationReservoirDivergence,
  expectationReservoirEntries,
  isConfluenceInExpectationReservoir,
} from '../app/shared/expectation-reservoir';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';
import { zoneColor } from '../app/shared/zone-colors';
import { rankZoneActivity } from '../app/shared/zone-activity';

// Spec 0121: novo nome da tela e círculos amarelos quando há confluência.

const NAME = 'Acumulação em 2 Zonas mais Ativas';
const UP = ' · Confluência de alta: preço e zonas menos ativas acima do par mais ativo';
const DOWN = ' · Confluência de baixa: preço e zonas menos ativas abaixo do par mais ativo';
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const html = read('static', 'index.html');

const row = (
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  leastActiveZones: number[] | undefined,
  status: RowStatus = 'ok',
  symbol = 'SOLUSDT',
): MonitorRow => ({ symbol, status, zone, mostActiveZones, leastActiveZones });

const down = () => row(2, [4, 5, 8], [1, 3]);
const up = () => row(6, [4, 5, 8], [6, 7]);

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [[...a]];
  return a.flatMap((v, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [v, ...p]));
}

function expectNone(r: MonitorRow): void {
  expect(expectationReservoirConfluence(r)).toBeUndefined();
  expect(isConfluenceInExpectationReservoir(r)).toBe(false);
}

function functionBody(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  expect(end).toBeGreaterThan(start);
  return renderer.slice(start, end + 2);
}

class FakeElement {
  private cls = '';
  classWrites = 0;
  get className(): string { return this.cls; }
  set className(value: string) { this.cls = value; this.classWrites++; }
  style: Record<string, any> = {
    setProperty: (k: string, v: string) => { this.style[k] = v; },
    getPropertyValue: (k: string) => this.style[k] ?? '',
  };
  dataset: Record<string, string> = {};
  title = '';
  textContent = '';
  removed = false;
  append(..._children: FakeElement[]): void {}
  remove(): void { this.removed = true; }
}

type View = { dot: FakeElement; inner: FakeElement; label: FakeElement };

function harness() {
  const layer = new FakeElement();
  const elements = new Map<string, View>();
  const context: any = {
    ...expectation,
    EXPECTATION_LABEL_WIDTH: 84,
    EXPECTATION_DOT_CLASS: { 3: 'expectation-dot--top', 2: 'expectation-dot--mid', 1: 'expectation-dot--bottom' },
    buildExpectationReservoir: () => {},
    showExpectationEmpty: () => {},
    clearExpectationDots: () => {
      for (const v of elements.values()) v.dot.remove();
      elements.clear();
    },
    expectationMetaEl: { textContent: '' },
    expectationTank: { querySelector: () => layer, clientWidth: 800, clientHeight: 600 },
    expectationCountEls: new Map([1, 2, 3].map((l) => [l, { textContent: '' }])),
    expectationDotEls: elements,
    layoutReservoir: (entries: { symbol: string; label: string; zone: number }[]) => ({
      counts: [0, 0, 0],
      bubbles: entries.map((e) => ({ ...e, d: 40, x: 10, y: e.zone * 20 })),
    }),
    document: { createElement: () => new FakeElement() },
    bubbleFontSize: () => 12,
    zoneBorder: (zone: number) => zoneColor(zone).replace('rgb(', 'rgba(').replace(')', ', 0.75)'),
    expectationBackdrop: { hidden: true },
    expectationCloseBtn: { focus: () => {} },
    expectationBtn: { focus: () => {} },
    expectationReservoirOpen: false,
    snapshot: null,
  };
  vm.createContext(context);
  const code = ts.transpileModule(
    ['renderExpectationReservoir', 'openExpectationReservoir', 'closeExpectationReservoir'].map(functionBody).join('\n') +
    '\nglobalThis.render = renderExpectationReservoir;' +
    '\nglobalThis.open = openExpectationReservoir; globalThis.close = closeExpectationReservoir;',
    { compilerOptions: { target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  vm.runInContext(code, context);
  const snapshot = (rows: MonitorRow[]) => { context.snapshot = { rows, timeframe: '15m', loading: false }; };
  const render = (rows: MonitorRow[]) => { snapshot(rows); context.render(); };
  return { context, elements, render, snapshot, sol: () => elements.get('SOLUSDT')! };
}

describe('spec 0121: novo nome da tela', () => {
  const files = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : [p];
  });

  it('usa o novo nome no título, no diálogo, na dica e no aria-label do botão', () => {
    expect(html).toContain('<h2 id="expectation-reservoir-title">' + NAME + '</h2>');
    expect(html).toContain('<div id="expectation-reservoir-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="expectation-reservoir-title">');
    const button = html.match(/<button[^>]*id="market-expectation"[^>]*>/)![0];
    expect(button).toContain('class="signal-share expectation-toggle"');
    expect(button).toContain('title="' + NAME + ' · Calculando… · clique para abrir a ' + NAME + '"');
    expect(button).toContain('aria-label="' + NAME + ' · Calculando… · clique para abrir a ' + NAME + '"');
    expect(button).toContain('aria-controls="expectation-reservoir-modal"');
    const ids = [...html.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct'));
    expect(ids.indexOf('market-expectation')).toBe(ids.indexOf('market-accumulation') + 1);
    expect(ids.indexOf('market-layers')).toBe(ids.indexOf('market-expectation') + 1);
    expect(ids.indexOf('market-panorama')).toBe(ids.indexOf('market-layers') + 1);
    expect(ids.indexOf('market-taker')).toBe(ids.indexOf('market-panorama') + 1);
    expect(ids.indexOf('market-weather')).toBe(ids.indexOf('market-taker') + 1);
  });

  it('não deixa o nome antigo no código, na interface, no README ou nos comentários', () => {
    for (const f of [...files('app'), 'static/index.html', 'static/styles.css', 'README.md']) {
      expect(read(f), f).not.toMatch(/expectativa de mercado|market expectation/i);
    }
  });

  it('mantém os identificadores internos e o nome das outras telas', () => {
    for (const token of ['id="expectation-reservoir-title"', 'id="expectation-reservoir-meta"', 'id="expectation-reservoir-backdrop"', 'id="market-expectation-icon"']) {
      expect(html).toContain(token);
    }
    expect(fs.existsSync(path.join(root, 'app/shared/expectation-reservoir.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'app/shared/expectation-reservoir-icon.ts'))).toBe(true);
    expect(renderer).toContain('function renderExpectationReservoir()');
    expect(renderer).toContain("bubbles.id = 'expectation-reservoir-bubbles'");
    expect(html).toContain('<h2 id="accumulation-reservoir-title">Acumulação em 3 Zonas mais Ativas</h2>');
  });
});

describe('spec 0121: detecção de confluência', () => {
  const positive: [number, number[], number[], 'level1' | 'level3'][] = [
    [6, [3, 4, 1], [7, 8], 'level3'],
    [6, [4, 1, 5], [7, 8], 'level3'],
    [3, [1, 2, 8], [6, 7], 'level3'],
    [2, [4, 8, 5], [1, 3], 'level1'],
    [3, [7, 8, 1], [2, 6], 'level1'],
    [7, [4, 1, 5], [7, 8], 'level3'],
    [7, [4, 1, 5], [6, 8], 'level3'],
  ];

  it.each(positive)('atual %i, mais ativas %j, menos ativas %j → %s, em qualquer ordem', (zone, top, bottom, expected) => {
    for (const t of permutations(top)) {
      for (const b of permutations(bottom)) {
        const r = row(zone, t, b);
        expect(expectationLevel(r)).toBe(expected === 'level3' ? 3 : 1);
        expect(expectationReservoirConfluence(r)).toBe(expected);
        expect(isConfluenceInExpectationReservoir(r)).toBe(true);
      }
    }
  });

  it('usa as 2 menos ativas calculadas pela atividade das 8 zonas', () => {
    const ranked = rankZoneActivity([80, 60, 100, 95, 40, 50, 10, 20]);
    expect(ranked.mostActive).toEqual([3, 4, 1]);
    expect(ranked.leastActive).toEqual([7, 8]);
    expect(expectationReservoirConfluence(row(6, ranked.mostActive, ranked.leastActive))).toBe('level3');
  });

  it('não marca confluência com as menos ativas divididas', () => {
    for (const bottom of [[2, 6], [6, 2]]) {
      for (const zone of [7, 2]) {
        const r = row(zone, [4, 5, 8], bottom);
        expectNone(r);
        expect(expectationReservoirDivergence(r)).toBeUndefined();
      }
    }
  });

  it('mantém os lados opostos como divergência, sem confluência', () => {
    expectNone(row(7, [4, 5, 8], [1, 2]));
    expect(expectationReservoirDivergence(row(7, [4, 5, 8], [1, 2]))).toBe('level3');
    expectNone(row(2, [4, 5, 1], [7, 8]));
    expect(expectationReservoirDivergence(row(2, [4, 5, 1], [7, 8]))).toBe('level1');
  });

  it('nunca marca confluência no Meio', () => {
    for (const zone of [4, 5]) {
      for (const bottom of [[6, 7], [1, 2]]) {
        const r = row(zone, [4, 5, 8], bottom);
        expect(expectationLevel(r)).toBe(2);
        expectNone(r);
      }
    }
  });

  it('ignora criptos fora da tela', () => {
    for (const base of [up(), down()]) {
      for (const status of ['error', 'unavailable', 'loading'] as RowStatus[]) expectNone({ ...base, status });
      for (const zone of [undefined, 0, 9, 1.5, NaN]) expectNone({ ...base, zone });
      for (const top of [undefined, [], [4, 5], [4, 4, 5], [0, 1, 4], [4, 5, 9], [4.5, 5, 8], [1, 4, 7], [3, 4, 5]]) {
        expectNone({ ...base, mostActiveZones: top });
      }
    }
  });

  it('sem confluência quando as menos ativas estão ausentes ou inválidas, mas a cripto continua na tela', () => {
    const cases: [MonitorRow, unknown[]][] = [
      [up(), [undefined, null, '7,8', {}, [], [7], [6, 7, 8], [7, 7], [7, 9], [0, 7], [6, 7.5], [7, NaN], [7, '8'], [4, 7], [5, 7], [6, 8]]],
      [down(), [undefined, null, '1,3', {}, [], [1], [1, 2, 3], [1, 1], [0, 2], [1, 9], [1.5, 2], [1, NaN], [1, '2'], [1, 4], [1, 5], [3, 8]]],
    ];
    for (const [base, list] of cases) {
      for (const bottom of list) {
        const r = { ...base, leastActiveZones: bottom as number[] | undefined };
        expectNone(r);
        expect(expectationReservoirEntries([r]).map((e) => e.zone)).toEqual([expectationLevel(base)]);
      }
    }
    expectNone(row(7, [4, 5, 8], [6, 8]));
  });

  it('não altera a linha recebida', () => {
    for (const r of [up(), down()]) {
      const copy = JSON.parse(JSON.stringify(r));
      Object.freeze(r.mostActiveZones);
      Object.freeze(r.leastActiveZones);
      Object.freeze(r);
      expect(isConfluenceInExpectationReservoir(r)).toBe(true);
      expect(r).toEqual(copy);
    }
  });

  it('é exclusiva da divergência e ocorre exatamente quando as condições são atendidas', () => {
    const zones = [1, 2, 3, 4, 5, 6, 7, 8];
    let checked = 0;
    let found = 0;
    const failures: unknown[] = [];
    for (const a of zones) for (const b of zones) for (const c of zones) {
      if (!(a < b && b < c)) continue;
      const top = [a, b, c];
      const left = b - a === 1;
      const right = c - b === 1;
      const pair = left !== right ? (left ? [a, b] : [b, c]) : undefined;
      for (const x of zones) for (const y of zones) {
        if (x === y || top.includes(x) || top.includes(y)) continue;
        for (const zone of zones) {
          const r = row(zone, top, [x, y]);
          const confluence = expectationReservoirConfluence(r);
          const divergence = expectationReservoirDivergence(r);
          let expected: string | undefined;
          if (pair && zone > pair[1] && x > pair[1] && y > pair[1]) expected = 'level3';
          if (pair && zone < pair[0] && x < pair[0] && y < pair[0]) expected = 'level1';
          checked++;
          if (confluence !== undefined) found++;
          if (confluence !== expected || (confluence !== undefined && divergence !== undefined)) {
            if (failures.length < 10) failures.push({ r, confluence, divergence, expected });
          }
        }
      }
    }
    expect(failures).toEqual([]);
    expect(checked).toBe(8960);
    expect(found).toBeGreaterThan(0);
  });
});

describe('spec 0121: renderização e dicas', () => {
  const TOP = 'expectation-dot expectation-dot--top';
  const MID = 'expectation-dot expectation-dot--mid';
  const BOTTOM = 'expectation-dot expectation-dot--bottom';
  const YELLOW = ' expectation-dot--confluence';

  it('retorna os complementos da dica e preserva as dicas da divergência', () => {
    expect(expectationConfluenceTooltip('level3')).toBe(UP);
    expect(expectationConfluenceTooltip('level1')).toBe(DOWN);
    expect(expectationConfluenceTooltip(undefined)).toBe('');
    expect(expectationDivergenceTooltip('level3')).toBe(' · Divergência: zonas menos ativas abaixo do par mais ativo');
    expect(expectationDivergenceTooltip('level1')).toBe(' · Divergência: zonas menos ativas acima do par mais ativo');
    expect(expectationDivergenceTooltip(undefined)).toBe('');
  });

  it('atualiza o mesmo círculo entre normal, alta, divergência, baixa, Meio e normal', () => {
    const h = harness();
    const steps: [MonitorRow, string, string][] = [
      [row(6, [3, 4, 8], [2, 7]), TOP, 'SOLUSDT · Zona Z6 · Acima do par Z3–Z4'],
      [row(6, [3, 4, 1], [7, 8]), TOP + YELLOW, 'SOLUSDT · Zona Z6 · Acima do par Z3–Z4' + UP],
      [row(7, [3, 4, 1], [7, 8]), TOP + YELLOW, 'SOLUSDT · Zona Z7 · Acima do par Z3–Z4' + UP],
      [row(1, [3, 4, 6], [7, 8]), BOTTOM + ' expectation-dot--divergence', 'SOLUSDT · Zona Z1 · Abaixo do par Z3–Z4 · Divergência: zonas menos ativas acima do par mais ativo'],
      [down(), BOTTOM + YELLOW, 'SOLUSDT · Zona Z2 · Abaixo do par Z4–Z5' + DOWN],
      [{ ...down(), zone: 4 }, MID, 'SOLUSDT · Zona Z4 · Dentro do par Z4–Z5'],
      [row(1, [4, 5, 8], [2, 6]), BOTTOM, 'SOLUSDT · Zona Z1 · Abaixo do par Z4–Z5'],
    ];
    h.render([steps[0][0]]);
    const first = h.sol();
    const inner = first.inner;
    for (const [r, cls, tip] of steps) {
      const counts: number[][] = [];
      const layout = h.context.layoutReservoir;
      h.context.layoutReservoir = (entries: any[], ...rest: any[]) => {
        counts.push(entries.map((e) => e.zone));
        return layout(entries, ...rest);
      };
      h.render([r]);
      h.context.layoutReservoir = layout;
      expect(h.sol()).toBe(first);
      expect(first.inner).toBe(inner);
      expect(first.dot.className).toBe(cls);
      expect(first.dot.title).toBe(tip);
      expect(first.inner.className).toBe('expectation-dot-inner');
      expect(first.inner.title).toBe('');
      expect(first.label.title).toBe('');
      expect(first.dot.style.width).toBe('40px');
      expect(first.dot.style.height).toBe('40px');
      expect(counts).toEqual([[expectationLevel(r)]]);
      const writes = first.dot.classWrites;
      h.render([r]);
      expect(first.dot.classWrites).toBe(writes);
    }
  });

  it('não muda a posição nem o estilo em linha do círculo por causa da confluência', () => {
    const h = harness();
    h.render([row(6, [4, 5, 8], [3, 7])]);
    const before = { ...h.sol().dot.style };
    const innerBefore = { ...h.sol().inner.style };
    h.render([up()]);
    expect(h.sol().dot.className).toBe(TOP + YELLOW);
    expect({ ...h.sol().dot.style }).toEqual(before);
    expect({ ...h.sol().inner.style }).toEqual(innerBefore);
  });

  it('cria, remove e recria o círculo e recalcula ao reabrir o modal', () => {
    const h = harness();
    h.snapshot([up(), { ...down(), symbol: 'ETHUSDT' }]);
    h.context.open();
    const first = h.sol();
    expect(first.dot.className).toBe(TOP + YELLOW);
    expect(first.dot.title).toBe('SOLUSDT · Zona Z6 · Acima do par Z4–Z5' + UP);
    expect(h.elements.get('ETHUSDT')!.dot.className).toBe(BOTTOM + YELLOW);
    h.render([]);
    expect(h.elements.size).toBe(0);
    expect(first.dot.removed).toBe(true);
    h.render([up()]);
    expect(h.sol()).not.toBe(first);
    expect(h.sol().dot.className).toBe(TOP + YELLOW);
    h.context.close();
    h.snapshot([row(6, [4, 5, 8], [3, 7])]);
    h.context.open();
    expect(h.sol().dot.className).toBe(TOP);
    h.context.close();
    h.snapshot([down()]);
    h.context.open();
    expect(h.sol().dot.className).toBe(BOTTOM + YELLOW);
  });

  it('trata linha não encontrada como sem confluência', () => {
    const h = harness();
    const layout = h.context.layoutReservoir;
    h.context.layoutReservoir = (...args: any[]) => {
      const result = layout(...args);
      result.bubbles[0].symbol = 'MISSING';
      return result;
    };
    h.render([up()]);
    expect(h.elements.get('MISSING')!.dot.className).toBe(TOP);
  });

  it('restringe a nova classe, a detecção e a dica à renderização desta tela', () => {
    const render = functionBody('renderExpectationReservoir');
    expect(render).toContain('const confluence = row !== undefined ? expectationReservoirConfluence(row) : undefined;');
    expect(render).toContain("expectation-dot--confluence");
    expect(render).toMatch(/expectationDivergenceTooltip\(divergence\) \+ expectationConfluenceTooltip\(confluence\)/);
    const outside = renderer
      .replace(render, '')
      .replace(/import \{[\s\S]*?\} from '\.\.\/shared\/expectation-reservoir\.js';/, '');
    for (const token of ['expectation-dot--confluence', 'expectationReservoirConfluence', 'expectationConfluenceTooltip', 'isConfluenceInExpectationReservoir']) {
      expect(outside, token).not.toContain(token);
    }
    for (const name of ['renderAccumulationReservoir', 'renderReservoir', 'applyBubbleMovement', 'render', 'renderZoneChart', 'setAccumulationCell', 'setSignal']) {
      for (const token of ['expectation-dot--confluence', 'expectationReservoirConfluence', 'expectationConfluenceTooltip']) {
        expect(functionBody(name), name).not.toContain(token);
      }
    }
  });
});

describe('spec 0121: CSS e README', () => {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selector: m[1].trim(), body: m[2].trim() }));
  const find = (selector: string): string => {
    const r = rules.find((x) => x.selector === selector);
    expect(r, selector).toBeDefined();
    return r!.body;
  };
  const declarations = (body: string): Record<string, string> =>
    Object.fromEntries(body.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
      const colon = s.indexOf(':');
      return [s.slice(0, colon).trim(), s.slice(colon + 1).trim()];
    }));
  const selector = '#expectation-reservoir-bubbles .expectation-dot.expectation-dot--confluence .expectation-dot-inner';

  it('define somente fundo amarelo, texto escuro e ausência de sombra de texto', () => {
    const found = rules.filter((r) => r.selector.includes('expectation-dot--confluence'));
    expect(found.map((r) => r.selector)).toEqual([selector]);
    expect(declarations(found[0].body)).toEqual({ background: '#facc15', color: '#111827', 'text-shadow': 'none' });
    const at = css.indexOf(selector);
    for (const previous of ['.expectation-dot-inner {', '.expectation-dot--bottom .expectation-dot-inner {', '.expectation-dot--mid .expectation-dot-inner {']) {
      expect(css.indexOf(previous), previous).toBeGreaterThan(-1);
      expect(at, previous).toBeGreaterThan(css.indexOf(previous));
    }
    const divergence = css.indexOf('#expectation-reservoir-bubbles .expectation-dot.expectation-dot--divergence .expectation-dot-inner');
    expect(at).toBeLessThan(divergence);
    expect(at).toBeLessThan(css.indexOf('@media (prefers-reduced-motion: reduce)', divergence));
  });

  it('mantém as cores normais, as bordas, a divergência e a interação com o mouse', () => {
    expect(find('.expectation-dot-inner')).toContain('background: #15803d');
    expect(find('.expectation-dot-inner')).toContain('border: 2px solid #4ade80');
    expect(find('.expectation-dot-inner')).toContain('color: #ffffff');
    expect(find('.expectation-dot-inner')).toContain('transition: background 400ms ease, border-color 400ms ease');
    expect(find('.expectation-dot--bottom .expectation-dot-inner')).toContain('background: #dc2626');
    expect(find('.expectation-dot--bottom .expectation-dot-inner')).toContain('border: 2px solid #f87171');
    expect(find('.expectation-dot--mid .expectation-dot-inner')).toContain('border-color: var(--expectation-zone-border, rgba(170, 210, 255, 0.75))');
    expect(declarations(find('#expectation-reservoir-bubbles .expectation-dot.expectation-dot--divergence .expectation-dot-inner')))
      .toEqual({ background: '#d1d5db', color: '#111827', 'text-shadow': 'none' });
    expect(declarations(find('#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--confluence')))
      .toEqual({ background: '#facc15', color: '#111827', 'text-shadow': 'none' });
    expect(rules.filter((r) => r.selector.includes('expectation-dot') && r.selector.includes(':hover'))).toEqual([]);
    expect(find('.expectation-dot')).toContain('pointer-events: auto');
  });

  it('documenta a confluência em inglês na linha do modal renomeado', () => {
    const readme = read('README.md');
    const section = readme.slice(readme.indexOf('Mapped features'));
    const line = section.split('\n').find((l) => l.startsWith('| "' + NAME + '" modal |'));
    expect(line).toBeDefined();
    expect(line).toContain('Since spec 0113');
    const added = line!.slice(line!.indexOf('Since spec 0121'));
    expect(line).toContain('Since spec 0121');
    for (const text of [
      'bullish confluence', 'bearish confluence', '#facc15', 'dark text', '#111827',
      'The borders are kept', '"Meio" compartment never turns yellow', 'mutually exclusive',
      'normal color', 'when the confluence ends', UP.slice(3), DOWN.slice(3),
      'applies only to', 'signals', 'sound alarms',
    ]) expect(added).toContain(text);
  });
});
