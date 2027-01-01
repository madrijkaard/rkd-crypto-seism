import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { zoneChartShare, zoneChartShareTooltip } from '../app/shared/zone-chart-share';
import { zoneChartPoints, zoneChartRegion } from '../app/shared/zone-chart';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0123: percentuais azul e laranja no botão da tela "Criptos em Sobrecompra ou Sobrevenda".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

let seq = 0;
const row = (r: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol: 'C' + String(++seq) + 'USDT', status: 'ok', zone: 4, sinceExtremePct: 50, ...r }) as MonitorRow;
const many = (n: number, r: Partial<MonitorRow>): MonitorRow[] => Array.from({ length: n }, () => row(r));

const blue = (pct = 10): Partial<MonitorRow> => ({ zone: 2, sinceExtremePct: pct, lastExtreme: 'top' });
const orange = (pct = 10): Partial<MonitorRow> => ({ zone: 7, sinceExtremePct: pct, lastExtreme: 'bottom' });

const example = (): MonitorRow[] => [
  ...many(4, blue()),
  ...many(36, { zone: 5, sinceExtremePct: 60, lastExtreme: 'top' }),
  ...many(5, orange()),
  ...many(15, { zone: 4, sinceExtremePct: 60, lastExtreme: 'bottom' }),
  ...many(3, { zone: 1, sinceExtremePct: 5 }),
];

const shown = (rows: MonitorRow[]): string => {
  const s = zoneChartShare(rows);
  return formatSignalSharePct(s.orangePct) + ' / ' + formatSignalSharePct(s.bluePct);
};

const rule = (selector: string): string => {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

const fn = (name: string): string => {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\n}\n', start);
  return renderer.slice(start, end);
};

describe('spec 0123: cálculo', () => {
  it('divide o azul e o laranja pelo total de criptos válidas analisadas (spec 0124)', () => {
    const rows = example();
    const s = zoneChartShare(rows);
    expect(s).toEqual({
      total: 63,
      blueCount: 4,
      bluePct: (4 / 63) * 100,
      orangeCount: 5,
      orangePct: (5 / 63) * 100,
    });
    expect(shown(rows)).toBe('8% / 6%');
    expect(shown(rows)).toBe(formatSignalSharePct(5 / 63 * 100) + ' / ' + formatSignalSharePct(4 / 63 * 100));
  });

  it('ignora linhas inválidas e conta no total as criptos válidas sem último extremo', () => {
    const invalid: MonitorRow[] = [
      row({ ...blue(), status: 'loading' }),
      row({ ...orange(), status: 'error' }),
      row({ ...blue(), sinceExtremePct: undefined }),
      row({ ...orange(), sinceExtremePct: Number.NaN }),
      row({ ...orange(), sinceExtremePct: Infinity }),
      row({ ...blue(), zone: 0 }),
      row({ ...orange(), zone: 9 }),
    ];
    expect(zoneChartShare([...example(), ...invalid])).toEqual(zoneChartShare(example()));
    expect(zoneChartShare([row({ zone: 1, sinceExtremePct: 0 })])).toEqual({
      total: 1, blueCount: 0, bluePct: 0, orangeCount: 0, orangePct: 0,
    });
  });

  it('respeita cores cruzadas e os limites de acumulação', () => {
    const rows = [
      row({ zone: 6, sinceExtremePct: 10, lastExtreme: 'top' }),
      row({ zone: 2, sinceExtremePct: 10, lastExtreme: 'bottom' }),
      row({ zone: 3, sinceExtremePct: 40, lastExtreme: 'top' }),
      row({ zone: 1, sinceExtremePct: 40.04, lastExtreme: 'top' }),
      row({ zone: 8, sinceExtremePct: 40, lastExtreme: 'bottom' }),
      row({ zone: 6, sinceExtremePct: 40.04, lastExtreme: 'bottom' }),
    ];
    const s = zoneChartShare(rows);
    expect([s.blueCount, s.orangeCount, s.total]).toEqual([1, 1, 6]);
    expect(shown(rows)).toBe('17% / 17%');
  });

  it('os numeradores são os mesmos pontos que os quadrados desenham', () => {
    const rows = example();
    const points = zoneChartPoints(rows);
    const s = zoneChartShare(rows);
    expect(s.blueCount).toBe(points.filter((p) => zoneChartRegion(p) === 'blue').length);
    expect(s.orangeCount).toBe(points.filter((p) => zoneChartRegion(p) === 'orange').length);
  });

  it('arredonda para inteiro', () => {
    const rows = [
      row(blue()),
      ...many(7, { lastExtreme: 'top' }),
      ...many(2, orange()),
      row({ lastExtreme: 'bottom' }),
    ];
    expect(shown(rows)).toBe('18% / 9%');
    expect(shown([row(blue()), row(orange())])).toBe('50% / 50%');
    expect(shown([row(blue()), ...many(3, {}), row(orange()), ...many(3, {})])).toBe('13% / 13%');
  });

  it('não altera a lista original', () => {
    const rows = example();
    const copy = [...rows];
    Object.freeze(rows);
    zoneChartShare(rows);
    expect(rows).toEqual(copy);
  });
});

