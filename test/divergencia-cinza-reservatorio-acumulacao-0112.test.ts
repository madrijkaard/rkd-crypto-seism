import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import {
  ACCUMULATION_LEVEL_COUNT,
  accumulationDivergenceTooltip,
  accumulationConfluenceTooltip,
  accumulationLevel,
  accumulationLevelLabel,
  accumulationReservoirDivergence,
  accumulationReservoirConfluence,
  accumulationReservoirEmptyMessage,
  accumulationReservoirEntries,
  isDivergenceInAccumulationReservoir,
  isNearSignalInAccumulationReservoir,
} from '../app/shared/accumulation-reservoir';
import { marketSignal } from '../app/shared/market-signal';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0112: no Reservatório de Zona de Acumulação, círculos cinza claro quando a zona atual (níveis 1 e 5)
// e as 2 zonas menos ativas estão em lados opostos das 3 zonas mais ativas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  leastActiveZones: number[] | undefined,
  status: RowStatus = 'ok',
  symbol = 'AUSDT',
): MonitorRow => ({ symbol, status, zone, mostActiveZones, leastActiveZones });

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [[...a]];
  const out: number[][] = [];
  a.forEach((v, i) => {
    for (const p of permutations([...a.slice(0, i), ...a.slice(i + 1)])) out.push([v, ...p]);
  });
  return out;
}

function expectNone(r: MonitorRow): void {
  expect(accumulationReservoirDivergence(r)).toBeUndefined();
  expect(isDivergenceInAccumulationReservoir(r)).toBe(false);
}

const level1 = () => row(2, [3, 5, 4], [7, 8]);
const level5 = () => row(7, [4, 5, 6], [1, 2]);

describe('spec 0112: detecção de divergência', () => {
  it('nível 1: atual Z2, mais ativas Z3, Z5, Z4 e menos ativas Z7, Z8', () => {
    const r = level1();
    expect(accumulationLevel(r)).toBe(1);
    expect(accumulationReservoirDivergence(r)).toBe('level1');
    expect(isDivergenceInAccumulationReservoir(r)).toBe(true);
  });

  it('nível 5: atual Z7, mais ativas Z4, Z5, Z6 e menos ativas Z1, Z2', () => {
    const r = level5();
    expect(accumulationLevel(r)).toBe(5);
    expect(accumulationReservoirDivergence(r)).toBe('level5');
    expect(isDivergenceInAccumulationReservoir(r)).toBe(true);
  });

  it('não depende da ordem das duas listas', () => {
    for (const top of permutations([3, 5, 4])) {
      for (const bottom of permutations([7, 8])) expect(accumulationReservoirDivergence(row(2, top, bottom))).toBe('level1');
    }
    for (const top of permutations([4, 5, 6])) {
      for (const bottom of permutations([1, 2])) expect(accumulationReservoirDivergence(row(7, top, bottom))).toBe('level5');
    }
  });

  it('aceita menos ativas não vizinhas, imediatas às mais ativas e zonas atuais mais distantes', () => {
    expect(accumulationReservoirDivergence(row(2, [3, 4, 5], [6, 8]))).toBe('level1');
    expect(accumulationReservoirDivergence(row(1, [3, 4, 5], [6, 8]))).toBe('level1');
    expect(accumulationReservoirDivergence(row(1, [3, 5, 4], [7, 8]))).toBe('level1');
    expect(accumulationReservoirDivergence(row(8, [4, 5, 6], [1, 3]))).toBe('level5');
  });
});

