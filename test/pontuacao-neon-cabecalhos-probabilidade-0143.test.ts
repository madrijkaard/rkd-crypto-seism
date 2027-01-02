import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import * as panorama from '../app/shared/btc-panorama';
import type { BtcPanoramaColumn, BtcPanoramaSnapshot } from '../app/shared/btc-panorama';
import {
  btcPanoramaColumnProbability,
  btcPanoramaColumnScore,
  btcPanoramaProbability,
  btcPanoramaProbabilityTooltip,
} from '../app/shared/btc-panorama-probability';

// Spec 0143: pontuação neon nos cabeçalhos e camada cinza nas colunas com dados que não pontuam.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const css = read('static', 'styles.css');
const readme = read('README.md');

type Layout = [number, number[], number[]];
function col([zone, most, least]: Layout, index = 0, extra: Partial<BtcPanoramaColumn> = {}): BtcPanoramaColumn {
  return {
    ...panorama.BTC_PANORAMA_COLUMNS[index],
    status: 'ok',
    data: {
      price: 100,
      zone,
      limits: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      zoneActivity: [0, 0, 0, 0, 0, 0, 0, 0],
      mostActiveZones: most,
      leastActiveZones: least,
    },
    ...extra,
  };
}
const mirror = ([w, blue, orange]: Layout): Layout => [9 - w, blue.map((z) => 9 - z), orange.map((z) => 9 - z)];
const snap = (columns: BtcPanoramaColumn[]): BtcPanoramaSnapshot => ({ columns });

const up15: Layout = [4, [4, 3, 1], [6, 8]];
const up20: Layout = [6, [5, 4, 3], [6, 1]];
const down15 = mirror(up15);
const down20: Layout = [2, [5, 4, 3], [6, 1]];
const image: Layout[] = [
  [2, [6, 5, 2], [7, 4]],
  [2, [5, 4, 3], [6, 1]],
  [2, [6, 5, 4], [2, 1]],
  [3, [4, 3, 2], [7, 1]],
];
const imageSnap = () => snap(image.map((l, i) => col(l, i)));
const noScores: [string, Layout][] = [
  ['inconclusive', [2, [1, 4, 7], [3, 8]]],
  ['divergence', [5, [4, 5, 1], [2, 3]]],
  ['distant', image[0]],
  ['conflict', image[3]],
  ['outside', [-1, [4, 5, 3], [6, 1]]],
];
const missing: (BtcPanoramaColumn | undefined)[] = [
  undefined,
  { ...panorama.BTC_PANORAMA_COLUMNS[0], status: 'loading' },
  { ...panorama.BTC_PANORAMA_COLUMNS[0], status: 'error', message: 'falha' },
  { ...panorama.BTC_PANORAMA_COLUMNS[0], status: 'unavailable' },
];

function fn(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  return renderer.slice(start, end + 3);
}
function rule(selector: string): string {
  const start = css.indexOf(selector + ' {');
  expect(start, selector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('}', start) + 1);
}

