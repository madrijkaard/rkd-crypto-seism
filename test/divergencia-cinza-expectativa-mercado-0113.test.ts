import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import * as expectation from '../app/shared/expectation-reservoir';
import {
  expectationBubbleTooltip,
  expectationDivergenceTooltip,
  expectationFloatTiming,
  expectationLevel,
  expectationReservoirDivergence,
  expectationReservoirEntries,
  isDivergenceInExpectationReservoir,
} from '../app/shared/expectation-reservoir';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0113: na Expectativa de Mercado, círculos cinza claro quando a zona atual ("Acima" ou "Abaixo")
// e as 2 zonas menos ativas estão em lados opostos do par de zonas mais ativas vizinhas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  leastActiveZones: number[] | undefined,
  status: RowStatus = 'ok',
  symbol = 'SOLUSDT',
): MonitorRow => ({ symbol, status, zone, mostActiveZones, leastActiveZones });

const above = () => row(7, [4, 5, 8], [1, 2]);
const below = () => row(2, [4, 5, 1], [7, 8]);

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [[...a]];
  return a.flatMap((v, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [v, ...p]));
}

function expectNone(r: MonitorRow): void {
  expect(expectationReservoirDivergence(r)).toBeUndefined();
  expect(isDivergenceInExpectationReservoir(r)).toBe(false);
}

function expectDivergence(r: MonitorRow, level: 1 | 3): void {
  expect(expectationLevel(r)).toBe(level);
  expect(expectationReservoirEntries([r])[0].adjacentPair).toEqual([4, 5]);
  expect(expectationReservoirDivergence(r)).toBe(level === 3 ? 'level3' : 'level1');
  expect(isDivergenceInExpectationReservoir(r)).toBe(true);
}

describe('spec 0113: detecção de divergência', () => {
  it('Acima: par Z4–Z5, menos ativas Z1 e Z2, atual Z7', () => {
    expectDivergence(above(), 3);
  });

  it('Abaixo: par Z4–Z5, menos ativas Z7 e Z8, atual Z2', () => {
    expectDivergence(below(), 1);
  });

  it('não depende da ordem das duas listas', () => {
    for (const [base, level] of [[above(), 3], [below(), 1]] as const) {
      for (const top of permutations(base.mostActiveZones!)) {
        for (const bottom of permutations(base.leastActiveZones!)) {
          expectDivergence(row(base.zone, top, bottom), level);
        }
      }
    }
  });

  it('usa o par como referência, e não a terceira zona mais ativa', () => {
    expectDivergence(row(6, [1, 4, 5], [2, 3]), 3);
    expectDivergence(row(3, [4, 5, 8], [6, 7]), 1);
  });

  it('aceita menos ativas que não são vizinhas entre si', () => {
    expectDivergence(row(7, [4, 5, 8], [1, 3]), 3);
    expectDivergence(row(2, [4, 5, 1], [6, 8]), 1);
  });
});

