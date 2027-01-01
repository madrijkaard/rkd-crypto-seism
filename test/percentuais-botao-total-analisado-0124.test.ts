import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { zoneChartShare, zoneChartShareTooltip } from '../app/shared/zone-chart-share';
import { zoneChartPoints } from '../app/shared/zone-chart';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import { reservoirMeta } from '../app/shared/reservoir-layout';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0124: os dois percentuais do botão usam o total de criptos válidas analisadas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const source = read('app', 'shared', 'zone-chart-share.ts');
const readme = read('README.md');

let seq = 0;
const row = (r: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol: 'C' + String(++seq) + 'USDT', status: 'ok', zone: 4, sinceExtremePct: 50, ...r }) as MonitorRow;
const many = (n: number, r: Partial<MonitorRow> = {}): MonitorRow[] => Array.from({ length: n }, () => row(r));

const blue = (): Partial<MonitorRow> => ({ zone: 2, sinceExtremePct: 10, lastExtreme: 'top' });
const orange = (): Partial<MonitorRow> => ({ zone: 7, sinceExtremePct: 10, lastExtreme: 'bottom' });

const example = (): MonitorRow[] => [
  ...many(25, blue()),
  ...many(55, { zone: 5, sinceExtremePct: 70, lastExtreme: 'top' }),
  ...many(13, orange()),
  ...many(39, { zone: 4, sinceExtremePct: 70, lastExtreme: 'bottom' }),
  ...many(4),
];

const shown = (rows: MonitorRow[]): string => {
  const s = zoneChartShare(rows);
  return formatSignalSharePct(s.orangePct) + ' / ' + formatSignalSharePct(s.bluePct);
};

const fn = (name: string): string => {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  return renderer.slice(start, renderer.indexOf('\n}\n', start));
};

describe('spec 0124: base comum dos percentuais', () => {
  it('calcula 25/136 e 13/136 sobre as 136 criptos válidas', () => {
    const rows = example();
    const s = zoneChartShare(rows);
    expect(rows).toHaveLength(136);
    expect(rows.filter((r) => r.lastExtreme === 'top')).toHaveLength(80);
    expect(rows.filter((r) => r.lastExtreme === 'bottom')).toHaveLength(52);
    expect(s.total).toBe(136);
    expect(s.blueCount).toBe(25);
    expect(s.orangeCount).toBe(13);
    expect(s.bluePct).toBeCloseTo((25 / 136) * 100, 10);
    expect(s.orangePct).toBeCloseTo((13 / 136) * 100, 10);
    expect(shown(rows)).toBe('10% / 18%');
    expect(shown(rows)).not.toBe('31% / 25%');
    expect(shown(rows)).not.toBe('25% / 31%');
  });

  it('exclui linhas inválidas e inclui criptos válidas sem último extremo', () => {
    const invalid = [
      row({ ...blue(), status: 'loading' }),
      row({ ...orange(), status: 'unavailable' }),
      row({ ...blue(), status: 'error' }),
      row({ ...blue(), sinceExtremePct: undefined }),
      row({ ...orange(), sinceExtremePct: NaN }),
      row({ ...orange(), zone: 9 }),
    ];
    expect(zoneChartShare([...example(), ...invalid])).toEqual(zoneChartShare(example()));
    const s = zoneChartShare([row(blue()), ...many(3)]);
    expect(s.total).toBe(4);
    expect(shown([row(blue()), ...many(3)])).toBe('0% / 25%');
  });

  it('usa o mesmo total do cabeçalho do modal', () => {
    const rows = [...example(), row({ status: 'error' })];
    const s = zoneChartShare(rows);
    expect(s.total).toBe(zoneChartPoints(rows).length);
    expect(reservoirMeta('15m', s.total, undefined)).toBe('15m · 136 paridades');
    const chart = fn('renderZoneChart');
    expect(chart).toContain('const points = snapshot ? zoneChartPoints(snapshot.rows) : [];');
    expect(chart).toContain('reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt)');
    const button = fn('renderZoneChartShare');
    expect(button).toContain('const share = zoneChartShare(snap.rows);');
    expect(button).not.toMatch(/filterMarketSignals|\bvisible\b|filterQuery/);
  });

  it('muda o denominador conforme o snapshot, sem fixar 136', () => {
    const rows = example();
    const smaller = [...rows.slice(0, 25), ...many(25)];
    expect(zoneChartShare(smaller).total).toBe(50);
    expect(shown(smaller)).toBe('0% / 50%');
    expect(zoneChartShare([...rows, ...many(64)]).total).toBe(200);
    expect(source).not.toMatch(/\b136\b/);
    expect(source).not.toMatch(/topCount|bottomCount/);
  });

  it('na carga parcial divide pelas criptos já válidas', () => {
    const rows = [
      row(blue()),
      ...many(39, { lastExtreme: 'top' }),
      ...many(96, { status: 'loading' }),
    ];
    const s = zoneChartShare(rows);
    expect(s.total).toBe(40);
    expect(zoneChartShareTooltip(s, true)).toContain('Topo no quadrado azul: 1/40 (3%)');
    expect(zoneChartShareTooltip(s, true)).toContain('Fundo no quadrado laranja: 0/40 (0%)');
  });
});

