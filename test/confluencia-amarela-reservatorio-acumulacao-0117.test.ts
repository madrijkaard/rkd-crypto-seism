import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import {
  ACCUMULATION_LEVEL_COUNT,
  accumulationConfluenceTooltip,
  accumulationDivergenceTooltip,
  accumulationLevel,
  accumulationLevelLabel,
  accumulationReservoirConfluence,
  accumulationReservoirDivergence,
  accumulationReservoirEmptyMessage,
  accumulationReservoirEntries,
  isConfluenceInAccumulationReservoir,
  isNearSignalInAccumulationReservoir,
} from '../app/shared/accumulation-reservoir';
import { marketSignal } from '../app/shared/market-signal';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0117: no Reservatório de Zona de Acumulação, círculos amarelos quando a zona atual (níveis 1 e 5)
// e as 2 zonas menos ativas estão do mesmo lado das 3 zonas mais ativas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const UP = ' · Confluência de alta: preço e zonas menos ativas acima das mais ativas';
const DOWN = ' · Confluência de baixa: preço e zonas menos ativas abaixo das mais ativas';

const row = (
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  leastActiveZones: unknown,
  status: RowStatus = 'ok',
  symbol = 'AUSDT',
): MonitorRow => ({ symbol, status, zone, mostActiveZones, leastActiveZones: leastActiveZones as number[] | undefined });

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [[...a]];
  const out: number[][] = [];
  a.forEach((v, i) => {
    for (const p of permutations([...a.slice(0, i), ...a.slice(i + 1)])) out.push([v, ...p]);
  });
  return out;
}

function expectConfluence(r: MonitorRow, expected: 'level1' | 'level5'): void {
  expect(accumulationLevel(r)).toBe(expected === 'level5' ? 5 : 1);
  expect(accumulationReservoirConfluence(r)).toBe(expected);
  expect(isConfluenceInAccumulationReservoir(r)).toBe(true);
  expect(accumulationReservoirDivergence(r)).toBeUndefined();
}

function expectNone(r: MonitorRow): void {
  expect(accumulationReservoirConfluence(r)).toBeUndefined();
  expect(isConfluenceInAccumulationReservoir(r)).toBe(false);
}

const bullish = () => row(6, [3, 5, 4], [7, 8]);
const bearish = () => row(3, [4, 6, 5], [1, 2]);

describe('spec 0117: detecção de confluência', () => {
  it('nível 5: confluência de alta', () => {
    expectConfluence(row(6, [3, 5, 4], [7, 8]), 'level5');
    expectConfluence(row(7, [2, 3, 4], [6, 8]), 'level5');
  });

  it('nível 1: confluência de baixa', () => {
    expectConfluence(row(3, [4, 5, 6], [1, 2]), 'level1');
    expectConfluence(row(2, [4, 5, 6], [1, 3]), 'level1');
  });

  it('não depende da ordem das duas listas', () => {
    const cases: [number, number[], number[], 'level1' | 'level5'][] = [
      [6, [3, 5, 4], [7, 8], 'level5'],
      [7, [2, 3, 4], [6, 8], 'level5'],
      [3, [4, 5, 6], [1, 2], 'level1'],
      [2, [4, 5, 6], [1, 3], 'level1'],
    ];
    for (const [zone, top, bottom, expected] of cases) {
      for (const a of permutations(top)) {
        for (const b of permutations(bottom)) expectConfluence(row(zone, a, b), expected);
      }
    }
  });

  it('aceita menos ativas não vizinhas entre si e imediatas às mais ativas', () => {
    expectConfluence(row(7, [3, 4, 5], [6, 8]), 'level5');
  });

  it('não exige proximidade de sinal e também ocorre junto com ela', () => {
    const up = row(4, [1, 2, 3], [7, 8]);
    expectConfluence(up, 'level5');
    expect(isNearSignalInAccumulationReservoir(up)).toBe(false);
    const down = row(5, [6, 7, 8], [1, 2]);
    expectConfluence(down, 'level1');
    expect(isNearSignalInAccumulationReservoir(down)).toBe(false);
    expect(isNearSignalInAccumulationReservoir(bullish())).toBe(true);
    expect(isNearSignalInAccumulationReservoir(bearish())).toBe(true);
  });
});

