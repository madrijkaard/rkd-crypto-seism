
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import { BTC_PANORAMA_COLUMNS, type BtcPanoramaColumn, type BtcPanoramaSnapshot } from '../app/shared/btc-panorama';
import {
  btcPanoramaColumnProbability,
  btcPanoramaProbability,
  btcPanoramaProbabilityTooltip,
  formatBtcPanoramaPct,
} from '../app/shared/btc-panorama-probability';

// Spec 0146: percentual de indecisão entre alta e baixa.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');

type Layout = [number, number[], number[]];
const up10: Layout = [3, [5, 3, 2], [8, 1]];
const up15: Layout = [4, [4, 3, 1], [8, 7]];
const up20: Layout = [5, [3, 4, 5], [8, 1]];
const down15: Layout = [5, [5, 6, 8], [1, 2]];
const down20: Layout = [3, [3, 4, 5], [8, 1]];
const zero: Layout = [2, [1, 4, 7], [3, 8]];

function col([zone, most, least]: Layout, index: number): BtcPanoramaColumn {
  return {
    ...BTC_PANORAMA_COLUMNS[index],
    status: 'ok',
    data: {
      price: 100, zone, limits: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      zoneActivity: [0, 0, 0, 0, 0, 0, 0, 0],
      mostActiveZones: most, leastActiveZones: least,
    },
  };
}
const snap = (ls: Layout[]): BtcPanoramaSnapshot => ({ columns: ls.map((l, i) => col(l, i)) });
const shown = (s: BtcPanoramaSnapshot | undefined) => {
  const p = btcPanoramaProbability(s);
  return [p.upPct, p.indecisionPct, p.downPct].map(formatBtcPanoramaPct).join(' / ');
};

const examples: [Layout[], string][] = [
  [[up10, down20, zero, zero], '10% / 70% / 20%'],
  [[zero, zero, zero, zero], '0% / 100% / 0%'],
  [[up20, up20, up20, up20], '80% / 20% / 0%'],
  [[up15, down15, down15, zero], '15% / 55% / 30%'],
];

function fn(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  return renderer.slice(start, end + 3);
}

