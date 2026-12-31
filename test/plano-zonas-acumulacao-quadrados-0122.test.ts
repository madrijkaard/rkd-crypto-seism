import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  zoneChartPoints,
  zoneChartRegion,
  zoneChartSortPoints,
  zoneChartLayoutSize,
  ZONE_CHART_CIRCLE_SIZES,
} from '../app/shared/zone-chart';
import * as stackChart from '../app/shared/stack-chart';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0122: tela "Criptos em Sobrecompra ou Sobrevenda", sem seletor de grupos, com os círculos lado a lado nos quadrados azul e laranja.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');
const zoneSource = read('app', 'shared', 'zone-chart.ts');
const stackSource = read('app', 'shared', 'stack-chart.ts');

const row = (r: Partial<MonitorRow> & { symbol: string }): MonitorRow => ({ status: 'ok', ...r }) as MonitorRow;
const point = (r: Partial<MonitorRow> & { symbol: string }) => zoneChartPoints([row(r)])[0];

const rule = (selector: string): string => {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('spec 0122: seletor de grupos removido', () => {
  it('o modal não tem a tabela de grupos e mantém a instrução de clique', () => {
    expect(html).not.toContain('zone-chart-groups');
    expect(html).not.toContain('data-group=');
    expect(html).toContain('<div id="zone-chart-selection" class="stack-chart-selection" aria-live="polite">Clique em um círculo para ver as zonas contabilizadas</div>');
  });

  it('as funções, o estado e o CSS exclusivos dos grupos não existem mais', () => {
    for (const name of ['stackChartGroupRows', 'stackChartGroupKey', 'stackChartGroupTitle', 'STACK_CHART_GROUPS', 'STACK_CHART_DEFAULT_GROUP', 'StackChartGroup']) {
      expect(stackSource, name).not.toContain(name);
      expect(renderer, name).not.toContain(name);
      expect(stackChart, name).not.toHaveProperty(name);
    }
    for (const name of ['zoneChartGroup', 'zoneGroupButtons', 'syncZoneGroupButtons', 'dataset.group']) {
      expect(renderer, name).not.toContain(name);
    }
    expect(css).not.toContain('zone-chart-groups');
    expect(css).not.toContain('stack-chart-groups');
    expect(css).not.toContain('data-group');
    expect(css).not.toContain('.stack-chart-circles');
    expect(css).not.toContain('.stack-chart-empty');
  });
});

describe('spec 0122: novo nome da tela', () => {
  it('o título, a dica e o aria-label do botão usam "Criptos em Sobrecompra ou Sobrevenda"', () => {
    expect(html).toContain('<h2 id="zone-chart-title">Criptos em Sobrecompra ou Sobrevenda</h2>');
    expect(html).toContain('title="Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir"');
    expect(html).toContain('aria-label="Criptos em Sobrecompra ou Sobrevenda · Calculando… · clique para abrir"');
    expect(html).toContain('aria-labelledby="zone-chart-title"');
    expect(renderer).not.toContain('zoneTitleEl');
  });

  it('o nome antigo não aparece no código, nos estilos, no HTML nem no README', () => {
    const old = /plano cartesiano de zonas e acumulação/i;
    for (const [name, text] of [['html', html], ['css', css], ['renderer', renderer], ['zone', zoneSource], ['stack', stackSource], ['readme', readme]] as const) {
      expect(text, name).not.toMatch(old);
    }
    expect(readme).toContain('Criptos em Sobrecompra ou Sobrevenda');
    expect(readme).not.toContain('Top 20 por Marketcap');
    expect(readme).not.toContain('1×5 group table');
  });
});

describe('spec 0122: seleção pela cor do contorno e pela região', () => {
  it('quadrado azul: contorno azul, Z1 a Z3 e até 40% de Acumulação', () => {
    expect(zoneChartRegion(point({ symbol: 'AUSDT', zone: 1, sinceExtremePct: 0, lastExtreme: 'top' }))).toBe('blue');
    expect(zoneChartRegion(point({ symbol: 'AUSDT', zone: 2, sinceExtremePct: 12, lastExtreme: 'top' }))).toBe('blue');
    expect(zoneChartRegion(point({ symbol: 'AUSDT', zone: 3, sinceExtremePct: 40, lastExtreme: 'top' }))).toBe('blue');
  });

  it('quadrado laranja: contorno laranja, Z6 a Z8 e até 40% de Acumulação', () => {
    expect(zoneChartRegion(point({ symbol: 'BUSDT', zone: 6, sinceExtremePct: 0, lastExtreme: 'bottom' }))).toBe('orange');
    expect(zoneChartRegion(point({ symbol: 'BUSDT', zone: 7, sinceExtremePct: 40, lastExtreme: 'bottom' }))).toBe('orange');
    expect(zoneChartRegion(point({ symbol: 'BUSDT', zone: 8, sinceExtremePct: 20, lastExtreme: 'bottom' }))).toBe('orange');
  });

  it('não entram criptos fora da regra', () => {
    const out = [
      point({ symbol: 'CUSDT', zone: 2, sinceExtremePct: 12, lastExtreme: 'bottom' }),
      point({ symbol: 'DUSDT', zone: 7, sinceExtremePct: 12, lastExtreme: 'top' }),
      point({ symbol: 'EUSDT', zone: 3, sinceExtremePct: 40.5, lastExtreme: 'top' }),
      point({ symbol: 'FUSDT', zone: 3, sinceExtremePct: 40.04, lastExtreme: 'top' }),
      point({ symbol: 'GUSDT', zone: 4, sinceExtremePct: 10, lastExtreme: 'top' }),
      point({ symbol: 'HUSDT', zone: 5, sinceExtremePct: 10, lastExtreme: 'bottom' }),
      point({ symbol: 'IUSDT', zone: 2, sinceExtremePct: 10 }),
      point({ symbol: 'JUSDT', zone: 7, sinceExtremePct: 100, lastExtreme: 'bottom' }),
    ];
    for (const p of out) expect(zoneChartRegion(p), p.symbol).toBeUndefined();
  });

  it('analisa todas as criptos válidas, inclusive as do fim da lista e as sem marketcap', () => {
    const rows: MonitorRow[] = [];
    for (let i = 0; i < 120; i++) {
      rows.push(row({ symbol: 'C' + String(i).padStart(3, '0') + 'USDT', zone: 5, sinceExtremePct: 80, lastExtreme: 'top' }));
    }
    rows.push(row({ symbol: 'ZZZUSDT', zone: 2, sinceExtremePct: 15, lastExtreme: 'top' }));
    rows.push(row({ symbol: 'YYYUSDT', zone: 7, sinceExtremePct: 9, lastExtreme: 'bottom' }));
    const points = zoneChartPoints(rows);
    expect(points).toHaveLength(122);
    const blue = points.filter((p) => zoneChartRegion(p) === 'blue').map((p) => p.symbol);
    const orange = points.filter((p) => zoneChartRegion(p) === 'orange').map((p) => p.symbol);
    expect(blue).toEqual(['ZZZUSDT']);
    expect(orange).toEqual(['YYYUSDT']);
    expect(renderer).toContain('const points = snapshot ? zoneChartPoints(snapshot.rows) : [];');
    const render = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));
    expect(render).not.toContain('filterMarketSignals');
    expect(render).not.toContain('marketCap');
    expect(renderer).toContain('reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt)');
  });
});

