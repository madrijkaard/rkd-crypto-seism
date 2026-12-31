import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import * as expectation from '../app/shared/expectation-reservoir';
import * as accumulation from '../app/shared/accumulation-reservoir';
import { bubbleFontSize, layoutReservoir } from '../app/shared/reservoir-layout';
import { zoneColor } from '../app/shared/zone-colors';
import { EXPECTATION_RESERVOIR_ICON } from '../app/shared/expectation-reservoir-icon';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0114: a Acumulação em 2 Zonas mais Ativas segue o visual da Acumulação em 3 Zonas mais Ativas, sem mudar as regras.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const html = read('static', 'index.html');

const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map((m) => ({ selector: m[1].trim(), body: m[2].trim() }));

function declarations(body: string): Record<string, string> {
  return Object.fromEntries(body.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf(':');
    return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
  }));
}

function style(selector: string): Record<string, string> {
  const r = rules.find((x) => x.selector === selector);
  expect(r, selector).toBeDefined();
  return declarations(r!.body);
}

function functionBody(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  expect(end).toBeGreaterThan(start);
  return renderer.slice(start, end + 2);
}

function constants(name: string): string {
  const start = renderer.indexOf('const ' + name);
  expect(start, name).toBeGreaterThan(-1);
  const first = renderer.slice(start, renderer.indexOf('\n', start));
  if (first.trimEnd().endsWith(';')) return first;
  const end = renderer.indexOf('\n};', start);
  return renderer.slice(start, end + 3);
}

class FakeElement {
  id = '';
  className = '';
  properties: Record<string, string> = {};
  writes: [string, string][] = [];
  style: any = {
    setProperty: (k: string, v: string) => { this.properties[k] = v; this.writes.push([k, v]); },
    getPropertyValue: (k: string) => this.properties[k] ?? '',
  };
  dataset: Record<string, string> = {};
  title = '';
  textContent = '';
  hidden = false;
  clientWidth = 1000;
  clientHeight = 700;
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  removed = false;