describe('spec 0124: dica e ausência de dados', () => {
  it('a dica usa o mesmo denominador nas duas frações, também quando um quadrado está vazio', () => {
    const rows = [
      ...many(25, blue()),
      ...many(55, { lastExtreme: 'top' }),
      ...many(52, { lastExtreme: 'bottom' }),
      ...many(4),
    ];
    expect(zoneChartShareTooltip(zoneChartShare(rows), false)).toBe(
      'Criptos em Sobrecompra ou Sobrevenda · Sobrecompra (azul, à esquerda) — Fundo no quadrado laranja: 0/136 (0%) · Sobrevenda (laranja, à direita) — Topo no quadrado azul: 25/136 (18%) · clique para abrir',
    );
    expect(zoneChartShareTooltip(zoneChartShare(example()), false)).toBe(
      'Criptos em Sobrecompra ou Sobrevenda · Sobrecompra (azul, à esquerda) — Fundo no quadrado laranja: 13/136 (10%) · Sobrevenda (laranja, à direita) — Topo no quadrado azul: 25/136 (18%) · clique para abrir',
    );
    expect(fn('renderZoneChartShare')).toContain('setTip(layersBtn, zoneChartShareTooltip(share, snap.loading));');
    expect(fn('setTip')).toContain("el.setAttribute('aria-label', tip);");
  });

  it('mostra 0% / 0% quando existem criptos válidas e os dois quadrados estão vazios', () => {
    const rows = many(136, { lastExtreme: 'top' });
    expect(shown(rows)).toBe('0% / 0%');
    const tip = zoneChartShareTooltip(zoneChartShare(rows), false);
    expect(tip).toContain('Topo no quadrado azul: 0/136 (0%)');
    expect(tip).toContain('Fundo no quadrado laranja: 0/136 (0%)');
    expect(tip).not.toContain('0/0');
  });

  it('mostra traços quando não há nenhuma cripto válida', () => {
    for (const rows of [[], many(136, { ...blue(), status: 'loading' })]) {
      expect(zoneChartShare(rows)).toEqual({
        total: 0, blueCount: 0, bluePct: undefined, orangeCount: 0, orangePct: undefined,
      });
      expect(shown(rows)).toBe('— / —');
      expect(zoneChartShareTooltip(zoneChartShare(rows), true)).toBe(
        'Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir',
      );
      expect(zoneChartShareTooltip(zoneChartShare(rows), false)).toBe(
        'Criptos em Sobrecompra ou Sobrevenda · Nenhuma cripto disponível · clique para abrir',
      );
    }
  });
});

describe('spec 0124: preservação do botão', () => {
  it('mantém o formato, as cores e a atualização a cada ciclo', () => {
    expect(html).toContain(
      '<span id="market-layers-pct" class="signal-share-pct layers-share"><span class="layers-share-blue">—</span>' +
      '<span class="layers-share-separator"> / </span><span class="layers-share-orange">—</span></span>',
    );
    expect(css).toContain('.layers-share-blue { color: #4dabff; }');
    expect(css).toContain('.layers-share-orange { color: #ff9f1c; }');
    expect(css).toContain('.layers-share-separator { color: #ffffff; }');
    expect(fn('renderUnsafe')).toContain('\n  renderZoneChartShare(snap);');
    const button = fn('renderZoneChartShare');
    expect(button).toContain('setShareText(layersBlueEl, formatSignalSharePct(share.orangePct));');
    expect(button).toContain('setShareText(layersOrangeEl, formatSignalSharePct(share.bluePct));');
    expect(button).not.toContain('zoneChartOpen');
  });

  it('o README descreve a nova base', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| Layers button')) ?? '';
    expect(line).toContain('Since spec 0123');
    expect(line).toContain('Since spec 0124');
    expect(line).toContain('total number of valid cryptos analyzed');
    expect(line).not.toContain('divided by the valid cryptos whose last extreme was a top');
    expect(line).not.toContain('A side whose denominator is zero');
  });
});