class El {
  className = '';
  id = '';
  title = '';
  type = '';
  value = '';
  children: El[] = [];
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  append(...els: El[]) { this.children.push(...els); }
  replaceChildren(...els: El[]) { this.children = [...els]; this.value = ''; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  get textContent(): string {
    return this.children.length ? this.children.map((c) => c.textContent).join('') : this.value;
  }
  set textContent(v: string) { this.children = []; this.value = v; }
  querySelector(selector: string): El | null {
    const cls = selector.slice(selector.indexOf('.') + 1);
    for (const child of this.children) {
      if (child.className.split(' ').includes(cls)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
}

function element(className = '', text = ''): El {
  const e = new El();
  e.className = className;
  e.value = text;
  return e;
}

function statusInner(): string {
  const start = html.indexOf('<span id="market-panorama-pct"');
  expect(start).toBeGreaterThan(-1);
  const innerStart = html.indexOf('>', start) + 1;
  return html.slice(innerStart, html.indexOf('</button>', innerStart));
}

function setup() {
  const status = element('signal-share-pct panorama-share');
  for (const m of statusInner().matchAll(/<span class="([^"]+)">([^<]*)<\/span>/g)) {
    status.append(element(m[1], m[2]));
  }
  const panoramaBtn = element();
  const start = renderer.indexOf('const panoramaPctEl =');
  const end = renderer.indexOf('function buildBtcPanorama(');
  const code = [
    fn('updateProbabilityCell'), fn('setShareText'), fn('setTip'),
    renderer.slice(start, end),
    'globalThis.api = { updateProbabilityCell, renderBtcPanoramaProbability };',
  ].join('\n');
  const context: any = {
    document: {
      createElement: () => new El(),
      createTextNode: (text: string) => element('', text),
    },
    $: () => status,
    panoramaBtn,
    btcPanoramaProbability,
    btcPanoramaProbabilityTooltip,
    formatBtcPanoramaPct,
  };
  context.globalThis = context;
  vm.runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, context);
  const api = context.api as {
    updateProbabilityCell: (v: { probability: El }, row: { symbol: string; status: string }, s: unknown) => void;
    renderBtcPanoramaProbability: (s: unknown) => void;
  };
  return { status, panoramaBtn, api };
}

describe('spec 0146: cálculo da indecisão', () => {
  it('usa colunas válidas nos exemplos', () => {
    const score = (l: Layout) => {
      const p = btcPanoramaColumnProbability(col(l, 0));
      return [p.up, p.down];
    };
    expect([up10, up15, up20, down15, down20, zero].map(score)).toEqual([
      [10, 0], [15, 0], [20, 0], [0, 15], [0, 20], [0, 0],
    ]);
  });

  it.each(examples)('calcula o que falta para 100%%: %#', (ls, expected) => {
    expect(shown(snap(ls))).toBe(expected);
  });

  it('mantém a soma em 100% e a indecisão entre 20% e 100% em todas as combinações', () => {
    const options = [zero, up10, up15, up20, down15, down20];
    for (const a of options) for (const b of options) for (const c of options) for (const d of options) {
      const p = btcPanoramaProbability(snap([a, b, c, d]));
      expect(p.upPct! + p.indecisionPct! + p.downPct!).toBe(100);
      expect(p.indecisionPct).toBe(100 - p.upPct! - p.downPct!);
      expect(p.indecisionPct!).toBeGreaterThanOrEqual(20);
      expect(p.indecisionPct!).toBeLessThanOrEqual(100);
      expect(p.indecisionPct! % 5).toBe(0);
    }
  });

  it('não calcula indecisão quando faltam dados', () => {
    expect(btcPanoramaProbability(undefined).indecisionPct).toBeUndefined();
    const s = snap(examples[0][0]);
    s.columns[2] = { ...BTC_PANORAMA_COLUMNS[2], status: 'loading' };
    const p = btcPanoramaProbability(s);
    expect(p.indecisionPct).toBeUndefined();
    expect(shown(s)).toBe('— / — / —');
    const tip = btcPanoramaProbabilityTooltip(p);
    expect(tip.split('\n')[1]).toBe('Calculando…');
    expect(tip).not.toContain('Indecisão: ');

    s.columns[2] = { ...BTC_PANORAMA_COLUMNS[2], status: 'error', message: 'falha' };
    const error = btcPanoramaProbabilityTooltip(btcPanoramaProbability(s));
    expect(error.split('\n')[1]).toBe('Percentuais indisponíveis: faltam dados de alguns tempos gráficos');
    expect(error).not.toContain('Indecisão: ');
  });

  it('informa a indecisão na dica', () => {
    const tip = btcPanoramaProbabilityTooltip(btcPanoramaProbability(snap(examples[0][0])));
    const lines = tip.split('\n');
    expect(lines[1]).toBe('Probabilidade de alta: 10% · Indecisão: 70% · Probabilidade de baixa: 20%');
    expect(lines[lines.length - 2]).toContain('Máximo: 80%. Indecisão é o que falta para 100%: 100% − alta − baixa.');
    expect(tip).not.toContain('não precisam totalizar 100%');
  });
});

describe('spec 0146: exibição na barra de status e na tabela', () => {
  it('começa com três traços na barra de status, com a indecisão no meio', () => {
    expect(statusInner()).toBe(
      '<span class="panorama-share-up">—</span>' +
      '<span class="panorama-share-separator"> / </span>' +
      '<span class="panorama-share-indecision">—</span>' +
      '<span class="panorama-share-separator"> / </span>' +
      '<span class="panorama-share-down">—</span></span>',
    );
  });

  it('usa cinza claro para a indecisão e mantém as cores de alta, baixa e separadores', () => {
    expect(css).toContain('.panorama-share-up { color: #4dabff; }');
    expect(css).toContain('.panorama-share-indecision { color: #c4c7cf; font-variant-numeric: tabular-nums; }');
    expect(css).toContain('.panorama-share-down { color: #ff9f1c; }');
    expect(css).toContain('.panorama-share-separator { color: #ffffff; }');
    expect(css.match(/\.panorama-share-indecision\s*\{/g)).toHaveLength(1);
    expect(html).toContain('<th class="center" title="Probabilidade de alta (azul), indecisão (cinza) e probabilidade de baixa (laranja) da cripto nos tempos gráficos 15min, 30min, 1h e 4h">Probabilidade</th>');
  });

  it('atualiza a barra de status, a dica e o rótulo acessível', () => {
    const { status, panoramaBtn, api } = setup();
    expect(status.textContent).toBe('— / — / —');
    for (const [ls, expected] of examples) {
      api.renderBtcPanoramaProbability({ btcPanorama: snap(ls) });
      expect(status.textContent).toBe(expected);
      expect(status.children.map((c) => c.className)).toEqual([
        'panorama-share-up', 'panorama-share-separator', 'panorama-share-indecision',
        'panorama-share-separator', 'panorama-share-down',
      ]);
    }
    api.renderBtcPanoramaProbability({ btcPanorama: snap(examples[0][0]) });
    expect(panoramaBtn.title).toContain('Indecisão: 70%');
    expect(panoramaBtn.getAttribute('aria-label')).toContain('Indecisão: 70%');
    api.renderBtcPanoramaProbability({});
    expect(status.textContent).toBe('— / — / —');
  });

  it('cria e atualiza os três percentuais nos botões da tabela', () => {
    const { api } = setup();
    const td = element();
    const v = { probability: td };
    const row = { symbol: 'ETHUSDT', status: 'ok' };
    api.updateProbabilityCell(v, row, {});
    const button = td.children[0];
    expect(button.className).toBe('row-probability');
    expect(button.textContent).toBe('— / — / —');
    expect(button.children[0].children.map((c) => c.className)).toEqual([
      'panorama-share-up', 'panorama-share-separator', 'panorama-share-indecision',
      'panorama-share-separator', 'panorama-share-down',
    ]);
    for (const [ls, expected] of examples) {
      api.updateProbabilityCell(v, row, { cryptoPanoramas: { ETHUSDT: snap(ls) } });
      expect(td.children[0]).toBe(button);
      expect(button.textContent).toBe(expected);
    }
    api.updateProbabilityCell(v, row, { cryptoPanoramas: { ETHUSDT: snap(examples[0][0]) } });
    expect(button.title).toContain('ETHUSDT\nProbabilidade de Alta ou Baixa\nProbabilidade de alta: 10% · Indecisão: 70% · Probabilidade de baixa: 20%');
    expect(button.getAttribute('aria-label')).toContain('Indecisão: 70%');
    api.updateProbabilityCell(v, { symbol: 'ETHUSDT', status: 'error' }, { cryptoPanoramas: { ETHUSDT: snap(examples[0][0]) } });
    expect(button.textContent).toBe('— / — / —');
  });

  it('mantém somente — na linha do BTCUSDT', () => {
    const { api } = setup();
    const td = element();
    api.updateProbabilityCell({ probability: td }, { symbol: 'BTCUSDT', status: 'ok' }, { btcPanorama: snap(examples[0][0]) });
    expect(td.textContent).toBe('—');
    expect(td.querySelector('.row-probability')).toBeNull();
    expect(td.title).toBe('A probabilidade do BTCUSDT é mostrada no botão da barra de status');
  });

  it('documenta a indecisão no README', () => {
    const line = read('README.md').split('\n').find((l) => l.startsWith('| BTCUSDT multi-timeframe panorama modal |')) ?? '';
    expect(line).toContain('Since spec 0146');
    expect(line).toContain('#c4c7cf');
    expect(line).toContain('100 − rise − fall');
    expect(line).toContain('— / — / —');
  });
});