describe('spec 0123: denominador zero, carregamento e dica', () => {
  it('usa o total analisado mesmo quando não há criptos de um dos extremos', () => {
    const onlyBottom = [...many(5, orange()), ...many(15, { lastExtreme: 'bottom' })];
    expect(shown(onlyBottom)).toBe('25% / 0%');
    expect(zoneChartShareTooltip(zoneChartShare(onlyBottom), false)).toContain('Topo no quadrado azul: 0/20 (0%)');
    expect(zoneChartShareTooltip(zoneChartShare(onlyBottom), false)).toContain('Fundo no quadrado laranja: 5/20 (25%)');

    const onlyTop = [...many(4, blue()), ...many(36, { lastExtreme: 'top' })];
    expect(shown(onlyTop)).toBe('0% / 10%');
    expect(zoneChartShareTooltip(zoneChartShare(onlyTop), false)).toContain('Fundo no quadrado laranja: 0/40 (0%)');

    expect(shown([row(), row()])).toBe('0% / 0%');
  });

  it('mostra 0% quando existem criptos válidas e o quadrado está vazio', () => {
    const rows = many(40, { lastExtreme: 'top' });
    expect(zoneChartShareTooltip(zoneChartShare(rows), false)).toContain('Topo no quadrado azul: 0/40 (0%)');
  });

  it('mostra traços sem dados e diferencia carregamento de ausência de dados', () => {
    for (const rows of [[], [row({ ...blue(), status: 'loading' })]]) {
      const s = zoneChartShare(rows);
      expect(s.bluePct).toBeUndefined();
      expect(s.orangePct).toBeUndefined();
      expect(shown(rows)).toBe('— / —');
      expect(zoneChartShareTooltip(s, true)).toBe('Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir');
      expect(zoneChartShareTooltip(s, false)).toBe('Criptos em Sobrecompra ou Sobrevenda · Nenhuma cripto disponível · clique para abrir');
    }
  });

  it('durante a carga parcial usa as criptos já válidas', () => {
    const s = zoneChartShare([row(blue()), row({ lastExtreme: 'top' }), row({ status: 'loading' })]);
    expect(formatSignalSharePct(s.bluePct)).toBe('50%');
    expect(zoneChartShareTooltip(s, true)).toContain('Topo no quadrado azul: 1/2 (50%)');
    expect(zoneChartShareTooltip(s, true)).toContain('Fundo no quadrado laranja: 0/2 (0%)');
  });

  it('a dica traz o nome da tela, as duas contagens e os percentuais', () => {
    expect(zoneChartShareTooltip(zoneChartShare(example()), false)).toBe(
      'Criptos em Sobrecompra ou Sobrevenda · Sobrecompra (azul, à esquerda) — Fundo no quadrado laranja: 5/63 (8%) · Sobrevenda (laranja, à direita) — Topo no quadrado azul: 4/63 (6%) · clique para abrir',
    );
    expect(fn('renderZoneChartShare')).toContain('setTip(layersBtn, zoneChartShareTooltip(share, snap.loading));');
    const tip = fn('setTip');
    expect(tip).toContain('el.title = tip;');
    expect(tip).toContain("el.setAttribute('aria-label', tip);");
  });
});