describe('spec 0122: ordem alfabética e tamanho dos círculos', () => {
  it('ordena pelo nome exibido, desempata pelo símbolo e não altera a lista original', () => {
    const points = zoneChartPoints([
      row({ symbol: 'SOLUSDT', zone: 2, sinceExtremePct: 10, lastExtreme: 'top' }),
      row({ symbol: 'ADAUSDT', zone: 1, sinceExtremePct: 5, lastExtreme: 'top' }),
      row({ symbol: 'BTCUSDT', zone: 3, sinceExtremePct: 8, lastExtreme: 'top' }),
      row({ symbol: 'BTC2USDT', zone: 2, sinceExtremePct: 4, lastExtreme: 'top' }),
    ]);
    const original = points.map((p) => p.symbol);
    const sorted = zoneChartSortPoints(points);
    expect(sorted.map((p) => p.label)).toEqual(['ADA', 'BTC', 'BTC2', 'SOL']);
    expect(points.map((p) => p.symbol)).toEqual(original);
    const tied = [
      { ...points[2], label: 'AAA', symbol: 'ZZZUSDT' },
      { ...points[1], label: 'AAA', symbol: 'AAAUSDT' },
    ];
    expect(zoneChartSortPoints(tied).map((p) => p.symbol)).toEqual(['AAAUSDT', 'ZZZUSDT']);
  });

  it('reduz o tamanho conforme a quantidade e usa 28px quando nem o menor cabe', () => {
    expect(ZONE_CHART_CIRCLE_SIZES.map((s) => [s.diameter, s.fontSize, s.borderWidth])).toEqual([
      [44, 12, 2],
      [38, 11, 2],
      [32, 10, 1.5],
      [28, 9, 1.5],
    ]);
    expect(zoneChartLayoutSize(0, 400, 200).diameter).toBe(44);
    expect(zoneChartLayoutSize(4, 0, 200).diameter).toBe(44);
    expect(zoneChartLayoutSize(1, 300, 180).diameter).toBe(44);
    const medium = zoneChartLayoutSize(20, 220, 140).diameter;
    expect(medium).toBeLessThanOrEqual(44);
    expect(zoneChartLayoutSize(400, 220, 140).diameter).toBe(28);
    const sizes = [1, 8, 20, 40, 80, 200].map((n) => zoneChartLayoutSize(n, 260, 160).diameter);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1]);
  });
});