describe('spec 0117: casos sem confluência', () => {
  it('menos ativas divididas entre acima e abaixo', () => {
    for (const bottom of [[1, 8], [8, 1]]) {
      for (const zone of [6, 2]) {
        const r = row(zone, [3, 4, 5], bottom);
        expect(accumulationLevel(r)).toBe(zone === 6 ? 5 : 1);
        expectNone(r);
        expect(accumulationReservoirDivergence(r)).toBeUndefined();
      }
    }
  });

  it('lados opostos: são as divergências da spec 0112 e continuam sendo', () => {
    const a = row(2, [3, 5, 4], [7, 8]);
    const b = row(7, [4, 5, 6], [1, 2]);
    expectNone(a);
    expectNone(b);
    expect(accumulationReservoirDivergence(a)).toBe('level1');
    expect(accumulationReservoirDivergence(b)).toBe('level5');
  });

  it('níveis 2, 3 e 4', () => {
    for (const zone of [3, 4, 5]) {
      for (const bottom of [[7, 8], [1, 2]]) {
        const r = row(zone, [3, 4, 5], bottom);
        expect(accumulationLevel(r)).toBe(zone - 1);
        expectNone(r);
      }
    }
  });

  it('criptos fora do reservatório', () => {
    const outside: MonitorRow[] = [];
    for (const status of ['error', 'unavailable', 'loading'] as RowStatus[]) {
      outside.push({ ...bullish(), status }, { ...bearish(), status });
    }
    for (const zone of [undefined, 0, 9, 1.5, NaN]) {
      outside.push(row(zone, [3, 5, 4], [7, 8]), row(zone, [4, 5, 6], [1, 2]));
    }
    const invalidTops: (number[] | undefined)[] = [undefined, [], [3, 4], [3, 4, 6], [4, 4, 5], [2, 3, 4, 5]];
    for (const top of invalidTops) {
      outside.push(row(8, top, [8, 7]), row(7, top, [7, 8]));
    }
    outside.push(
      row(7, undefined, [8, 6]),
      row(5, undefined, [7, 8]),
      row(5, [2, 3], [7, 8]),
      row(5, [1, 2, 4], [7, 8]),
      row(1, [3, 4], [1, 2]),
      row(2, [4, 5, 7], [3, 8]),
      row(8, [3, 5, 6], [7, 6]),
    );
    // Confluent-looking rows whose most active zones are missing, incomplete or not adjacent.
    outside.push(row(6, undefined, [7, 8]), row(6, [4, 5], [7, 8]), row(6, [2, 3, 5], [7, 8]));
    outside.push(row(3, undefined, [1, 2]), row(3, [4, 5], [1, 2]), row(3, [4, 5, 7], [1, 2]));
    for (const r of outside) {
      expectNone(r);
      expect(accumulationReservoirEntries([r])).toEqual([]);
    }
  });

  it('cripto que já tem sinal continua fora do reservatório e com o mesmo sinal', () => {
    const cases: [MonitorRow, 'bull' | 'bear'][] = [
      [row(7, [3, 4, 5], [7, 8]), 'bull'],
      [row(8, [3, 4, 5], [7, 8]), 'bull'],
      [row(1, [4, 5, 6], [1, 2]), 'bear'],
      [row(2, [4, 5, 6], [1, 2]), 'bear'],
    ];
    for (const [r, signal] of cases) {
      expect(marketSignal(r)).toBe(signal);
      expect(accumulationLevel(r)).toBeUndefined();
      expect(accumulationReservoirEntries([r])).toEqual([]);
      expectNone(r);
      expect(marketSignal(r)).toBe(signal);
    }
  });

  it('menos ativas ausentes ou inválidas: sem amarelo, mas a cripto elegível continua no reservatório', () => {
    const cases: [number, number[], number, unknown[]][] = [
      [6, [3, 5, 4], 5, [
        undefined, null, 'invalid', 7, {}, [], [7], [6, 7, 8], [7, 7],
        [7, 9], [0, 7], [7, 7.5], [7, NaN], [3, 7], [4, 8], [5, 7], ['7', 8],
      ]],
      [3, [4, 6, 5], 1, [
        undefined, null, 'invalid', 1, {}, [], [1], [1, 2, 3], [1, 1],
        [0, 2], [2, 9], [1, 1.5], [NaN, 2], [1, 4], [1, 5], [2, 6], [1, '2'],
      ]],
    ];
    for (const [zone, top, level, list] of cases) {
      for (const bottom of list) {
        const r = row(zone, top, bottom);
        expectNone(r);
        expect(accumulationReservoirEntries([r]).map((e) => e.zone)).toEqual([level]);
      }
    }
  });

  it('não altera a linha recebida e mantém a cripto em confluência no mesmo nível', () => {
    for (const [r, level] of [[bullish(), 5], [bearish(), 1]] as const) {
      const copy = structuredClone(r);
      Object.freeze(r.mostActiveZones);
      Object.freeze(r.leastActiveZones);
      Object.freeze(r);
      expect(isConfluenceInAccumulationReservoir(r)).toBe(true);
      expect(r).toEqual(copy);
      expect(accumulationReservoirEntries([r]).map((e) => [e.symbol, e.zone])).toEqual([['AUSDT', level]]);
      expect(marketSignal(r)).toBeUndefined();
    }
  });

  it('exclusão mútua em todas as combinações de zonas', () => {
    let combinations = 0;
    let ups = 0;
    let downs = 0;
    let divergences = 0;
    for (let low = 1; low <= 6; low++) {
      const high = low + 2;
      const top = [high, low, low + 1];
      for (let zone = 1; zone <= 8; zone++) {
        for (let a = 1; a <= 8; a++) {
          for (let b = a + 1; b <= 8; b++) {
            if (top.includes(a) || top.includes(b)) continue;
            const r = row(zone, top, [a, b]);
            const level = accumulationLevel(r);
            const confluence = accumulationReservoirConfluence(r);
            const divergence = accumulationReservoirDivergence(r);
            combinations++;
            expect(confluence !== undefined && divergence !== undefined).toBe(false);
            const up = level === 5 && zone > high && a > high && b > high;
            const down = level === 1 && zone < low && a < low && b < low;
            expect(confluence === 'level5').toBe(up);
            expect(confluence === 'level1').toBe(down);
            if (!up && !down) expectNone(r);
            if (up) ups++;
            if (down) downs++;
            if (divergence !== undefined) divergences++;
          }
        }
      }
    }
    expect(combinations).toBe(6 * 8 * 10);
    expect(ups).toBeGreaterThan(0);
    expect(downs).toBeGreaterThan(0);
    expect(divergences).toBeGreaterThan(0);
  });
});

