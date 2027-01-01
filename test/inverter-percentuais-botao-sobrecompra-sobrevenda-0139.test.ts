import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import { zoneChartShare, zoneChartShareTooltip } from '../app/shared/zone-chart-share';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow, MonitorSnapshot } from '../app/shared/monitor-types';

// Spec 0139: sobrecompra em azul à esquerda e sobrevenda em laranja à direita no botão #market-layers.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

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
    zoneChartShareTooltip,
    formatSignalSharePct,
    layersBlueEl: left,
    layersOrangeEl: right,
    layersBtn: button,
    setShareText(el: { textContent: string }, text: string) { el.textContent = text; },
  });
  return { left: left.textContent, right: right.textContent, title: button.title, aria: attrs.get('aria-label') };
}

describe('spec 0139: ordem e cores dos percentuais de sobrecompra e sobrevenda', () => {
  it('mostra a sobrecompra em azul à esquerda e a sobrevenda em laranja à direita', () => {
    const out = render(rows());
    expect(out.left).toBe('9%');
    expect(out.right).toBe('1%');
    expect(renderer).toContain("const layersBlueEl = layersPctEl.querySelector<HTMLSpanElement>('.layers-share-blue')!;");
    expect(renderer).toContain("const layersOrangeEl = layersPctEl.querySelector<HTMLSpanElement>('.layers-share-orange')!;");
    expect(html).toContain('<span class="layers-share-blue">—</span><span class="layers-share-separator"> / </span><span class="layers-share-orange">—</span>');
    expect(css).toContain('.layers-share-blue { color: #4dabff; }');
    expect(css).toContain('.layers-share-orange { color: #ff9f1c; }');
    expect(css).toContain('.layers-share-separator { color: #ffffff; }');
  });

  it('mantém o denominador da spec 0124 e as contagens de cada quadrado', () => {
    const s = zoneChartShare([...rows(), ...many(2, { status: 'loading' })]);
    expect(s.total).toBe(136);
    expect(s.blueCount).toBe(1);
    expect(s.orangeCount).toBe(12);
    expect(s.bluePct).toBeCloseTo(100 / 136, 10);
    expect(s.orangePct).toBeCloseTo(1200 / 136, 10);
  });

  it('descreve a dica e o rótulo acessível na mesma ordem do botão', () => {
    const out = render(rows());
    const expected = 'Criptos em Sobrecompra ou Sobrevenda · Sobrecompra (azul, à esquerda) — Fundo no quadrado laranja: 12/136 (9%) · Sobrevenda (laranja, à direita) — Topo no quadrado azul: 1/136 (1%) · clique para abrir';
    expect(out.title).toBe(expected);
    expect(out.aria).toBe(expected);
  });

  it('mantém os estados de carregamento, ausência de dados e quadrados vazios', () => {
    expect(render([], true)).toMatchObject({
      left: '—', right: '—',
      title: 'Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir',
      aria: 'Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir',
    });
    expect(render([], false).title).toBe('Criptos em Sobrecompra ou Sobrevenda · Nenhuma cripto disponível · clique para abrir');
    expect(render(many(4, {}), true)).toMatchObject({ left: '0%', right: '0%' });
  });

  it('mantém as cores dos quadrados e dos contornos do modal', () => {
    expect(css).toContain('.zone-chart-circle--top { border-color: #4dabff; }');
    expect(css).toContain('.zone-chart-circle--bottom { border-color: #ff9f1c; }');
    const blue = css.match(/\.zone-chart-highlight \{[^}]*\}/)?.[0] ?? '';
    expect(blue).toContain('left: 0%;');
    expect(blue).toContain('#4dabff');
    expect(css).toMatch(/\.zone-chart-highlight--down \{ left: 62\.5%; box-shadow: 0 0 0 2px #ff9f1c/);
    expect(fn('buildZoneChart')).toContain("for (const region of ['blue', 'orange'] as ZoneChartRegion[])");
  });

  it('atualiza o README com a nova ordem', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| Layers button')) ?? '';
    expect(line).toContain('Since spec 0139');
    expect(line).toContain('the first percentage, in blue (#4dabff), is the share of cryptos in sobrecompra (the orange square of the modal)');
    expect(line).toContain('the second, in orange (#ff9f1c), is the share of cryptos in sobrevenda (the blue square of the modal)');
  });
});