describe('spec 0113: casos sem divergência', () => {
  it('menos ativas do mesmo lado da cripto', () => {
    expectNone(row(6, [4, 5, 1], [7, 8]));
    expectNone(row(3, [4, 5, 8], [1, 2]));
  });

  it('menos ativas divididas entre acima e abaixo', () => {
    expectNone(row(6, [4, 5, 7], [1, 8]));
    expectNone(row(2, [4, 5, 7], [1, 8]));
    expectNone(row(6, [4, 5, 7], [8, 1]));
    expectNone(row(2, [4, 5, 7], [8, 1]));
  });

  it('camada do meio', () => {
    for (const zone of [4, 5]) {
      for (const bottom of [[1, 2], [6, 7]]) {
        const r = row(zone, [4, 5, 8], bottom);
        expect(expectationLevel(r)).toBe(2);
        expectNone(r);
      }
    }
  });

  it('pares nos extremos', () => {
    const high = row(7, [1, 2, 8], [3, 4]);
    const low = row(2, [1, 7, 8], [5, 6]);
    expect(expectationLevel(high)).toBe(3);
    expect(expectationLevel(low)).toBe(1);
    expectNone(high);
    expectNone(low);
  });

  it('criptos fora da tela', () => {
    for (const base of [above(), below()]) {
      for (const status of ['error', 'unavailable', 'loading'] as RowStatus[]) expectNone({ ...base, status });
      for (const zone of [undefined, 0, 9, 1.5, NaN]) expectNone({ ...base, zone });
    }
    for (const top of [undefined, [], [4, 5], [4, 4, 5], [0, 1, 4], [4, 5, 9], [4.5, 5, 8], [1, 4, 7], [3, 4, 5], [8, 1, 4]]) {
      expectNone(row(7, top, [2, 6]));
      expectNone(row(2, top, [6, 7]));
    }
  });

  it('menos ativas ausentes ou inválidas: sem cinza, mas a cripto continua na tela', () => {
    const cases: [MonitorRow, unknown[]][] = [
      [above(), [undefined, null, [], [1], [1, 2, 3], [1, 1], [1, 1.5], [0, 2], [1, 9], [NaN, 2], ['1', 2], [1, 4], [5, 2], [1, 8]]],
      [below(), [undefined, null, [], [7], [6, 7, 8], [7, 7], [7, 7.5], [0, 8], [7, 9], [7, NaN], [7, '8'], [4, 8], [7, 5], [1, 8]]],
    ];
    for (const [base, list] of cases) {
      for (const bottom of list) {
        const r = { ...base, leastActiveZones: bottom as number[] | undefined };
        expectNone(r);
        expect(expectationReservoirEntries([r]).map((e) => e.zone)).toEqual([expectationLevel(base)]);
      }
    }
    // Coincidência com a terceira zona mais ativa, fora do par e no lado que indicaria divergência.
    expectNone(row(7, [1, 4, 5], [1, 2]));
    expectNone(row(2, [4, 5, 8], [7, 8]));
  });

  it('não altera a linha recebida e mantém a cripto divergente na mesma camada', () => {
    for (const [r, level] of [[above(), 3], [below(), 1]] as const) {
      const copy = JSON.parse(JSON.stringify(r));
      Object.freeze(r.mostActiveZones);
      Object.freeze(r.leastActiveZones);
      Object.freeze(r);
      expect(isDivergenceInExpectationReservoir(r)).toBe(true);
      expect(r).toEqual(copy);
      expect(expectationReservoirEntries([r])).toEqual(expectationReservoirEntries([{ ...r, leastActiveZones: undefined }]));
      expect(expectationReservoirEntries([r]).map((e) => [e.symbol, e.zone, e.actualZone])).toEqual([['SOLUSDT', level, r.zone]]);
    }
  });
});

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
  style: Record<string, any> = { setProperty: (k: string, v: string) => { this.style[k] = v; } };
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