function functionBody(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  expect(end).toBeGreaterThan(start);
  return renderer.slice(start, end + 2);
}

describe('spec 0117: integração no renderer', () => {
  it('recalcula a classe a cada renderização, depois de aplicar o movimento e a divergência', () => {
    const block = functionBody('renderAccumulationReservoir');
    const imports = renderer.slice(0, renderer.indexOf("} from '../shared/accumulation-reservoir.js';"));
    expect(imports).toContain('accumulationReservoirConfluence,');
    expect(imports).toContain('accumulationConfluenceTooltip,');
    const calc = 'const confluence = row !== undefined ? accumulationReservoirConfluence(row) : undefined;';
    const toggle = "el.classList.toggle('reservoir-bubble--confluence', confluence !== undefined);";
    expect(block).toContain(calc);
    expect(block).toContain(toggle);
    expect(block.indexOf(toggle)).toBeGreaterThan(block.indexOf('applyBubbleMovement(el, movement, zone)'));
    expect(block.indexOf(toggle)).toBeGreaterThan(
      block.indexOf("el.classList.toggle('reservoir-bubble--divergence', divergence !== undefined);"),
    );
    expect(block).toMatch(/accumulationDivergenceTooltip\(divergence\) \+\s*accumulationConfluenceTooltip\(confluence\);\s*if \(el\.title !== tip\) el\.title = tip;/);
  });

  it('texto da dica para level5, level1 e undefined; a dica da divergência não mudou', () => {
    expect(accumulationConfluenceTooltip('level5')).toBe(UP);
    expect(accumulationConfluenceTooltip('level1')).toBe(DOWN);
    expect(accumulationConfluenceTooltip(undefined)).toBe('');
    expect(accumulationDivergenceTooltip('level1')).toBe(' · Divergência: zonas menos ativas acima das mais ativas');
    expect(accumulationDivergenceTooltip('level5')).toBe(' · Divergência: zonas menos ativas abaixo das mais ativas');
    expect(accumulationDivergenceTooltip(undefined)).toBe('');
  });

  it('não aplica a classe, a detecção nem a dica em outras telas', () => {
    const tokens = [
      'reservoir-bubble--confluence',
      'accumulationReservoirConfluence',
      'isConfluenceInAccumulationReservoir',
      'accumulationConfluenceTooltip',
      'Confluência de alta',
      'Confluência de baixa',
    ];
    for (const name of [
      'renderReservoir', 'applyBubbleMovement', 'renderStackChart', 'renderExpectationReservoir',
      'render', 'renderUnsafe', 'renderZoneChart', 'renderVsBtcChart', 'setAccumulationCell', 'setSignal',
    ]) {
      const block = functionBody(name);
      for (const token of tokens) expect(block, name + ': ' + token).not.toContain(token);
    }
    const outside = renderer
      .replace(functionBody('renderAccumulationReservoir'), '')
      .replace(/import \{[\s\S]*?\} from '\.\.\/shared\/accumulation-reservoir\.js';/, '');
    for (const token of tokens) expect(outside, token).not.toContain(token);
    for (const token of ['reservoir-bubble--confluence', 'accumulationReservoirConfluence', 'accumulationConfluenceTooltip']) {
      expect(renderer.split(token).length - 1, token).toBe(token === 'reservoir-bubble--confluence' ? 1 : 2);
    }
    const shared = path.join(root, 'app');
    for (const file of fs.readdirSync(shared, { recursive: true, encoding: 'utf8' })) {
      if (!file.endsWith('.ts')) continue;
      const rel = path.join('app', file).split(path.sep).join('/');
      if (rel === 'app/renderer/renderer.ts' || rel === 'app/shared/accumulation-reservoir.ts') continue;
      const content = read('app', file);
      for (const token of tokens) expect(content, rel).not.toContain(token);
    }
  });

  it('atualiza o mesmo círculo entre normal, confluência de alta, top 10, divergência, confluência de baixa e normal', () => {
    class FakeElement {
      classes = new Set<string>();
      classList = {
        toggle: (name: string, on: boolean) => {
          if (on) this.classes.add(name);
          else this.classes.delete(name);
        },
      };
      style: Record<string, string> = {};
      dataset: Record<string, string> = {};
      title = '';
      textContent = '';
      firstElementChild: FakeElement | null = null;
      set className(value: string) { this.classes = new Set(value.split(' ')); }
      append(child: FakeElement): void { if (!this.firstElementChild) this.firstElementChild = child; }
      remove(): void {}
    }
    const layer = new FakeElement();
    const elements = new Map<string, FakeElement>();
    const movements = new Map<string, string>();
    let top = new Set<string>();
    const context: any = {
      ACCUMULATION_LEVEL_COUNT,
      ACCUMULATION_LABEL_WIDTH: 84,
      MOVEMENT_CLASSES: { up: 'reservoir-bubble--up', down: 'reservoir-bubble--down', neutral: 'reservoir-bubble--neutral' },
      accumulationDivergenceTooltip,
      accumulationConfluenceTooltip,
      accumulationLevelLabel,
      accumulationReservoirDivergence,
      accumulationReservoirConfluence,
      accumulationReservoirEmptyMessage,
      accumulationReservoirEntries,
      isNearSignalInAccumulationReservoir,
      buildAccumulationReservoir: () => {},
      showAccumulationEmpty: () => {},
      reservoirMeta: () => 'meta',
      accMetaEl: { textContent: '' },
      accTank: { querySelector: () => layer, clientWidth: 800, clientHeight: 600 },
      topMarketCapSymbols: () => top,
      marketCaps: new Map(),
      layoutReservoir: (entries: { symbol: string; zone: number }[]) => ({
        counts: [0, 0, 0, 0, 0],
        bubbles: entries.map((e) => ({ symbol: e.symbol, label: e.symbol, zone: e.zone, d: 40, x: 0, y: 0 })),
      }),
      accCountEls: new Map([1, 2, 3, 4, 5].map((l) => [l, { textContent: '' }])),
      accBubbleEls: elements,
      document: { createElement: () => new FakeElement() },
      bubbleFontSize: () => 12,
      movementTracker: { movementOf: (symbol: string) => movements.get(symbol) ?? 'neutral' },
      movementLabel: (m: string) => m,
      zoneBorder: (zone: number) => 'zone-' + zone,
      snapshot: null,
    };
    vm.createContext(context);
    const code = ts.transpileModule(
      functionBody('applyBubbleMovement') + '\n' + functionBody('renderAccumulationReservoir') +
      '\nglobalThis.render = renderAccumulationReservoir;',
      { compilerOptions: { target: ts.ScriptTarget.ES2020 } },
    ).outputText;
    vm.runInContext(code, context);
    const render = (rows: MonitorRow[]) => {
      context.snapshot = { rows, timeframe: '15m', loading: false };
      context.render();
    };

    const check = (state: 'normal' | 'level5' | 'level1' | 'divergent', isTop: boolean, title: string): void => {
      expect(elements.get('AUSDT')).toBe(el);
      expect(el.classes.has('reservoir-bubble--confluence')).toBe(state === 'level5' || state === 'level1');
      expect(el.classes.has('reservoir-bubble--divergence')).toBe(state === 'divergent');
      expect(el.classes.has('reservoir-bubble--top10')).toBe(isTop);
      expect(el.title).toBe(title);
    };

    const normal = row(4, [3, 4, 5], [7, 8]);
    render([normal]);
    const el = elements.get('AUSDT')!;
    check('normal', false, 'AUSDT · Z4 · ' + accumulationLevelLabel(3) + ' · neutral');

    movements.set('AUSDT', 'up');
    render([bullish()]);
    check('level5', false, 'AUSDT · Z6 · ' + accumulationLevelLabel(5) + ' · up · A 1 zona de sinal de compra' + UP);
    expect(el.classes.has('reservoir-bubble--up')).toBe(true);
    expect(el.classes.has('reservoir-bubble--near-signal')).toBe(true);

    movements.set('AUSDT', 'down');
    render([bullish()]);
    check('level5', false, 'AUSDT · Z6 · ' + accumulationLevelLabel(5) + ' · down · A 1 zona de sinal de compra' + UP);
    expect(el.classes.has('reservoir-bubble--down')).toBe(true);

    top = new Set<string>(['AUSDT']);
    render([bullish()]);
    check('level5', true, 'AUSDT · Z6 · ' + accumulationLevelLabel(5) +
      ' · down · Top 10 por marketcap · A 1 zona de sinal de compra' + UP);

    top = new Set<string>();
    render([row(4, [1, 2, 3], [7, 8])]);
    check('level5', false, 'AUSDT · Z4 · ' + accumulationLevelLabel(5) + ' · down' + UP);
    expect(el.classes.has('reservoir-bubble--near-signal')).toBe(false);

    top = new Set<string>(['AUSDT']);
    render([row(4, [3, 4, 5], [7, 8])]);
    check('normal', true, 'AUSDT · Z4 · ' + accumulationLevelLabel(3) + ' · down · Top 10 por marketcap');
    render([bullish()]);
    top = new Set<string>();

    render([row(7, [4, 5, 6], [1, 2])]);
    check('divergent', false, 'AUSDT · Z7 · ' + accumulationLevelLabel(5) +
      ' · down · Divergência: zonas menos ativas abaixo das mais ativas');

    top = new Set<string>(['AUSDT']);
    render([row(7, [4, 5, 6], [1, 2])]);
    check('divergent', true, 'AUSDT · Z7 · ' + accumulationLevelLabel(5) +
      ' · down · Top 10 por marketcap · Divergência: zonas menos ativas abaixo das mais ativas');

    render([bearish()]);
    check('level1', true, 'AUSDT · Z3 · ' + accumulationLevelLabel(1) +
      ' · down · Top 10 por marketcap · A 1 zona de sinal de venda' + DOWN);

    render([bullish()]);
    check('level5', true, 'AUSDT · Z6 · ' + accumulationLevelLabel(5) +
      ' · down · Top 10 por marketcap · A 1 zona de sinal de compra' + UP);
    render([bearish()]);
    check('level1', true, 'AUSDT · Z3 · ' + accumulationLevelLabel(1) +
      ' · down · Top 10 por marketcap · A 1 zona de sinal de venda' + DOWN);

    top = new Set<string>();
    movements.set('AUSDT', 'neutral');
    render([row(3, [4, 5, 6], [2, 8])]);
    check('normal', false, 'AUSDT · Z3 · ' + accumulationLevelLabel(1) + ' · neutral · A 1 zona de sinal de venda');
    expect(el.classes.has('reservoir-bubble--neutral')).toBe(true);
    expect(el.classes.has('reservoir-bubble--near-signal')).toBe(true);
    expect(el.style.borderColor).toBe('zone-3');

    render([bullish()]);
    expect(el.classes.has('reservoir-bubble--confluence')).toBe(true);
    render([row(7, [3, 4, 5], [7, 8])]);
    expect(elements.has('AUSDT')).toBe(false);

    render([normal]);
    const recreated = elements.get('AUSDT')!;
    expect(recreated).not.toBe(el);
    expect(recreated.classes.has('reservoir-bubble--confluence')).toBe(false);
    render([]);
    expect(elements.has('AUSDT')).toBe(false);
    render([bearish()]);
    expect(elements.get('AUSDT')!.classes.has('reservoir-bubble--confluence')).toBe(true);
  });
});