describe('spec 0123: exibição e atualização', () => {
  const start = html.indexOf('<button type="button" id="market-layers"');
  const btn = html.slice(start, html.indexOf('</button>', start) + '</button>'.length);

  it('coloca os percentuais à direita do ícone, com estado inicial de carregamento', () => {
    expect(btn).toContain(
      '<span id="market-layers-icon" class="signal-share-icon"></span><span id="market-layers-pct" class="signal-share-pct layers-share">' +
      '<span class="layers-share-blue">—</span><span class="layers-share-separator"> / </span><span class="layers-share-orange">—</span></span>',
    );
    expect(btn).toContain('title="Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir"');
    expect(btn).toContain('aria-label="Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir"');
    expect(btn.match(/title=/g)).toHaveLength(1);
    expect(btn).not.toContain('disabled');
  });

  it('mantém o botão entre Acumulação em 2 Zonas mais Ativas e a Previsão do Tempo', () => {
    const exp = html.indexOf('id="market-expectation"');
    const layers = html.indexOf('id="market-layers"');
    const weather = html.indexOf('id="market-weather"');
    expect(exp).toBeLessThan(layers);
    expect(layers).toBeLessThan(weather);
    expect(html.indexOf('id="market-layers-pct"')).toBeGreaterThan(layers);
    expect(html.indexOf('id="market-layers-pct"')).toBeLessThan(weather);
    expect(renderer).toContain("layersBtn.addEventListener('click', () => openZoneChart());");
  });

  it('usa o padrão visual da barra e mantém as cores do botão e dos contornos', () => {
    expect(rule('.status-levels .signal-share-pct')).toContain('font-size: 13px');
    const share = rule('.signal-share');
    for (const d of ['gap: 5px', 'font-variant-numeric: tabular-nums', 'white-space: nowrap']) expect(share).toContain(d);
    expect(rule('#market-layers-pct')).toContain('min-width: 0');
    expect(rule('.layers-share-blue')).toContain('color: #4dabff');
    expect(rule('.layers-share-orange')).toContain('color: #ff9f1c');
    expect(rule('.layers-share-separator')).toContain('color: #ffffff');
    expect(rule('.zone-chart-circle--top')).toContain('#4dabff');
    expect(rule('.zone-chart-circle--bottom')).toContain('#ff9f1c');
    expect(renderer).not.toMatch(/layersBtn\.classList\.(toggle|add)\('neutral'/);
  });

  it('atualiza a cada renderização com o snapshot completo, sem depender do modal nem dos filtros', () => {
    const render = fn('renderUnsafe');
    expect(render).toContain('\n  renderZoneChartShare(snap);');
    const s = fn('renderZoneChartShare');
    expect(s).toContain('const share = zoneChartShare(snap.rows);');
    expect(s).toContain('setShareText(layersBlueEl, formatSignalSharePct(share.orangePct));');
    expect(s).toContain('setShareText(layersOrangeEl, formatSignalSharePct(share.bluePct));');
    expect(s).not.toMatch(/zoneChartOpen|filterMarketSignals|\bvisible\b|filterQuery|marketCaps/);
    expect(renderer.match(/renderZoneChartShare\(/g)).toHaveLength(2);
  });

  it('o README descreve os novos percentuais', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| Layers button')) ?? '';
    expect(line).not.toContain('no percentage');
    expect(line).toContain('Since spec 0123');
    expect(line).toContain('10% / 25%');
  });
});