describe('spec 0113: integração no renderer', () => {
  const tipAbove = 'SOLUSDT · Zona Z7 · Acima do par Z4–Z5 · Divergência: zonas menos ativas abaixo do par mais ativo';
  const tipBelow = 'SOLUSDT · Zona Z2 · Abaixo do par Z4–Z5 · Divergência: zonas menos ativas acima do par mais ativo';

  it('círculo novo com divergência em Acima e em Abaixo, com a dica correspondente', () => {
    const a = harness();
    a.render([above()]);
    expect(a.sol().dot.className).toBe('expectation-dot expectation-dot--top expectation-dot--divergence');
    expect(a.sol().dot.title).toBe(tipAbove);
    expect(a.sol().inner.className).toBe('expectation-dot-inner');
    expect(a.sol().inner.title).toBe('');
    expect(a.sol().label.title).toBe('');

    const b = harness();
    b.render([below()]);
    expect(b.sol().dot.className).toBe('expectation-dot expectation-dot--bottom expectation-dot--divergence');
    expect(b.sol().dot.title).toBe(tipBelow);
  });

  it('mantém o mesmo elemento, a classe e a flutuação quando os dados não mudam', () => {
    const h = harness();
    h.render([above()]);
    const v = h.sol();
    const inner = v.inner;
    const writes = v.dot.classWrites;
    const timing = expectationFloatTiming('SOLUSDT');
    h.render([above()]);
    expect(h.sol()).toBe(v);
    expect(h.sol().inner).toBe(inner);
    expect(v.dot.className).toBe('expectation-dot expectation-dot--top expectation-dot--divergence');
    expect(v.dot.classWrites).toBe(writes);
    expect(inner.style['--float-duration']).toBe(timing.duration);
    expect(inner.style['--float-delay']).toBe(timing.delay);
    expect(v.dot.removed).toBe(false);
  });

  it('adiciona e remove a classe no mesmo círculo e restaura a dica', () => {
    for (const [divergent, least, normalClass] of [
      [above(), [6, 7], 'expectation-dot expectation-dot--top'],
      [below(), [3, 6], 'expectation-dot expectation-dot--bottom'],
    ] as [MonitorRow, number[], string][]) {
      const h = harness();
      const normal = { ...divergent, leastActiveZones: least };
      h.render([normal]);
      const v = h.sol();
      const style = { ...v.inner.style };
      const normalTip = expectationBubbleTooltip(expectationReservoirEntries([normal])[0]);
      expect(v.dot.className).toBe(normalClass);
      expect(v.dot.title).toBe(normalTip);

      h.render([divergent]);
      expect(h.sol()).toBe(v);
      expect(v.dot.className).toBe(normalClass + ' expectation-dot--divergence');

      h.render([normal]);
      expect(h.sol()).toBe(v);
      expect(v.dot.className).toBe(normalClass);
      expect(v.dot.title).toBe(normalTip);

      h.render([divergent]);
      expect(v.dot.className).toBe(normalClass + ' expectation-dot--divergence');
      expect({ ...v.inner.style }).toEqual(style);
    }
  });

  it('passa entre camadas divergentes e perde a classe ao ir para o meio', () => {
    const h = harness();
    h.render([above()]);
    const v = h.sol();
    h.render([below()]);
    expect(h.sol()).toBe(v);
    expect(v.dot.className).toBe('expectation-dot expectation-dot--bottom expectation-dot--divergence');
    expect(v.dot.title).toBe(tipBelow);

    h.render([{ ...above(), zone: 4 }]);
    expect(h.sol()).toBe(v);
    expect(v.dot.className).toBe('expectation-dot expectation-dot--mid');
    expect(v.dot.title).toBe('SOLUSDT · Zona Z4 · Dentro do par Z4–Z5');
  });

  it('sem as zonas menos ativas, o círculo continua visível e sem divergência', () => {
    const h = harness();
    h.render([above()]);
    const v = h.sol();
    h.render([{ ...above(), leastActiveZones: undefined, symbol: 'BTCUSDT' }, { ...above(), leastActiveZones: undefined }]);
    expect(h.sol()).toBe(v);
    expect(v.dot.className).toBe('expectation-dot expectation-dot--top');
    expect(v.dot.title).toBe('SOLUSDT · Zona Z7 · Acima do par Z4–Z5');
    expect(h.elements.get('BTCUSDT')!.dot.className).toBe('expectation-dot expectation-dot--top');
  });

  it('avalia cada cripto separadamente e trata linha não encontrada como sem divergência', () => {
    const h = harness();
    h.render([above(), { ...above(), symbol: 'ETHUSDT', leastActiveZones: [6, 7] }]);
    expect(h.sol().dot.className).toContain('expectation-dot--divergence');
    expect(h.elements.get('ETHUSDT')!.dot.className).toBe('expectation-dot expectation-dot--top');

    const layout = h.context.layoutReservoir;
    h.context.layoutReservoir = (...args: unknown[]) => {
      const result = layout(...args);
      result.bubbles[0].symbol = 'MISSING';
      return result;
    };
    h.render([above()]);
    expect(h.elements.get('MISSING')!.dot.className).toBe('expectation-dot expectation-dot--top');
  });

  it('remove e recria a cripto, e recalcula ao reabrir o modal', () => {
    const h = harness();
    h.snapshot([above()]);
    h.context.open();
    const first = h.sol();
    expect(first.dot.className).toContain('expectation-dot--divergence');

    h.render([]);
    expect(h.elements.has('SOLUSDT')).toBe(false);
    expect(first.dot.removed).toBe(true);

    h.render([{ ...above(), leastActiveZones: [6, 7] }]);
    const second = h.sol();
    expect(second).not.toBe(first);
    expect(second.dot.className).toBe('expectation-dot expectation-dot--top');

    h.context.close();
    h.snapshot([above()]);
    h.context.open();
    expect(h.sol().dot.className).toBe('expectation-dot expectation-dot--top expectation-dot--divergence');

    h.context.close();
    h.snapshot([above()].map((r) => ({ ...r, leastActiveZones: [6, 7] })));
    h.context.open();
    expect(h.sol().dot.className).toBe('expectation-dot expectation-dot--top');
  });

  it('texto das dicas com e sem divergência', () => {
    expect(expectationDivergenceTooltip('level3')).toBe(' · Divergência: zonas menos ativas abaixo do par mais ativo');
    expect(expectationDivergenceTooltip('level1')).toBe(' · Divergência: zonas menos ativas acima do par mais ativo');
    expect(expectationDivergenceTooltip(undefined)).toBe('');
    const tips = [above(), row(7, [4, 5, 8], [6, 7]), below()].map((r) => expectationBubbleTooltip(expectationReservoirEntries([r])[0]));
    expect(tips).toEqual([
      'SOLUSDT · Zona Z7 · Acima do par Z4–Z5',
      'SOLUSDT · Zona Z7 · Acima do par Z4–Z5',
      'SOLUSDT · Zona Z2 · Abaixo do par Z4–Z5',
    ]);
  });

  it('importa as funções e não as usa em outras telas', () => {
    const imports = renderer.slice(0, renderer.indexOf("from '../shared/expectation-reservoir.js'"));
    const block = imports.slice(imports.lastIndexOf('import {'));
    expect(block).toContain('expectationReservoirDivergence,');
    expect(block).toContain('expectationDivergenceTooltip,');
    const render = functionBody('renderExpectationReservoir');
    const outside = imports.replace(block, '') +
      renderer.slice(renderer.indexOf("from '../shared/expectation-reservoir.js'")).replace(render, '');
    for (const token of ['expectation-dot--divergence', 'expectationReservoirDivergence', 'expectationDivergenceTooltip', 'isDivergenceInExpectationReservoir']) {
      expect(outside, token).not.toContain(token);
    }
    expect(render).toContain('expectation-dot--divergence');
    for (const name of ['renderAccumulationReservoir', 'renderReservoir', 'applyBubbleMovement', 'renderStackChart']) {
      const other = functionBody(name);
      expect(other).not.toContain('expectation-dot--divergence');
      expect(other).not.toContain('expectationReservoirDivergence');
    }
    const files = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? files(p) : [p];
    });
    const users = [...files('app'), ...files('static')]
      .filter((f) => /\.(ts|css|html)$/.test(f))
      .filter((f) => read(f).includes('expectation-dot--divergence'))
      .sort();
    expect(users).toEqual([path.join('app', 'renderer', 'renderer.ts'), path.join('static', 'styles.css')]);
  });
});