describe('spec 0117: CSS', () => {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selector: m[1].trim(), body: m[2].trim() }));
  const selector = '#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--confluence';
  const topSelector = selector + '.reservoir-bubble--top10';
  const body = (s: string): string => {
    const found = rules.filter((r) => r.selector === s);
    expect(found.length, s).toBe(1);
    return found[0].body;
  };
  const declarations = (s: string): string[] => body(s).split(';').map((d) => d.trim()).filter(Boolean);

  it('fundo amarelo e texto escuro, inclusive sobre o azul de proximidade, sem alterar bordas', () => {
    expect(declarations(selector)).toEqual(['background: #facc15', 'color: #111827', 'text-shadow: none']);
    expect(body(selector)).not.toMatch(/border|box-shadow|outline|transition|font-weight|!important|pointer-events/);
    const at = css.indexOf(selector + ' {');
    expect(at).toBeGreaterThan(-1);
    for (const previous of [
      '.reservoir-bubble{',
      '.reservoir-bubble--up {',
      '.reservoir-bubble--down {',
      '.reservoir-bubble.reservoir-bubble--near-signal {',
      '.reservoir-bubble.reservoir-bubble--top10 {',
      '#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--divergence {',
    ]) {
      expect(css.indexOf(previous), previous).toBeGreaterThan(-1);
      expect(at, previous).toBeGreaterThan(css.indexOf(previous));
    }
  });

  it('top 10 em confluência recebe o anel interno escuro e mantém as sombras externas', () => {
    expect(declarations(topSelector)).toEqual([
      'box-shadow: inset 0 0 0 2px #111827, 0 1px 3px rgba(0, 0, 0, 0.45), 0 0 8px 1px rgba(255, 230, 0, 0.75)',
    ]);
  });

  it('toda regra de confluência fica restrita ao Reservatório de Zona de Acumulação', () => {
    const found = rules.filter((r) => r.selector.includes('confluence'));
    expect(found.map((r) => r.selector)).toEqual([selector, topSelector]);
    for (const r of found) {
      for (const part of r.selector.split(',')) expect(part.trim().startsWith('#accumulation-reservoir-bubbles ')).toBe(true);
      expect(r.selector).not.toContain(':hover');
      expect(r.body).not.toMatch(/border|outline|transition|width|height|!important|pointer-events/);
    }
  });

  it('mantém as regras de divergência, top 10, movimento e proximidade de sinal', () => {
    expect(declarations('#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--divergence')).toEqual([
      'background: #d1d5db', 'color: #111827', 'text-shadow: none',
    ]);
    expect(declarations('.reservoir-bubble.reservoir-bubble--top10')).toEqual([
      'border-color: #ffe600 !important',
      'border-style: solid',
      'border-width: 3px',
      'box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45), 0 0 8px 1px rgba(255, 230, 0, 0.75)',
    ]);
    expect(declarations('.reservoir-bubble--up')).toEqual([
      'background: #15803d', 'border-color: #4ade80', 'border-width: 2px',
      'box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45)', 'color: #ffffff',
    ]);
    expect(declarations('.reservoir-bubble--down')).toEqual([
      'background: #dc2626', 'border-color: #f87171', 'border-width: 2px',
      'box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45)', 'color: #ffffff',
    ]);
    expect(declarations('.reservoir-bubble.reservoir-bubble--near-signal')).toEqual([
      'color: #38bdf8', 'font-weight: 700', 'text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85)',
    ]);
    expect(css).toContain('background 400ms ease');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.reservoir-bubble \{ transition: none; \}/);
  });

  it('mantém pointer-events nos círculos desse reservatório', () => {
    const enabled = rules.filter((r) => /reservoir-bubble/.test(r.selector) && /pointer-events:\s*auto/.test(r.body));
    expect(enabled.map((r) => r.selector)).toEqual(['#accumulation-reservoir-bubbles .reservoir-bubble']);
    expect(enabled[0].body).toBe('pointer-events: auto;');
    expect(body('.reservoir-bubbles')).toMatch(/pointer-events:\s*none/);
  });
});

describe('spec 0117: README', () => {
  it('documenta a confluência na linha do modal em Mapped features e preserva a divergência', () => {
    const readme = read('README.md');
    const section = readme.slice(readme.indexOf('Mapped features'));
    const line = section.split('\n').find((l) => l.startsWith('| "Reservatório de Zona de Acumulação" modal |'));
    expect(line).toBeDefined();
    for (const text of [
      'spec 0117', 'bullish confluence', 'bearish confluence', '#facc15', '#111827', UP.trim().replace(/^· /, ''),
      DOWN.trim().replace(/^· /, ''), 'spec 0112', 'divergence', '#d1d5db',
    ]) expect(line).toContain(text);
    const added = line!.slice(line!.indexOf('Since spec 0117'));
    expect(added).toContain('This confluence rule applies only to the "Reservatório de Zona de Acumulação" modal');
    expect(added).toContain('sound alarm');
  });
});
