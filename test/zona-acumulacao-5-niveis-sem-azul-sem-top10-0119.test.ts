import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import * as acc from '../app/shared/accumulation-reservoir';
import { accumulationCounts, accumulationCountsTooltip } from '../app/shared/accumulation-counts';
import { reservoirEntries } from '../app/shared/reservoir-layout';
import { topMarketCapSymbols } from '../app/shared/reservoir-top-marketcap';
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

function functionBody(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  expect(end).toBeGreaterThan(start);
  return renderer.slice(start, end + 2);
}

type Level = 1 | 2 | 3 | 4 | 5;
const row = (zone: number, mostActiveZones: number[], leastActiveZones: number[], symbol = 'AUSDT'): MonitorRow =>
  ({ symbol, status: 'ok', zone, mostActiveZones, leastActiveZones });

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

function simulate(marketCaps?: Record<string, number>) {
  const layer = new FakeElement();
  const elements = new Map<string, FakeElement>();
  const zoneLayer = new FakeElement();
  const zoneElements = new Map<string, FakeElement>();
  const movements = new Map<string, string>();
  const context: any = {
    ...acc,
    ACCUMULATION_LABEL_WIDTH: 84,
    MOVEMENT_CLASSES: { up: 'reservoir-bubble--up', down: 'reservoir-bubble--down', neutral: 'reservoir-bubble--neutral' },
    buildAccumulationReservoir: () => {},
    showAccumulationEmpty: () => {},
    buildReservoir: () => {},
    reservoirEntries,
    reservoirMeta: () => 'meta',
    accMetaEl: { textContent: '' },
    reservoirMetaEl: { textContent: '' },
    accTank: { querySelector: () => layer, clientWidth: 800, clientHeight: 600 },
    reservoirTank: { querySelector: () => zoneLayer, clientWidth: 800, clientHeight: 600 },
    reservoirBubbles: zoneLayer,
    layoutReservoir: (entries: { symbol: string; label: string; zone: number }[]) => ({
      counts: [0, 0, 0, 0, 0, 0, 0, 0],
      bubbles: entries.map((e) => ({ symbol: e.symbol, label: e.label, zone: e.zone, d: 40, x: 0, y: 0 })),
    }),
    accCountEls: new Map([1, 2, 3, 4, 5].map((l) => [l, new FakeElement()])),
    reservoirCountEls: new Map([1, 2, 3, 4, 5, 6, 7, 8].map((l) => [l, new FakeElement()])),
    accBubbleEls: elements,
    bubbleEls: zoneElements,
    document: { createElement: () => new FakeElement() },
    bubbleFontSize: () => 12,
    movementTracker: { movementOf: (symbol: string) => movements.get(symbol) ?? 'neutral' },
    movementLabel: (m: string) => m,
    zoneBorder: (zone: number) => 'zone-' + zone,
    snapshot: null,
  };
  if (marketCaps) {
    context.marketCaps = marketCaps;
    context.topMarketCapSymbols = topMarketCapSymbols;
  }
  vm.createContext(context);
  const code = ts.transpileModule(
    ['applyBubbleMovement', 'renderAccumulationReservoir', 'renderReservoir'].map(functionBody).join('\n') +
    '\nglobalThis.render = renderAccumulationReservoir; globalThis.renderZones = renderReservoir;',
    { compilerOptions: { target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  vm.runInContext(code, context);
  const render = (rows: MonitorRow[]) => {
    context.snapshot = { rows, timeframe: '15m', loading: false };
    context.render();
  };
  const renderZones = (rows: MonitorRow[]) => {
    context.snapshot = { rows, timeframe: '15m', loading: false };
    context.renderZones(false);
  };
  return { elements, zoneElements, movements, render, renderZones };
}

const cases: { name: string; r: MonitorRow; level: Level; extra: string; cls: string | null }[] = [
  { name: 'antiga proximidade de compra', r: row(6, [3, 4, 5], [7, 1]), level: 5, extra: '', cls: null },
  { name: 'antiga proximidade de venda', r: row(3, [4, 5, 6], [2, 8]), level: 1, extra: '', cls: null },
  { name: 'confluência de alta', r: row(6, [3, 4, 5], [7, 8]), level: 5, extra: ' · Confluência de alta: preço e zonas menos ativas acima das mais ativas', cls: 'reservoir-bubble--confluence' },
  { name: 'confluência de baixa', r: row(3, [4, 5, 6], [1, 2]), level: 1, extra: ' · Confluência de baixa: preço e zonas menos ativas abaixo das mais ativas', cls: 'reservoir-bubble--confluence' },
  { name: 'divergência no nível 1', r: row(2, [3, 4, 5], [7, 8]), level: 1, extra: ' · Divergência: zonas menos ativas acima das mais ativas', cls: 'reservoir-bubble--divergence' },
  { name: 'divergência no nível 5', r: row(7, [4, 5, 6], [1, 2]), level: 5, extra: ' · Divergência: zonas menos ativas abaixo das mais ativas', cls: 'reservoir-bubble--divergence' },
  { name: 'nível intermediário', r: row(4, [3, 4, 5], [1, 8]), level: 3, extra: '', cls: null },
];

describe('spec 0119: título', () => {
  it('mostra o novo título e dá o mesmo nome acessível ao diálogo', () => {
    expect(html).toContain('<h2 id="accumulation-reservoir-title">Acumulação em 3 Zonas mais Ativas</h2>');
    expect(html).toMatch(/<div id="accumulation-reservoir-modal"[^>]*aria-labelledby="accumulation-reservoir-title"/);
    expect(html).toContain('<h2 id="reservoir-title">Reservatório de zonas</h2>');
  });

  it('atualiza a dica do botão que abre a tela', () => {
    expect(html).toMatch(/<button[^>]*id="market-accumulation"[^>]*aria-controls="accumulation-reservoir-modal"/);
    const counts = accumulationCounts([cases[0].r]);
    const tip = accumulationCountsTooltip(counts, false);
    expect(counts.available).toBe(true);
    expect(tip).toBe(
      'Acumulação em 3 Zonas mais Ativas · Nível 5: ' + counts.top + ' · Nível 1: ' + counts.bottom +
        ' · clique para abrir a Acumulação em 3 Zonas mais Ativas',
    );
    expect(tip.endsWith('· clique para abrir a Acumulação em 3 Zonas mais Ativas')).toBe(true);
    expect(tip).not.toContain('abrir o reservatório');
    expect(renderer).toContain('setTip(accumulationBtn, accumulationCountsTooltip(counts, loading));');
  });

  it('não deixa o nome antigo no código nem na documentação', () => {
    for (const p of [...walk('app'), 'static/index.html', 'static/styles.css', 'README.md']) {
      const text = read(p);
      expect(text, p).not.toContain('Reservatório de Zona de Acumulação');
      expect(text, p).not.toContain('Accumulation Zone Reservoir');
    }
  });
});

describe('spec 0119: remoções e preservação', () => {
  it('remove a regra do nome azul de todo o aplicativo', () => {
    expect('isNearSignalInAccumulationReservoir' in acc).toBe(false);
    for (const p of [...walk('app'), 'static/index.html', 'static/styles.css']) {
      const text = read(p);
      for (const removed of ['isNearSignalInAccumulationReservoir', 'reservoir-bubble--near-signal', 'A 1 zona de sinal de compra', 'A 1 zona de sinal de venda']) {
        expect(text, p).not.toContain(removed);
      }
    }
  });

  it('remove o top 10 somente da tela de 5 níveis', () => {
    const block = functionBody('renderAccumulationReservoir');
    const zones = functionBody('renderReservoir');
    for (const name of ['topMarketCapSymbols', 'reservoir-bubble--top10', 'Top 10 por marketcap']) {
      expect(block).not.toContain(name);
      expect(zones).toContain(name);
    }
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(clean).not.toContain('reservoir-bubble--confluence.reservoir-bubble--top10');
    const top = clean.match(/\.reservoir-bubble\.reservoir-bubble--top10\s*\{([^}]*)\}/);
    expect(top).not.toBeNull();
    expect(top![1]).toContain('#ffe600');
  });

  it('preserva as cores de confluência, divergência e a interação com o mouse', () => {
    const rule = (selector: string) => {
      const i = css.indexOf(selector + ' {');
      expect(i, selector).toBeGreaterThan(-1);
      return css.slice(i, css.indexOf('}', i));
    };
    const confluence = rule('#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--confluence');
    const divergence = rule('#accumulation-reservoir-bubbles .reservoir-bubble.reservoir-bubble--divergence');
    expect(confluence).toContain('background: #facc15');
    expect(divergence).toContain('background: #d1d5db');
    for (const r of [confluence, divergence]) {
      expect(r).toContain('color: #111827');
      expect(r).toContain('text-shadow: none');
    }
    expect(css).toContain('#accumulation-reservoir-bubbles .reservoir-bubble { pointer-events: auto; }');
  });
});

describe('spec 0119: renderização', () => {
  for (const c of cases) {
    it('renderiza sem marketcap: ' + c.name, () => {
      const sim = simulate();
      let original: FakeElement | undefined;
      for (const movement of ['up', 'down', 'neutral']) {
        sim.movements.set('AUSDT', movement);
        sim.render([c.r]);
        const el = sim.elements.get('AUSDT')!;
        expect(el).toBeDefined();
        if (original) expect(el).toBe(original);
        original = el;
        expect(acc.accumulationLevel(c.r)).toBe(c.level);
        expect([...el.classes].sort()).toEqual(['reservoir-bubble', 'reservoir-bubble--' + movement, ...(c.cls ? [c.cls] : [])].sort());
        expect(el.title).toBe('AUSDT · Z' + c.r.zone + ' · ' + acc.accumulationLevelLabel(c.level) + ' · ' + movement + c.extra);
        if (movement === 'neutral') expect(el.style.borderColor).toBe('zone-' + c.r.zone);
        else expect(el.style.borderColor).toBe('');
      }
    });
  }

  it('reaproveita o círculo em ciclos sucessivos sem as classes removidas', () => {
    const sim = simulate({ AUSDT: 1000 });
    sim.render([cases[0].r]);
    const el = sim.elements.get('AUSDT')!;
    for (const c of cases) {
      sim.render([c.r]);
      expect(sim.elements.get('AUSDT')).toBe(el);
      expect(el.classes.has('reservoir-bubble--top10')).toBe(false);
      expect(el.classes.has('reservoir-bubble--near-signal')).toBe(false);
      expect(el.classes.has('reservoir-bubble--confluence')).toBe(c.cls === 'reservoir-bubble--confluence');
      expect(el.classes.has('reservoir-bubble--divergence')).toBe(c.cls === 'reservoir-bubble--divergence');
    }
  });

  it('não diferencia maior e menor marketcap, mas preserva o contorno no Reservatório de zonas', () => {
    for (const c of cases) {
      const rows = Array.from({ length: 11 }, (_, i) => ({ ...c.r, symbol: 'C' + i + 'USDT' }));
      const caps: Record<string, number> = {};
      rows.forEach((r, i) => { caps[r.symbol] = 1100 - i * 100; });
      const top = topMarketCapSymbols(rows, caps);
      expect(top.has('C0USDT')).toBe(true);
      expect(top.has('C10USDT')).toBe(false);

      const sim = simulate(caps);
      for (const r of rows) sim.movements.set(r.symbol, 'up');
      sim.render(rows);
      const first = sim.elements.get('C0USDT')!;
      const last = sim.elements.get('C10USDT')!;
      expect([...first.classes].sort()).toEqual([...last.classes].sort());
      expect(first.classes.has('reservoir-bubble--top10')).toBe(false);
      expect(first.title).toBe(last.title.replace('C10USDT', 'C0USDT'));
      expect(first.style.borderColor).toBe(last.style.borderColor);

      sim.renderZones(rows);
      const zoneFirst = sim.zoneElements.get('C0USDT')!;
      const zoneLast = sim.zoneElements.get('C10USDT')!;
      expect(zoneFirst.classes.has('reservoir-bubble--top10')).toBe(true);
      expect(zoneFirst.title).toBe('C0USDT · Z' + c.r.zone + ' · up · Top 10 por marketcap');
      expect(zoneLast.classes.has('reservoir-bubble--top10')).toBe(false);
      expect(zoneLast.title).toBe('C10USDT · Z' + c.r.zone + ' · up');
    }
  });
});

describe('spec 0119: README', () => {
  it('documenta a tela renomeada sem os destaques removidos', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| "Acumulação em 3 Zonas mais Ativas" modal |'));
    expect(line).toBeDefined();
    expect(line).toContain('spec 0119');
    for (const removed of ['A 1 zona de sinal de compra', 'A 1 zona de sinal de venda', 'Top 10 por marketcap', 'dark inner ring']) {
      expect(line).not.toContain(removed);
    }
  });
});