describe('spec 0113: CSS', () => {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selector: m[1].trim(), body: m[2].trim() }));
  const find = (selector: string) => {
    const r = rules.find((x) => x.selector === selector);
    expect(r, selector).toBeDefined();
    return r!;
  };
  const declarations = (body: string): Record<string, string> =>
    Object.fromEntries(body.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
      const i = s.indexOf(':');
      return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
    }));
  const selector = '#expectation-reservoir-bubbles .expectation-dot.expectation-dot--divergence .expectation-dot-inner';

  it('define somente fundo cinza claro, texto escuro e ausência de sombra de texto', () => {
    const found = rules.filter((r) => r.selector.includes('expectation-dot--divergence'));
    expect(found.map((r) => r.selector)).toEqual([selector]);
    expect(declarations(found[0].body)).toEqual({ background: '#d1d5db', color: '#111827', 'text-shadow': 'none' });
    const at = css.indexOf(selector);
    for (const previous of ['.expectation-dot-inner {', '.expectation-dot--bottom .expectation-dot-inner {', '.expectation-dot--mid .expectation-dot-inner {']) {
      expect(css.indexOf(previous), previous).toBeGreaterThan(-1);
      expect(at, previous).toBeGreaterThan(css.indexOf(previous));
    }
    expect(at).toBeLessThan(css.indexOf('@media (prefers-reduced-motion: reduce)', css.indexOf('@keyframes expectation-float')));
  });

  it('mantém as cores, bordas, sombras, transições e a flutuação existentes', () => {
    const base = find('.expectation-dot-inner').body;
    expect(base).toContain('#1f7a4d 0%, #14532d 70%, #0f3d22 100%');
    expect(base).toContain('border: 2px solid rgba(240, 253, 244, 0.9)');
    expect(base).toContain('box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.25)');
    expect(base).toContain('color: #ffffff');
    expect(base).toContain('text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6)');
    expect(base).toContain('animation: expectation-float var(--float-duration, 4s) ease-in-out var(--float-delay, 0s) infinite');
    expect(base).toContain('transition: background 0.45s ease, border-color 0.45s ease, color 0.45s ease');
    const bottom = find('.expectation-dot--bottom .expectation-dot-inner').body;
    expect(bottom).toContain('#b91c1c 0%, #7f1d1d 70%, #5f1414 100%');
    expect(bottom).toContain('border-color: rgba(254, 242, 242, 0.9)');
    expect(find('.expectation-dot--mid .expectation-dot-inner').body).toContain('#334155 0%, #1e293b 60%, #111827 100%');
    expect(find('.expectation-band--mid').body).toContain('background: transparent');
    expect(css).toContain('@keyframes expectation-float');
    expect(find('.expectation-dot').body).toContain('transition: transform 0.65s ease, width 0.35s ease, height 0.35s ease');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)', css.indexOf(selector)));
    expect(reduced.slice(0, reduced.indexOf('\n}') + 2)).toContain('.expectation-dot-inner { animation: none; transition: none; }');
  });

  it('mantém a interação com o mouse e a regra do Reservatório de Zona de Acumulação', () => {
    expect(find('.expectation-dot').body).toContain('pointer-events: auto');
    expect(find('.expectation-bubbles').body).toContain('pointer-events: none');
    expect(rules.filter((r) => r.selector.includes('expectation-dot') && r.selector.includes(':hover'))).toEqual([]);
    const accumulation = rules.filter((r) => r.selector.includes('reservoir-bubble--divergence'));
    expect(accumulation.map((r) => r.selector)).toEqual(['#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--divergence']);
    expect(declarations(accumulation[0].body)).toEqual({ background: '#d1d5db', color: '#111827', 'text-shadow': 'none' });
  });
});

describe('spec 0113: README', () => {
  it('documenta a divergência na linha do modal em Mapped features', () => {
    const readme = read('README.md');
    const section = readme.slice(readme.indexOf('Mapped features'));
    const line = section.split('\n').find((l) => l.startsWith('| Market Expectation 3-layer reservoir button and modal |'));
    expect(line).toBeDefined();
    const added = line!.slice(line!.indexOf('Since spec 0113'));
    expect(line).toContain('Since spec 0113');
    for (const text of [
      'light gray',
      '#d1d5db',
      'dark text',
      'when the coin is above the pair',
      '2 least active zones are below that pair',
      'when the coin is below the pair',
      '2 least active zones are above it',
      'borders and the floating animation are kept',
      'normal color',
      'when the divergence ends',
      'Divergência: zonas menos ativas abaixo do par mais ativo',
      'Divergência: zonas menos ativas acima do par mais ativo',
    ]) expect(added).toContain(text);
  });
});