  append(...children: FakeElement[]): void {
    for (const c of children) {
      c.parent = this;
      this.children.push(c);
    }
  }
  remove(): void {
    this.removed = true;
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  querySelector(selector: string): FakeElement | null {
    const cls = selector.slice(1);
    for (const c of this.children) {
      if (c.className.split(/\s+/).includes(cls)) return c;
      const found = c.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
}

const cls = (e: FakeElement) => e.className.split(/\s+/).filter(Boolean);

const row = (
  symbol: string,
  zone: number,
  mostActiveZones: number[] = [4, 5, 1],
  leastActiveZones?: number[],
): MonitorRow => ({ symbol: symbol + 'USDT', status: 'ok', zone, mostActiveZones, leastActiveZones });

function harness() {
  const body = new FakeElement();
  const accBody = new FakeElement();
  const context: any = {
    ...expectation,
    ...accumulation,
    expectationTank: undefined,
    expectationEmpty: undefined,
    expectationCountEls: new Map<number, FakeElement>(),
    expectationDotEls: new Map<string, { dot: FakeElement; inner: FakeElement; label: FakeElement }>(),
    expectationBody: body,
    expectationMetaEl: { textContent: '' },
    accTank: undefined,
    accEmpty: undefined,
    accCountEls: new Map<number, FakeElement>(),
    accBody,
    document: { createElement: () => new FakeElement() },
    layoutReservoir,
    bubbleFontSize,
    zoneColor,
    snapshot: null,
  };
  vm.createContext(context);
  const code = ts.transpileModule([
    ...['EXPECTATION_LABEL_WIDTH', 'EXPECTATION_BAND_CLASS', 'EXPECTATION_DOT_CLASS', 'EXPECTATION_PAIR_CAPTION'].map(constants),
    ...['zoneBorder', 'buildExpectationReservoir', 'showExpectationEmpty', 'clearExpectationDots', 'renderExpectationReservoir', 'buildAccumulationReservoir'].map(functionBody),
    'globalThis.render = renderExpectationReservoir; globalThis.buildAccumulation = buildAccumulationReservoir;',
  ].join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInContext(code, context);
  const render = (rows: MonitorRow[]) => {
    context.snapshot = { rows, timeframe: '15m', loading: false };
    context.render();
  };
  const tank = () => body.children[0];
  const bands = () => tank().children[0].children;
  const layer = () => tank().children[1];
  const dot = (symbol: string) => layer().children.find((d) => d.dataset.symbol === symbol + 'USDT');
  const labels = () => bands().map((b) => b.children[0].children.map((c) => c.textContent));
  return { context, body, accBody, render, tank, bands, layer, dot, labels };
}

const neutral = 'radial-gradient(circle at 32% 28%, rgba(255,255,255,.42) 0%, rgba(255,255,255,.12) 18%, rgba(120,190,255,.16) 45%, rgba(20,60,140,.30) 100%)';
const divergenceSelector = '#expectation-reservoir-bubbles .expectation-dot.expectation-dot--divergence .expectation-dot-inner';

describe('spec 0114: estrutura compartilhada com a Acumulação em 3 Zonas mais Ativas', () => {
  it('combina as classes do recipiente, das camadas, dos rótulos e dos círculos, mantendo os IDs', () => {
    const h = harness();
    h.render([row('SOL', 7)]);
    expect(h.tank().id).toBe('expectation-reservoir-tank');
    expect(cls(h.tank())).toEqual(['expectation-tank', 'reservoir-tank']);
    expect(cls(h.tank().children[0])).toEqual(['expectation-bands', 'reservoir-zones']);
    expect(h.bands().map(cls)).toEqual([
      ['expectation-band', 'expectation-band--top', 'reservoir-zone'],
      ['expectation-band', 'expectation-band--mid', 'reservoir-zone'],
      ['expectation-band', 'expectation-band--bottom', 'reservoir-zone'],
    ]);
    for (const band of h.bands()) {
      const side = band.children[0];
      expect(cls(side)).toEqual(['expectation-side', 'reservoir-side', 'accumulation-reservoir-side']);
      expect(side.children.map(cls)).toEqual([
        ['expectation-name', 'accumulation-reservoir-name'],
        ['expectation-short', 'accumulation-reservoir-short'],
        ['expectation-count', 'reservoir-count'],
      ]);
    }
    expect(h.layer().id).toBe('expectation-reservoir-bubbles');
    expect(cls(h.layer())).toEqual(['expectation-bubbles', 'reservoir-bubbles']);
    expect(h.tank().querySelector('.expectation-bubbles')).toBe(h.layer());
    expect(h.body.children[1].id).toBe('expectation-reservoir-empty');
    expect(h.body.children[1].className).toBe('reservoir-empty');

    const d = h.dot('SOL')!;
    expect(d.className).toBe('expectation-dot expectation-dot--top');
    expect(d.children).toHaveLength(1);
    expect(d.children[0].className).toBe('expectation-dot-inner');
    expect(d.children[0].children[0].textContent).toBe('SOL');
  });

  it('mostra as camadas de cima para baixo em três linhas, com contadores e dicas', () => {
    const h = harness();
    h.render([row('SOL', 7), row('ETH', 6), row('ADA', 4), row('DOT', 2), row('LINK', 1), row('XRP', 3)]);
    expect(h.bands().map((b) => b.dataset.level)).toEqual(['3', '2', '1']);
    expect(h.labels()).toEqual([
      ['Acima', 'do par', '2'],
      ['Meio', 'no par', '1'],
      ['Abaixo', 'do par', '3'],
    ]);
    expect(h.bands().map((b) => b.title)).toEqual([
      'Acima: zona atual acima das 2 zonas mais ativas vizinhas',
      'Meio: zona atual em uma das 2 zonas mais ativas vizinhas',
      'Abaixo: zona atual abaixo das 2 zonas mais ativas vizinhas',
    ]);
    expect(h.context.expectationMetaEl.textContent).toBe('15m · 6 paridades');

    const tank = h.tank();
    h.render([]);
    expect(h.tank()).toBe(tank);
    expect(tank.hidden).toBe(true);
    expect(h.body.children[1].hidden).toBe(false);
    expect(h.layer().children).toHaveLength(0);
    h.render([row('SOL', 7)]);
    expect(tank.hidden).toBe(false);
    expect(h.body.children[1].hidden).toBe(true);
  });
});

describe('spec 0114: CSS do recipiente, das camadas e dos rótulos', () => {
  it('usa o fundo azul contínuo, as ondas e as divisórias do Reservatório', () => {
    const tank = style('.reservoir-tank');
    expect(tank).toMatchObject({
      position: 'relative',
      width: '100%',
      height: '100%',
      'border-radius': '16px',
      overflow: 'hidden',
      border: '1px solid rgba(140,200,255,.28)',
      background: 'linear-gradient(180deg, rgba(70,160,230,.30) 0%, rgba(40,120,210,.24) 18%, rgba(25,80,175,.26) 45%, rgba(14,48,125,.34) 72%, rgba(8,28,85,.46) 100%), #0f1626',
    });
    expect(tank['box-shadow']).toContain('inset 0 -30px 60px rgba(0,10,40,.45)');
    expect(style('.reservoir-tank::before').background).toContain('linear-gradient');
    expect(style('.reservoir-tank::after').background).toContain('radial-gradient');
    expect(style('.reservoir-empty[hidden], .reservoir-tank[hidden]').display).toBe('none');

    expect(style('.reservoir-zones')).toMatchObject({ position: 'absolute', inset: '0', display: 'flex', 'flex-direction': 'column' });
    expect(style('.reservoir-zone')).toMatchObject({ flex: '1', position: 'relative', 'border-bottom': '1px solid rgba(170,210,255,.10)' });
    expect(style('.reservoir-zone:last-child')['border-bottom']).toBe('0');

    expect(style('.expectation-band--top')).toEqual({ background: 'transparent' });
    expect(style('.expectation-band--mid')).toEqual({ background: 'rgba(255, 255, 255, 0.015)' });
    expect(style('.expectation-band--bottom')).toEqual({ background: 'transparent' });
  });

  it('não mantém os fundos antigos nem cores próprias nas camadas', () => {
    const bands = rules.filter((r) => /expectation-(tank|band|bands)/.test(r.selector));
    expect(bands.map((r) => r.selector).sort()).toEqual([
      '.expectation-band--bottom', '.expectation-band--mid', '.expectation-band--top',
    ]);
    for (const r of bands) {
      for (const old of ['#1b6e44', '#155936', '#9f2630', '#7f1d24', '#f4f6f8', '#1e222d']) {
        expect(r.body.toLowerCase()).not.toContain(old);
      }
    }
  });

  it('usa a coluna lateral e a tipografia do Reservatório', () => {
    expect(style('.reservoir-side')).toMatchObject({
      display: 'flex',
      'flex-direction': 'column',
      'align-items': 'center',
      'justify-content': 'center',
      background: 'rgba(8,14,30,.22)',
      'border-right': '1px solid rgba(170,210,255,.10)',
    });
    expect(style('.accumulation-reservoir-side')).toEqual({ width: '84px', gap: '1px' });
    expect(style('.accumulation-reservoir-name')).toEqual({
      'font-weight': '700', 'font-size': '13px', color: '#e6edf7', 'text-shadow': '0 0 6px rgba(0, 0, 0, 0.6)',
    });
    expect(style('.accumulation-reservoir-short')).toEqual({ 'font-size': '11px', color: '#a9bddb' });
    expect(style('.reservoir-count')).toEqual({ 'font-size': '11px', color: '#c9d6ea', 'font-variant-numeric': 'tabular-nums' });
  });

  it('nenhuma regra exclusiva da Expectativa sobrescreve o visual herdado', () => {
    for (const selector of [
      '.expectation-tank', '.expectation-bands', '.expectation-band', '.expectation-side',
      '.expectation-name', '.expectation-short', '.expectation-count', '.expectation-bubbles',
    ]) {
      const name = selector.slice(1);
      const pattern = new RegExp('\\.' + name + '(?![\\w-])');
      const extra = rules.filter((r) => pattern.test(r.selector) &&
        !/^\.expectation-band--(top|mid|bottom)$/.test(r.selector));
      expect(extra, selector).toEqual([]);
    }
    const overrides = rules.filter((r) =>
      /#(expectation-reservoir-tank|expectation-reservoir-body)|#expectation-reservoir-tank/.test(r.selector));
    expect(overrides.map((r) => r.selector)).toEqual(['#expectation-reservoir-body']);
  });
});

describe('spec 0114: círculos e animações', () => {
  it('usa verde sólido em Acima e vermelho sólido em Abaixo, com a paleta do Reservatório', () => {
    const base = style('.expectation-dot-inner');
    expect(base).toMatchObject({
      width: '100%',
      height: '100%',
      'box-sizing': 'border-box',
      'border-radius': '50%',
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      'font-weight': '600',
      'letter-spacing': '0.01em',
      color: '#ffffff',
      'text-shadow': '0 1px 2px rgba(0, 0, 0, 0.75)',
      background: '#15803d',
      border: '2px solid #4ade80',
      'box-shadow': '0 1px 3px rgba(0, 0, 0, 0.45)',
    });
    expect(style('.expectation-dot--bottom .expectation-dot-inner')).toEqual({
      background: '#dc2626',
      border: '2px solid #f87171',
      'box-shadow': '0 1px 3px rgba(0, 0, 0, 0.45)',
      color: '#ffffff',
    });
    expect(style('.reservoir-bubble--up').background).toBe(base.background);
    expect(style('.reservoir-bubble--down').background).toBe('#dc2626');
    expect(style('.expectation-dot-inner span')).toEqual({ 'white-space': 'nowrap' });
  });

  it('usa bolhas neutras translúcidas no Meio', () => {
    expect(style('.expectation-dot--mid .expectation-dot-inner')).toEqual({
      background: neutral,
      border: '1.5px solid',
      'border-color': 'var(--expectation-zone-border, rgba(170, 210, 255, 0.75))',
      'box-shadow': 'inset -3px -4px 8px rgba(0,10,40,.45), inset 2px 2px 4px rgba(255,255,255,.22), 0 2px 6px rgba(0,0,0,.35)',
      color: '#ffffff',
    });
    expect(style('.reservoir-bubble').background).toBe(neutral);
  });

  it('calcula a borda pela zona atual e só a escreve quando ela muda', () => {
    const h = harness();
    h.render([row('SOL', 4)]);
    const inner = h.dot('SOL')!.children[0];
    expect(inner.properties).toEqual({ '--expectation-zone-border': 'rgba(120, 160, 0, 0.75)' });
    h.render([row('SOL', 4)]);
    expect(inner.writes).toHaveLength(1);
    h.render([row('SOL', 5)]);
    expect(inner.properties['--expectation-zone-border']).toBe('rgba(60, 160, 60, 0.75)');
    expect(inner.writes).toHaveLength(2);
    h.render([row('SOL', 2, [2, 3, 7])]);
    expect(h.dot('SOL')!.children[0]).toBe(inner);
    expect(inner.properties['--expectation-zone-border']).toBe('rgba(200, 80, 0, 0.75)');
    expect(inner.writes).toHaveLength(3);
  });

  it('não flutua, desliza em 900 ms e respeita o movimento reduzido', () => {
    expect(style('.expectation-dot')).toEqual({
      position: 'absolute',
      left: '0',
      top: '0',
      'border-radius': '50%',
      'pointer-events': 'auto',
      transition: 'transform 900ms cubic-bezier(0.22, 1, 0.36, 1)',
    });
    expect(style('.expectation-dot-inner').animation).toBe('none');
    expect(style('.expectation-dot-inner').transition).toBe('background 400ms ease, border-color 400ms ease');
    expect(style('.reservoir-bubbles')).toMatchObject({ position: 'absolute', inset: '0', 'pointer-events': 'none', 'z-index': '2' });

    for (const r of rules.filter((x) => x.selector.includes('expectation'))) {
      const d = declarations(r.body);
      if (d.animation !== undefined) expect(d.animation, r.selector).toBe('none');
    }
    expect(rules.filter((r) => r.selector.includes('expectation-dot') && r.selector.includes(':hover'))).toEqual([]);
    expect(css).not.toContain('expectation-float');
    expect(renderer).not.toContain('expectationFloatTiming');
    expect('expectationFloatTiming' in expectation).toBe(false);
    expect(functionBody('renderExpectationReservoir')).not.toMatch(/float|reservoir-appear|reservoir-bubble/);

    const start = css.indexOf('@media (prefers-reduced-motion: reduce)', css.indexOf(divergenceSelector));
    expect(start).toBeGreaterThan(css.indexOf(divergenceSelector));
    const reduced = css.slice(start, css.indexOf('\n}', start));
    expect(reduced).toContain('.expectation-dot { transition: none; }');
    expect(reduced).toContain('.expectation-dot-inner { animation: none; transition: none; }');
  });
});

describe('spec 0114: regras preservadas', () => {
  it('classifica pelo par vizinho e deixa de fora as criptos sem par exato', () => {
    const h = harness();
    const rows = [
      row('SOL', 7), row('ADA', 4), row('BTC', 5), row('ETH', 2),
      row('XRP', 7, [3, 4, 5]), row('LINK', 2, [1, 4, 7]),
    ];
    h.render(rows);
    expect(h.layer().children.map((d) => d.dataset.symbol).sort()).toEqual(['ADAUSDT', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
    expect(h.dot('SOL')!.className).toBe('expectation-dot expectation-dot--top');
    expect(h.dot('ADA')!.className).toBe('expectation-dot expectation-dot--mid');
    expect(h.dot('BTC')!.className).toBe('expectation-dot expectation-dot--mid');
    expect(h.dot('ETH')!.className).toBe('expectation-dot expectation-dot--bottom');
    expect(h.labels().map((l) => l[2])).toEqual(['1', '2', '1']);
    expect(h.dot('SOL')!.title).toBe('SOLUSDT · Zona Z7 · Acima do par Z4–Z5');
  });

  it('reutiliza o elemento ao mudar de camada, atualiza contadores e remove criptos', () => {
    const h = harness();
    h.render([row('SOL', 7), row('ADA', 4), row('ETH', 2)]);
    const sol = h.dot('SOL')!;
    const inner = sol.children[0];
    const eth = h.dot('ETH')!;
    const y = sol.style.transform;

    h.render([row('SOL', 2), row('ADA', 4), row('ETH', 2, [1, 4, 7])]);
    expect(h.dot('SOL')).toBe(sol);
    expect(h.dot('SOL')!.children[0]).toBe(inner);
    expect(sol.className).toBe('expectation-dot expectation-dot--bottom');
    expect(sol.style.transform).not.toBe(y);
    expect(h.dot('ETH')).toBeUndefined();
    expect(eth.removed).toBe(true);
    expect(h.labels().map((l) => l[2])).toEqual(['0', '1', '1']);

    h.render([row('SOL', 8, [3, 4, 5]), row('ADA', 6)]);
    expect(h.dot('SOL')).toBeUndefined();
    expect(h.labels().map((l) => l[2])).toEqual(['1', '0', '0']);
  });

  it('mantém a divergência cinza por cima da cor da camada e restaura a cor normal', () => {
    const h = harness();
    const top = row('SOL', 7, [4, 5, 8], [1, 2]);
    const bottom = row('ETH', 2, [4, 5, 1], [7, 8]);
    const mid = row('ADA', 4, [4, 5, 8], [1, 2]);
    h.render([top, bottom, mid]);
    const sol = h.dot('SOL')!;
    const eth = h.dot('ETH')!;
    expect(sol.className).toBe('expectation-dot expectation-dot--top expectation-dot--divergence');
    expect(eth.className).toBe('expectation-dot expectation-dot--bottom expectation-dot--divergence');
    expect(h.dot('ADA')!.className).toBe('expectation-dot expectation-dot--mid');
    expect(sol.title).toBe('SOLUSDT · Zona Z7 · Acima do par Z4–Z5 · Divergência: zonas menos ativas abaixo do par mais ativo');
    expect(eth.title).toBe('ETHUSDT · Zona Z2 · Abaixo do par Z4–Z5 · Divergência: zonas menos ativas acima do par mais ativo');
    expect(h.dot('ADA')!.title).toBe('ADAUSDT · Zona Z4 · Dentro do par Z4–Z5');

    expect(style(divergenceSelector)).toEqual({ background: '#d1d5db', color: '#111827', 'text-shadow': 'none' });
    const at = rules.findIndex((r) => r.selector === divergenceSelector);
    const colors = rules
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.selector.includes('expectation-dot') && r.selector !== divergenceSelector);
    for (const { r, i } of colors) {
      const d = declarations(r.body);
      if (d.background !== undefined || d.color !== undefined) expect(i, r.selector).toBeLessThan(at);
      for (const key of ['background', 'background-color', 'color']) {
        expect(d[key] ?? '', r.selector).not.toContain('!important');
      }
    }

    h.render([{ ...top, leastActiveZones: [3, 6] }, { ...bottom, leastActiveZones: [3, 6] }, mid]);
    expect(h.dot('SOL')).toBe(sol);
    expect(h.dot('ETH')).toBe(eth);
    expect(sol.className).toBe('expectation-dot expectation-dot--top');
    expect(eth.className).toBe('expectation-dot expectation-dot--bottom');
    expect(sol.title).toBe('SOLUSDT · Zona Z7 · Acima do par Z4–Z5');
    expect(eth.title).toBe('ETHUSDT · Zona Z2 · Abaixo do par Z4–Z5');
  });

  it('mantém o modal, o ícone de ziguezague azul e as 5 camadas da Acumulação em 3 Zonas mais Ativas', () => {
    const start = html.indexOf('id="expectation-reservoir-backdrop"');
    const modal = html.slice(start, html.indexOf('id="expectation-reservoir-body"'));
    expect(modal).toContain('class="reservoir-backdrop"');
    expect(modal).toContain('id="expectation-reservoir-modal" class="reservoir-modal"');
    expect(modal).toContain('class="reservoir-head"');
    expect(modal).toContain('id="expectation-reservoir-close" class="reservoir-close"');
    expect(renderer).toContain('expectationIcon.innerHTML = EXPECTATION_RESERVOIR_ICON;');
    expect(EXPECTATION_RESERVOIR_ICON).toContain('expectation-band-0126');
    expect(EXPECTATION_RESERVOIR_ICON).toContain('stroke="#4dabff"');

    const h = harness();
    h.context.buildAccumulation();
    const tank = h.accBody.children[0];
    expect(tank.id).toBe('accumulation-reservoir-tank');
    expect(tank.className).toBe('reservoir-tank');
    expect(tank.children.map((c) => c.className)).toEqual(['reservoir-zones', 'reservoir-bubbles']);
    const levels = tank.children[0].children;
    expect(levels.map((l) => l.className)).toEqual(Array(5).fill('reservoir-zone'));
    expect(levels.map((l) => l.dataset.level)).toEqual(['5', '4', '3', '2', '1']);
    for (const l of levels) {
      expect(l.children[0].className).toBe('reservoir-side accumulation-reservoir-side');
      expect(l.children[0].children.map((c) => c.className)).toEqual([
        'accumulation-reservoir-name', 'accumulation-reservoir-short', 'reservoir-count',
      ]);
    }
  });
});
