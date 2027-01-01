import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import { zoneChartCountTexts, zoneChartShare, zoneChartShareTooltip } from '../app/shared/zone-chart-share';
import type { MonitorRow, MonitorSnapshot } from '../app/shared/monitor-types';

import { zoneChartPoints, zoneChartRegion } from '../app/shared/zone-chart';

// Spec 0140: o botão #market-layers mostra a quantidade de criptos em sobrecompra e em sobrevenda.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');
const source = read('app', 'shared', 'zone-chart-share.ts');

const fn = (name: string): string => {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  return renderer.slice(start, renderer.indexOf('\n}\n', start) + 2);
};

let seq = 0;
const many = (n: number, r: Partial<MonitorRow>): MonitorRow[] =>
  Array.from({ length: n }, () =>
    ({ symbol: 'C' + String(++seq) + 'USDT', status: 'ok', zone: 4, sinceExtremePct: 60, ...r }) as MonitorRow);
const rows = (): MonitorRow[] => [
  ...many(1, { zone: 2, sinceExtremePct: 10, lastExtreme: 'top' }),
  ...many(12, { zone: 7, sinceExtremePct: 10, lastExtreme: 'bottom' }),
  ...many(123, {}),
];

function render(data: MonitorRow[], loading = false) {
  const left = { textContent: '—' };
  const right = { textContent: '—' };
  const attrs = new Map<string, string>();
  const button = {
    title: '',
    setAttribute(name: string, value: string) { attrs.set(name, value); },
  };
  const code = ts.transpileModule(fn('renderZoneChartShare') + '\n' + fn('setTip') + '\nrenderZoneChartShare(snap);', {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(code, {
    snap: { rows: data, loading } as MonitorSnapshot,
    zoneChartShare,
    zoneChartCountTexts,
    zoneChartShareTooltip,
    layersBlueEl: left,
    layersOrangeEl: right,
    layersBtn: button,
    setShareText(el: { textContent: string }, text: string) { el.textContent = text; },
  });
  return { left: left.textContent, right: right.textContent, title: button.title, aria: attrs.get('aria-label') };
}

describe('spec 0140: contagens de sobrecompra e sobrevenda', () => {
  it('mostra contagens inteiras: sobrecompra em azul à esquerda e sobrevenda em laranja à direita', () => {
    const out = render(rows());
    expect(out.left).toBe('12');
    expect(out.right).toBe('1');
    expect(out.left + out.right).not.toContain('%');
    expect(html).toContain('<span class="layers-share-blue">—</span><span class="layers-share-separator"> / </span><span class="layers-share-orange">—</span>');
    expect(css).toContain('.layers-share-blue { color: #4dabff; }');
    expect(css).toContain('.layers-share-separator { color: #ffffff; }');
    expect(css).toContain('.layers-share-orange { color: #ff9f1c; }');
  });

  it('corresponde à quantidade de círculos de cada quadrado do modal', () => {
    const data = [...rows(), ...many(3, { status: 'loading', zone: 7, sinceExtremePct: 10, lastExtreme: 'bottom' })];
    const points = zoneChartPoints(data);
    const out = render(data);
    expect(Number(out.left)).toBe(points.filter((p) => zoneChartRegion(p) === 'orange').length);
    expect(Number(out.right)).toBe(points.filter((p) => zoneChartRegion(p) === 'blue').length);
    expect(fn('renderZoneChartShare')).not.toMatch(/filterMarketSignals|\bvisible\b|filterQuery/);
  });

  it('informa na dica e no rótulo acessível as contagens e o total analisado', () => {
    const out = render(rows());
    const expected = 'Criptos em Sobrecompra ou Sobrevenda · Sobrecompra: 12 de 136 · Sobrevenda: 1 de 136 · clique para abrir';
    expect(out.title).toBe(expected);
    expect(out.aria).toBe(expected);
  });

  it('mostra traços sem dados', () => {
    expect(render([], true)).toEqual({
      left: '—', right: '—',
      title: 'Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir',
      aria: 'Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir',
    });
    expect(render(many(2, { status: 'error' }), false)).toEqual({
      left: '—', right: '—',
      title: 'Criptos em Sobrecompra ou Sobrevenda · Nenhuma cripto disponível · clique para abrir',
      aria: 'Criptos em Sobrecompra ou Sobrevenda · Nenhuma cripto disponível · clique para abrir',
    });
  });

  it('mostra zero com dados e quadrados vazios e usa as criptos já carregadas na carga parcial', () => {
    expect(render(many(5, {}))).toMatchObject({ left: '0', right: '0' });
    const partial = [
      ...many(2, { zone: 1, sinceExtremePct: 40, lastExtreme: 'top' }),
      ...many(3, { status: 'loading' }),
    ];
    expect(render(partial, true)).toMatchObject({
      left: '0', right: '2',
      title: 'Criptos em Sobrecompra ou Sobrevenda · Sobrecompra: 0 de 2 · Sobrevenda: 2 de 2 · clique para abrir',
    });
  });

  it('não calcula mais os percentuais desse botão', () => {
    expect(Object.keys(zoneChartShare(rows())).sort()).toEqual(['blueCount', 'orangeCount', 'total']);
    expect(source).not.toMatch(/bluePct|orangePct|formatSignalSharePct/);
    expect(fn('renderZoneChartShare')).not.toMatch(/bluePct|orangePct|formatSignalSharePct/);
  });

  it('descreve as contagens no README', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| Layers button')) ?? '';
    expect(line).toContain('Since spec 0140');
    expect(line).toContain('two integer counts');
    expect(line).toContain('"4 / 1"');
  });
});