class El {
  className = '';
  id = '';
  textContent = '';
  title = '';
  hidden = false;
  children: El[] = [];
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  props = new Map<string, string>();
  style = {
    color: '',
    getPropertyValue: (k: string) => this.props.get(k) ?? '',
    setProperty: (k: string, v: string) => { this.props.set(k, v); },
  };
  classList = {
    contains: (c: string) => this.className.split(' ').includes(c),
    toggle: (c: string, on: boolean) => {
      const set = new Set(this.className.split(' ').filter(Boolean));
      if (on) set.add(c); else set.delete(c);
      this.className = [...set].join(' ');
    },
  };
  get firstElementChild() { return this.children[0]; }
  append(...els: El[]) { this.children.push(...els); }
  replaceChildren(...els: El[]) { this.children = [...els]; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) {
    if (k === 'title' && this.title) return this.title;
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string) { return this.attrs.has(k); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  querySelector(selector: string): El | null {
    const c = selector.slice(1);
    for (const child of this.children) {
      if (child.classList.contains(c)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  getBoundingClientRect() {
    return this.classList.contains('btc-panorama-grid')
      ? { top: 100, bottom: 600, height: 500 }
      : { top: 50, bottom: 92, height: 42 };
  }
}

function modal() {
  const body = new El();
  const ctx: any = {
    ...panorama,
    btcPanoramaColumnScore,
    document: { createElement: () => new El() },
    panoramaBuilt: false,
    panoramaErrorEl: undefined,
    panoramaBody: body,
    panoramaMetaEl: new El(),
    panoramaStatusEls: new Map(),
    panoramaHeadEls: new Map(),
    panoramaCellEls: new Map(),
    panoramaSymbol: 'BTCUSDT',
    btcPanoramaOpen: true,
    panoramaIpcError: false,
    zoneColor: () => '#fff',
    snapshot: {},
  };
  const code = ['buildBtcPanorama', 'updatePanoramaOverlays', 'setPanoramaCircle', 'renderBtcPanoramaColumn', 'renderBtcPanorama']
    .map(fn).join('\n');
  vm.createContext(ctx);
  vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx);
  return {
    ctx,
    render(symbol: string, snapshot: unknown) {
      ctx.panoramaSymbol = symbol;
      ctx.snapshot = snapshot;
      ctx.renderBtcPanorama();
      const heads = body.querySelector('.btc-panorama-columns')!.children.slice(1);
      return heads.map((head) => {
        const heading = head.children[0];
        const score = heading.children[1];
        return {
          label: heading.children[0].textContent,
          text: score.textContent,
          hidden: score.hidden,
          cls: score.className,
          title: score.getAttribute('title'),
          aria: score.getAttribute('aria-label'),
          gray: head.classList.contains('btc-panorama-column--no-score'),
          description: head.querySelector('.btc-panorama-score-description')!.textContent,
          extension: head.style.getPropertyValue('--btc-panorama-overlay-extension'),
          order: head.children.map((c) => c.className),
          heading: heading.children.map((c) => c.className.split(' ')[0]),
        };
      });
    },
  };
}

describe('spec 0143: pontuação neon nos cabeçalhos da probabilidade', () => {
  it('mostra +15% e +20% de alta e de baixa', () => {
    expect(btcPanoramaColumnScore(col(up15))).toEqual({
      text: '+15%', direction: 'up', noScore: false, description: '15min: probabilidade de alta +15%',
    });
    expect(btcPanoramaColumnScore(col(up20))).toEqual({
      text: '+20%', direction: 'up', noScore: false, description: '15min: probabilidade de alta +20%',
    });
    expect(btcPanoramaColumnScore(col(down15))).toEqual({
      text: '+15%', direction: 'down', noScore: false, description: '15min: probabilidade de baixa +15%',
    });
    expect(btcPanoramaColumnScore(col(down20, 1))).toEqual({
      text: '+20%', direction: 'down', noScore: false, description: '30min: probabilidade de baixa +20%',
    });
  });

  it('reproduz o exemplo do BTCUSDT de 10:34:21', () => {
    const s = imageSnap();
    const p = btcPanoramaProbability(s);
    expect(p.columns.map((c) => c.reason)).toEqual(['distant', 'down', 'distant', 'conflict']);
    expect([p.upPct, p.downPct]).toEqual([0, 20]);
    expect(s.columns.map((c) => {
      const v = btcPanoramaColumnScore(c);
      return [v.text, v.direction, v.noScore];
    })).toEqual([
      ['', undefined, true],
      ['+20%', 'down', false],
      ['', undefined, true],
      ['', undefined, true],
    ]);
  });

  it('não mostra pontuação e marca a camada nos cinco motivos com dados', () => {
    for (const [reason, layout] of noScores) {
      const c = col(layout);
      expect(btcPanoramaColumnProbability(c).reason).toBe(reason);
      expect(btcPanoramaColumnScore(c)).toEqual({
        text: '', direction: undefined, noScore: true, description: '15min: não pontuou',
      });
    }
  });

  it('não mostra pontuação nem camada nas colunas sem dados', () => {
    for (const c of missing) {
      expect(btcPanoramaColumnScore(c)).toEqual({ text: '', direction: undefined, noScore: false, description: '' });
    }
    expect(btcPanoramaColumnScore(col(up20, 0, { status: 'unavailable' })).noScore).toBe(false);
    expect(btcPanoramaColumnScore(col(up20, 0, { status: 'unavailable' })).text).toBe('');
  });

  it('mantém o resultado dos dados desatualizados e informa na dica', () => {
    expect(btcPanoramaColumnScore(col(up20, 0, { stale: true })).description)
      .toBe('15min: probabilidade de alta +20% · desatualizado');
    expect(btcPanoramaColumnScore(col(image[0], 0, { stale: true })).noScore).toBe(true);
  });

  it('coincide com a dica existente', () => {
    const layouts: Layout[] = [up15, up20, down15, down20, ...image, ...noScores.map(([, l]) => l)];
    for (const layout of layouts) {
      const c = col(layout);
      const v = btcPanoramaColumnScore(c);
      const line = btcPanoramaProbabilityTooltip(btcPanoramaProbability(snap([c]))).split('\n')
        .find((l) => l.startsWith('15min:'))!;
      if (v.direction) expect(line).toBe('15min: ' + (v.direction === 'up' ? 'alta ' : 'baixa ') + v.text);
      else {
        expect(v.text).toBe('');
        expect(line).toContain('sem pontuação');
      }
    }
  });

  it('mostra a pontuação de uma coluna disponível quando outra está sem dados', () => {
    const s = snap([col(up15, 0), missing[1] ? { ...missing[1], ...panorama.BTC_PANORAMA_COLUMNS[1] } : col(up15)]);
    const p = btcPanoramaProbability(s);
    expect(p.complete).toBe(false);
    expect(p.upPct).toBeUndefined();
    const m = modal();
    const r = m.render('BTCUSDT', { btcPanorama: s });
    expect(r.map((c) => [c.text, c.gray])).toEqual([
      ['+15%', false], ['', false], ['', false], ['', false],
    ]);
  });

  it('define as cores neon e seus brilhos nos três temas', () => {
    const base = rule('.btc-panorama-column-score');
    expect(base).toContain('font-size: 14px');
    expect(base).toContain('font-weight: 700');
    expect(base).toContain('font-variant-numeric: tabular-nums');
    expect(base).toContain('white-space: nowrap');
    expect(rule('.btc-panorama-column-score--up')).toContain(
      'color: #4dabff; text-shadow: 0 0 4px rgba(77, 171, 255, .85), 0 0 10px rgba(77, 171, 255, .55);',
    );
    expect(rule('.btc-panorama-column-score--down')).toContain(
      'color: #ff9f1c; text-shadow: 0 0 4px rgba(255, 159, 28, .85), 0 0 10px rgba(255, 159, 28, .55);',
    );
    const themed = css.split('\n').filter((l) => l.includes('data-theme') && l.includes('btc-panorama'));
    expect(themed).toEqual([]);
    expect(rule('.btc-panorama-column-heading')).toContain('grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr)');
    expect(css).toContain('.btc-panorama-column { position: relative; container-type: inline-size;');
    expect(css).toContain('@container (max-width: 159.99px)');
  });

  it('define a camada cinza translúcida sem bloquear as dicas', () => {
    const overlay = rule('.btc-panorama-column--no-score::after');
    expect(overlay).toContain('position: absolute');
    expect(overlay).toContain('inset: 0');
    expect(overlay).toContain('background: rgba(40, 43, 50, .55)');
    expect(overlay).toContain('pointer-events: none');
    expect(overlay).toContain('border-radius: inherit');
    expect(overlay).toContain('z-index: 3');
    expect(overlay).toContain('--btc-panorama-overlay-extension');
    expect(overlay).not.toMatch(/filter|animation|border:/);
  });

  it('cria as pontuações à direita dos nomes e atualiza o BTCUSDT e as demais criptos', () => {
    const m = modal();
    const btc = m.render('BTCUSDT', { btcPanorama: imageSnap() });
    expect(btc.map((c) => c.label)).toEqual(['15min', '30min', '1h', '4h']);
    for (const c of btc) {
      expect(c.heading).toEqual(['btc-panorama-column-label', 'btc-panorama-column-score']);
      expect(c.order.at(-1)).toBe('btc-panorama-column-status');
      expect(c.order[0]).toBe('btc-panorama-column-heading');
      expect(c.extension).toBe('508px');
    }
    expect(btc.map((c) => [c.text, c.gray])).toEqual([['', true], ['+20%', false], ['', true], ['', true]]);
    expect(btc[0].description).toBe('15min: não pontuou');
    expect(btc[1].cls).toContain('btc-panorama-column-score--down');
    expect(btc[1].title).toBe('30min: probabilidade de baixa +20%');
    expect(btc[1].aria).toBe(btc[1].title);

    const eth = snap([col(up15, 0), col(up20, 1), col(down15, 2), { ...panorama.BTC_PANORAMA_COLUMNS[3], status: 'loading' }]);
    const other = m.render('ETHUSDT', { btcPanorama: imageSnap(), cryptoPanoramas: { ETHUSDT: eth } });
    expect(other.map((c) => [c.text, c.gray])).toEqual([['+15%', false], ['+20%', false], ['+15%', false], ['', false]]);
    expect(other[0].cls).toContain('btc-panorama-column-score--up');
    expect(other[0].description).toBe('15min: probabilidade de alta +15%');

    const updated = m.render('ETHUSDT', {
      cryptoPanoramas: { ETHUSDT: snap([col(down15, 0), col(image[0], 1), { ...panorama.BTC_PANORAMA_COLUMNS[2], status: 'error' }]) },
    });
    expect(updated.map((c) => [c.text, c.gray])).toEqual([['+15%', false], ['', true], ['', false], ['', false]]);
    expect(updated[0].cls).toContain('btc-panorama-column-score--down');
    expect(updated[0].cls).not.toContain('btc-panorama-column-score--up');
    for (const c of updated.slice(1)) {
      expect(c.hidden).toBe(true);
      expect(c.title).toBeNull();
      expect(c.aria).toBeNull();
    }

    const loading = m.render('SOLUSDT', { btcPanorama: imageSnap() });
    expect(loading.map((c) => [c.text, c.gray, c.description])).toEqual([
      ['', false, ''], ['', false, ''], ['', false, ''], ['', false, ''],
    ]);
    const back = m.render('BTCUSDT', { btcPanorama: imageSnap() });
    expect(back.map((c) => c.gray)).toEqual([true, false, true, true]);

    const open = fn('openBtcPanorama');
    expect(open).toContain('renderBtcPanorama()');
    expect(renderer).toContain('if (btcPanoramaOpen) renderBtcPanorama();');
    expect(fn('renderBtcPanoramaColumn')).toContain('btcPanoramaColumnScore(');
  });

  it('atualiza o README', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| BTCUSDT multi-timeframe panorama modal |')) ?? '';
    expect(line).toContain('Since spec 0143');
    expect(line).toContain('neon blue');
    expect(line).toContain('neon orange');
    expect(line).toContain('translucent gray overlay');
  });
});