describe('spec 0122: círculos lado a lado nos quadrados', () => {
  it('cria uma lista em cada quadrado, na mesma área dos retângulos neon', () => {
    expect(renderer).toContain("list.className = 'zone-chart-list zone-chart-list--' + region;");
    const list = rule('.zone-chart-list');
    for (const d of ['display: flex', 'flex-wrap: wrap', 'justify-content: flex-start', 'align-content: flex-start', 'gap: 8px', 'padding: 12px', 'width: 37.5%', 'height: 40%', 'overflow-y: auto', 'scrollbar-gutter: stable']) {
      expect(list, d).toContain(d);
    }
    expect(rule('.zone-chart-list--blue')).toContain('left: 0%');
    expect(rule('.zone-chart-list--orange')).toContain('left: 62.5%');
    expect(rule('.zone-chart-circle')).toContain('position: relative');
    expect(rule('.zone-chart-circle')).not.toContain('transition: left');
  });

  it('não posiciona os círculos pela zona e pela acumulação, e reaproveita os elementos', () => {
    const fn = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));
    expect(fn).not.toContain('el.style.left');
    expect(fn).not.toContain('el.style.top');
    expect(fn).toContain('zoneChartSortPoints(byRegion[region])');
    expect(fn).toContain('zoneChartLayoutSize(items.length, list.clientWidth, list.clientHeight)');
    expect(fn).toContain('if (el.parentElement !== list) list.append(el);');
    expect(fn).toContain('list.insertBefore(el, cursor);');
    expect(fn).toContain("const tip = zoneChartPointTooltip(p);");
    expect(fn).toContain("loading ? stackChartEmptyMessage(true) : 'Nenhuma cripto'");
    expect(fn).toContain('if (zoneSelectedSymbol !== undefined && !seen.has(zoneSelectedSymbol)) zoneSelectedSymbol = undefined;');
    expect(fn).toContain('renderZoneDetail(shownPoints);');
  });

  it('zera a rolagem dos quadrados somente ao abrir o modal', () => {
    const open = renderer.slice(renderer.indexOf('function openZoneChart('), renderer.indexOf('function closeZoneChart('));
    expect(open).toContain('list.scrollTop = 0;');
    const render = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));
    expect(render).not.toContain('scrollTop');
  });

  it('a mensagem de quadrado vazio fica centralizada e discreta', () => {
    const empty = rule('.zone-chart-list-empty');
    expect(empty).toContain('color: var(--muted)');
    expect(empty).toContain('justify-content: center');
    expect(rule('.zone-chart-list-empty[hidden]')).toContain('display: none');
  });
});