describe('spec 0112: casos sem divergência', () => {
  it('menos ativas divididas entre acima e abaixo', () => {
    expectNone(row(2, [3, 4, 5], [1, 8]));
    expectNone(row(2, [3, 4, 5], [8, 1]));
    expectNone(row(7, [4, 5, 6], [1, 8]));
    expectNone(row(7, [4, 5, 6], [8, 1]));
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

  it('menos ativas do mesmo lado da zona atual', () => {
    const a = row(3, [4, 5, 6], [1, 2]);
    const b = row(5, [2, 3, 4], [7, 8]);
    expect(accumulationLevel(a)).toBe(1);
    expect(accumulationLevel(b)).toBe(5);
    expectNone(a);
    expectNone(b);
  });

  it('criptos fora do reservatório', () => {
    for (const status of ['error', 'unavailable', 'loading'] as RowStatus[]) {
      expectNone({ ...level1(), status });
      expectNone({ ...level5(), status });
    }
    for (const zone of [undefined, 0, 9, 1.5, NaN]) {
      expectNone(row(zone, [3, 5, 4], [7, 8]));
      expectNone(row(zone, [4, 5, 6], [1, 2]));
    }
    expectNone(row(2, undefined, [7, 8]));
    expectNone(row(1, [3, 5, 6], [7, 8]));
    expectNone(row(8, [2, 4, 5], [1, 3]));
    expectNone(row(1, [3, 4], [7, 8]));
    const bull = row(7, [4, 5, 6], [7, 8]);
    const bear = row(1, [3, 4, 5], [1, 2]);
    expect(marketSignal(bull)).toBe('bull');
    expect(marketSignal(bear)).toBe('bear');
    expectNone(bull);
    expectNone(bear);
  });

  it('menos ativas ausentes ou inválidas: sem cinza, mas a cripto continua no reservatório', () => {
    const cases: [number, number[], unknown[]][] = [
      [2, [3, 4, 5], [undefined, [], [7], [6, 7, 8], [7, 7], [7, 9], [0, 8], [7, 7.5], [7, NaN], [5, 8], [7, 3], [7, 4]]],
      [7, [4, 5, 6], [undefined, [], [1], [1, 2, 3], [1, 1], [0, 2], [2, 9], [1, 1.5], [NaN, 2], [1, 4], [6, 2], [2, 5]]],
    ];
    for (const [zone, top, list] of cases) {
      for (const bottom of list) {
        const r = row(zone, top, bottom as number[] | undefined);
        expectNone(r);
        expect(accumulationReservoirEntries([r]).map((e) => e.zone)).toEqual([zone === 2 ? 1 : 5]);
      }
    }
  });

  it('não altera a linha recebida e mantém a cripto divergente no mesmo nível', () => {
    for (const [r, level] of [[level1(), 1], [level5(), 5]] as const) {
      const copy = JSON.parse(JSON.stringify(r));
      Object.freeze(r.mostActiveZones);
      Object.freeze(r.leastActiveZones);
      Object.freeze(r);
      expect(isDivergenceInAccumulationReservoir(r)).toBe(true);
      expect(r).toEqual(copy);
      expect(accumulationReservoirEntries([r]).map((e) => [e.symbol, e.zone])).toEqual([['AUSDT', level]]);
      expect(marketSignal(r)).toBeUndefined();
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

describe('spec 0112: integração no renderer', () => {
  it('recalcula a classe a cada renderização, depois de aplicar o movimento', () => {
    const block = functionBody('renderAccumulationReservoir');
    expect(renderer).toContain('accumulationReservoirDivergence,');
    expect(renderer).toContain('accumulationDivergenceTooltip,');
    const calc = "const divergence = row !== undefined ? accumulationReservoirDivergence(row) : undefined;";
    const toggle = "el.classList.toggle('reservoir-bubble--divergence', divergence !== undefined);";
    expect(block).toContain(calc);
    expect(block).toContain(toggle);
    expect(block).toContain('const row = rowOf.get(b.symbol);');
    expect(block.indexOf(toggle)).toBeGreaterThan(block.indexOf('applyBubbleMovement(el, movement, zone)'));
    expect(block.indexOf(toggle)).toBeGreaterThan(block.indexOf('if (!el) {'));
    expect(block).toMatch(/\+[\s\S]*accumulationDivergenceTooltip\(divergence\) \+\s*accumulationConfluenceTooltip\(confluence\);\s*if \(el\.title !== tip\) el\.title = tip;/);
  });

  it('texto da dica para level1, level5 e undefined', () => {
    expect(accumulationDivergenceTooltip('level1')).toBe(' · Divergência: zonas menos ativas acima das mais ativas');
    expect(accumulationDivergenceTooltip('level5')).toBe(' · Divergência: zonas menos ativas abaixo das mais ativas');
    expect(accumulationDivergenceTooltip(undefined)).toBe('');
  });

  it('não aplica a classe nem a dica em outras telas', () => {
    for (const name of ['renderReservoir', 'applyBubbleMovement', 'renderStackChart']) {
      const block = functionBody(name);
      expect(block).not.toContain('reservoir-bubble--divergence');
      expect(block).not.toContain('accumulationReservoirDivergence');
      expect(block).not.toContain('accumulationDivergenceTooltip');
    }
    expect((renderer.match(/reservoir-bubble--divergence/g) ?? []).length).toBe(1);
  });

  it('atualiza os mesmos círculos ao entrar, permanecer e sair da divergência', () => {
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
    let top = new Set<string>(['AUSDT']);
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
    const divergent = () => elements.get('AUSDT')!.classes.has('reservoir-bubble--divergence');

    const normal = row(3, [3, 4, 5], [7, 8]);
    render([normal]);
    const el = elements.get('AUSDT')!;
    expect(divergent()).toBe(false);

    for (const movement of ['up', 'down', 'neutral']) {
      movements.set('AUSDT', movement);
      render([level1()]);
      expect(elements.get('AUSDT')).toBe(el);
      expect(divergent()).toBe(true);
      expect(el.classes.has('reservoir-bubble--' + movement)).toBe(true);
      expect(el.classes.has('reservoir-bubble--top10')).toBe(true);
      expect(el.title).toBe(
        'AUSDT · Z2 · ' + accumulationLevelLabel(1) + ' · ' + movement +
        ' · Top 10 por marketcap · Divergência: zonas menos ativas acima das mais ativas',
      );
    }

    top = new Set<string>();
    render([row(7, [4, 5, 6], [1, 2])]);
    expect(divergent()).toBe(true);
    expect(el.title).toBe('AUSDT · Z7 · ' + accumulationLevelLabel(5) + ' · neutral · Divergência: zonas menos ativas abaixo das mais ativas');

    render([row(1, [4, 5, 6], [2, 8])]);
    expect(divergent()).toBe(false);
    expect(el.classes.has('reservoir-bubble--near-signal')).toBe(true);
    expect(el.style.borderColor).toBe('zone-1');
    expect(el.title).toBe('AUSDT · Z1 · ' + accumulationLevelLabel(1) + ' · neutral · A 1 zona de sinal de venda');

    render([row(7, [4, 5, 6], [7, 8])]);
    expect(elements.has('AUSDT')).toBe(false);
    render([level1()]);
    expect(elements.get('AUSDT')).not.toBe(el);
    expect(divergent()).toBe(true);
  });
});

describe('spec 0112: CSS', () => {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selector: m[1].trim(), body: m[2] }));

  it('fundo cinza claro e texto escuro, restritos ao reservatório e sem alterar bordas', () => {
    const selector = '#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--divergence';
    const found = rules.filter((r) => r.selector.includes('reservoir-bubble--divergence'));
    expect(found.map((r) => r.selector)).toEqual([selector]);
    const body = found[0].body;
    expect(body).toMatch(/(?:^|;)\s*background:\s*#d1d5db\s*;/);
    expect(body).toMatch(/(?:^|;)\s*color:\s*#111827\s*;/);
    expect(body).toMatch(/text-shadow:\s*none\s*;/);
    expect(body).not.toMatch(/border|box-shadow|outline|transition|!important/);
    const at = css.indexOf(selector);
    for (const previous of [
      '.reservoir-bubble{',
      '.reservoir-bubble--up {',
      '.reservoir-bubble--down {',
      '.reservoir-bubble.reservoir-bubble--near-signal {',
      '.reservoir-bubble.reservoir-bubble--top10 {',
    ]) {
      expect(css.indexOf(previous), previous).toBeGreaterThan(-1);
      expect(at, previous).toBeGreaterThan(css.indexOf(previous));
    }
  });

  it('ativa pointer-events somente nos círculos desse reservatório', () => {
    const enabled = rules.filter((r) => /reservoir-bubble/.test(r.selector) && /pointer-events:\s*auto/.test(r.body));
    expect(enabled.map((r) => r.selector)).toEqual(['#accumulation-reservoir-bubbles .reservoir-bubble']);
    expect(enabled[0].body.trim()).toBe('pointer-events: auto;');
    const layer = rules.find((r) => r.selector === '.reservoir-bubbles');
    expect(layer!.body).toMatch(/pointer-events:\s*none/);
    expect(rules.filter((r) => r.selector.includes('accumulation-reservoir-bubbles') && r.selector.includes(':hover'))).toEqual([]);
  });
});

describe('spec 0112: README', () => {
  it('documenta a divergência na linha do modal em Mapped features', () => {
    const readme = read('README.md');
    const section = readme.slice(readme.indexOf('Mapped features'));
    const line = section.split('\n').find((l) => l.startsWith('| "Reservatório de Zona de Acumulação" modal |'));
    expect(line).toBeDefined();
    expect(line).toContain('spec 0112');
    expect(line).toContain('divergence');
    expect(line).toContain('#d1d5db');
    expect(line).toContain('#111827');
    expect(line).toContain('Divergência: zonas menos ativas acima das mais ativas');
    expect(line).toContain('Divergência: zonas menos ativas abaixo das mais ativas');
    expect(line).toContain('applies only to the "Reservatório de Zona de Acumulação" modal');
  });
});
