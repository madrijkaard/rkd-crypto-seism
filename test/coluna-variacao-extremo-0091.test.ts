import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  applySnapshotToExtremeVariationMap,
  createExtremeVariationMapState,
  extremeVariationFillMap,
  extremeVariationTooltip,
  type ExtremeVariationMapState,
} from '../app/shared/extreme-variation-reservoir';
import { SORT_KEYS, sortRows } from '../app/shared/table-sort';
import type { MonitorRow, MonitorSnapshot } from '../app/shared/monitor-types';

// Spec 0091: coluna "Variação Extremo" com reservatório para todas as paridades e remoção do reservatório do topo.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const LIMITS = [90, 92, 94, 96, 98, 100, 102, 104, 106];
type R = Partial<MonitorRow> & { symbol: string };
const row = (r: R): MonitorRow => ({ status: 'ok', lastExtreme: 'bottom', candlesSinceExtreme: 5, zone: 4, limits: LIMITS, ...r }) as MonitorRow;
let cycle = 0;
function snap(rows: MonitorRow[], opts: { loading?: boolean; timeframe?: string; cycle?: number } = {}): MonitorSnapshot {
  return { timeframe: opts.timeframe ?? '1h', timeframes: ['1h'], candleCount: 100, pollIntervalSeconds: 10, loading: opts.loading ?? false, progress: {} as MonitorSnapshot['progress'], rows, lastCycleAt: opts.cycle ?? ++cycle };
}
const run = (steps: MonitorSnapshot[], start: ExtremeVariationMapState = createExtremeVariationMapState()) => steps.reduce(applySnapshotToExtremeVariationMap, start);

describe('spec 0091: estado por paridade', () => {
  it('rastreia várias paridades, incluindo BTCUSDT, de forma independente', () => {
    const s = run([
      snap([row({ symbol: 'BTCUSDT', dailyChangePct: 1 }), row({ symbol: 'ETHUSDT', dailyChangePct: -2 }), row({ symbol: 'SOLUSDT', dailyChangePct: 5 })]),
      snap([row({ symbol: 'BTCUSDT', dailyChangePct: 3 }), row({ symbol: 'ETHUSDT', dailyChangePct: -4 }), row({ symbol: 'SOLUSDT', dailyChangePct: 5 })]),
    ]);
    expect(s.entries.BTCUSDT).toMatchObject({ minPct: 1, maxPct: 3, fillPct: 100, flash: 'high' });
    expect(s.entries.ETHUSDT).toMatchObject({ minPct: -4, maxPct: -2, fillPct: 0, flash: 'low' });
    expect(s.entries.SOLUSDT).toMatchObject({ minPct: 5, maxPct: 5, fillPct: 0, flash: 'none' });
  });

  it('ignora snapshots em carregamento e repetidos', () => {
    const s0 = run([snap([row({ symbol: 'BTCUSDT', dailyChangePct: 1 })])]);
    expect(applySnapshotToExtremeVariationMap(s0, snap([row({ symbol: 'BTCUSDT', dailyChangePct: 9 })], { loading: true }))).toBe(s0);
    const rep = snap([row({ symbol: 'BTCUSDT', dailyChangePct: 9 })], { cycle: 900 });
    const s1 = applySnapshotToExtremeVariationMap(s0, rep);
    expect(applySnapshotToExtremeVariationMap(s1, rep)).toBe(s1);
  });

  it('brilhos high, low e limpeza para none no tick seguinte, por paridade', () => {
    const s1 = run([
      snap([row({ symbol: 'BTCUSDT', dailyChangePct: 0 }), row({ symbol: 'ETHUSDT', dailyChangePct: 0 })]),
      snap([row({ symbol: 'BTCUSDT', dailyChangePct: 4 }), row({ symbol: 'ETHUSDT', dailyChangePct: -4 })]),
    ]);
    expect(s1.entries.BTCUSDT.flash).toBe('high');
    expect(s1.entries.ETHUSDT.flash).toBe('low');
    const s2 = applySnapshotToExtremeVariationMap(s1, snap([row({ symbol: 'BTCUSDT', dailyChangePct: 2 }), row({ symbol: 'ETHUSDT', dailyChangePct: -2 })]));
    expect(s2.entries.BTCUSDT).toMatchObject({ fillPct: 50, flash: 'none' });
    expect(s2.entries.ETHUSDT).toMatchObject({ fillPct: 50, flash: 'none' });
  });

  it('novo extremo Z8 de uma paridade reseta só ela', () => {
    const s1 = run([
      snap([row({ symbol: 'BTCUSDT', dailyChangePct: 0 }), row({ symbol: 'ETHUSDT', dailyChangePct: 0 })]),
      snap([row({ symbol: 'BTCUSDT', dailyChangePct: 4 }), row({ symbol: 'ETHUSDT', dailyChangePct: 4 })]),
    ]);
    const s2 = applySnapshotToExtremeVariationMap(s1, snap([
      row({ symbol: 'BTCUSDT', dailyChangePct: 3, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }),
      row({ symbol: 'ETHUSDT', dailyChangePct: 2 }),
    ]));
    expect(s2.entries.BTCUSDT).toMatchObject({ minPct: 3, maxPct: 3, fillPct: 0, flash: 'extreme' });
    expect(s2.entries.ETHUSDT).toMatchObject({ minPct: 0, maxPct: 4, fillPct: 50, flash: 'none' });
  });

  it('novo extremo Z1 por inversão de top para bottom, com prioridade sobre low', () => {
    const s1 = run([
      snap([row({ symbol: 'ETHUSDT', dailyChangePct: 0, lastExtreme: 'top', zone: 6, candlesSinceExtreme: 3 })]),
      snap([row({ symbol: 'ETHUSDT', dailyChangePct: 4, lastExtreme: 'top', zone: 6, candlesSinceExtreme: 4 })]),
    ]);
    const s2 = applySnapshotToExtremeVariationMap(s1, snap([row({ symbol: 'ETHUSDT', dailyChangePct: -5, lastExtreme: 'bottom', zone: 1, candlesSinceExtreme: 0 })]));
    expect(s2.entries.ETHUSDT).toMatchObject({ minPct: -5, maxPct: -5, fillPct: 0, flash: 'extreme' });
  });

  it('paridade sem valor preserva o registro anterior sem brilho', () => {
    const s1 = run([snap([row({ symbol: 'ETHUSDT', dailyChangePct: 0 })]), snap([row({ symbol: 'ETHUSDT', dailyChangePct: 4 })])]);
    const s2 = applySnapshotToExtremeVariationMap(s1, snap([row({ symbol: 'ETHUSDT', status: 'error' })]));
    expect(s2.entries.ETHUSDT).toMatchObject({ minPct: 0, maxPct: 4, flash: 'none' });
  });

  it('troca de tempo gráfico reinicia tudo sem brilho', () => {
    const s1 = run([snap([row({ symbol: 'BTCUSDT', dailyChangePct: 0 })]), snap([row({ symbol: 'BTCUSDT', dailyChangePct: 4 })])]);
    const s2 = applySnapshotToExtremeVariationMap(s1, snap([row({ symbol: 'BTCUSDT', dailyChangePct: 7, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 })], { timeframe: '4h' }));
    expect(s2.timeframe).toBe('4h');
    expect(s2.entries.BTCUSDT).toMatchObject({ minPct: 7, maxPct: 7, fillPct: 0, flash: 'none' });
  });

  it('tooltip por paridade', () => {
    const s = run([snap([row({ symbol: 'ETHUSDT', dailyChangePct: 0 })]), snap([row({ symbol: 'ETHUSDT', dailyChangePct: 4 })]), snap([row({ symbol: 'ETHUSDT', dailyChangePct: 2 })])]);
    expect(extremeVariationTooltip('ETHUSDT', s.entries.ETHUSDT)).toBe('ETHUSDT · Variação Extremo: 50% · Mín: 0,00% · Atual: 2,00% · Máx: 4,00%');
    expect(extremeVariationTooltip('XRPUSDT', undefined)).toBe('XRPUSDT · Variação Extremo: — · Mín: — · Atual: — · Máx: —');
  });
});

describe('spec 0091: coluna na tabela', () => {
  const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));

  it('cabeçalho "Variação Extremo" logo após "Extremo" e antes de "Acumulação", com 12 colunas', () => {
    expect(head).toContain('<th data-key="extremeVariation" class="sortable num" title="Reservatório da variação desde o último extremo (0% = menor variação, 100% = maior variação; reseta em novo extremo Z1/Z8)">Variação Extremo <span class="sort-ind"></span></th>');
    const labels = Array.from(head.matchAll(/<th(?:\s[^>]*)?>([^<]*)/g)).map((m) => m[1].trim());
    expect(labels.indexOf('Variação Extremo')).toBe(labels.indexOf('Extremo') + 1);
    expect(labels.indexOf('Acumulação')).toBe(labels.indexOf('Variação Extremo') + 1);
    expect(head.match(/<th[ >]/g)).toHaveLength(12);
  });

  it('o reservatório do topo foi removido e a fila BTCUSDT continua', () => {
    const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));
    expect(html).not.toContain('btc-reservoir-group');
    expect(toolbar).toContain('class="btc-queue-group"');
    expect(css).not.toMatch(/\.btc-reservoir/);
    expect(renderer).not.toContain('btcReservoir');
  });

  it('renderer: 12 células, colSpan 12, estado atualizado no render e célula atualizada por linha', () => {
    expect(renderer).toContain('td.colSpan = 12;');
    expect(renderer).toContain('Array.from({ length: 12 }');
    expect(renderer).toContain('extremeVariationState = applySnapshotToExtremeVariationMap(extremeVariationState, snap);');
    expect(renderer).toContain('updateExtremeVariationCell(v, row);');
    expect(renderer).toContain("extremeVarWater.className = 'extreme-reservoir-water extreme-reservoir-water--empty';");
    expect(renderer).toContain('void v.extremeVarBox.offsetWidth;');
    expect(renderer).toContain('key !== v.extremeVarShownKey');
  });
});

describe('spec 0091: ordenação', () => {
  const rows = [row({ symbol: 'AAAUSDT' }), row({ symbol: 'BBBUSDT' }), row({ symbol: 'CCCUSDT' }), row({ symbol: 'DDDUSDT' })];
  const fill = { AAAUSDT: 50, BBBUSDT: 10, CCCUSDT: 90, DDDUSDT: null };

  it('a chave fica logo após lastExtreme', () => {
    expect(SORT_KEYS.indexOf('extremeVariation')).toBe(SORT_KEYS.indexOf('lastExtreme') + 1);
    expect(SORT_KEYS.indexOf('sinceExtreme')).toBe(SORT_KEYS.indexOf('extremeVariation') + 1);
  });

  it('crescente e decrescente pelo preenchimento, ausentes no fim', () => {
    expect(sortRows(rows, 'extremeVariation', 'asc', fill).map((r) => r.symbol)).toEqual(['BBBUSDT', 'AAAUSDT', 'CCCUSDT', 'DDDUSDT']);
    expect(sortRows(rows, 'extremeVariation', 'desc', fill).map((r) => r.symbol)).toEqual(['CCCUSDT', 'AAAUSDT', 'BBBUSDT', 'DDDUSDT']);
  });

  it('o renderer passa o mapa de preenchimento ao sortRows', () => {
    expect(renderer).toContain('sortRows(snap.rows, sortKey, sortDir, extremeVariationFillMap(extremeVariationState))');
    const s = run([snap([row({ symbol: 'ETHUSDT', dailyChangePct: 1 })])]);
    expect(extremeVariationFillMap(s)).toEqual({ ETHUSDT: 0 });
  });
});

describe('spec 0091: estilos', () => {
  it('reservatório compacto 14×22 com água azul e linha de superfície', () => {
    expect(css).toMatch(/\.extreme-reservoir \{[^}]*width: 14px;[^}]*height: 22px/);
    const water = css.slice(css.indexOf('.extreme-reservoir-water {'), css.indexOf('}', css.indexOf('.extreme-reservoir-water {')));
    expect(water).toContain('linear-gradient(to top, #1d4ed8, #38bdf8)');
    expect(water).toContain('border-top: 2px solid #93c5fd');
    expect(css).toContain('.extreme-reservoir-water--empty { border-top-color: transparent; }');
    expect(css).toMatch(/\.extreme-reservoir \{[^}]*overflow: visible/);
    expect(css).toMatch(/td\.extreme-var \{ overflow: visible; \}/);
  });

  it('três brilhos neon e reduced motion', () => {
    expect(css).toMatch(/@keyframes extreme-reservoir-flash-high \{[^@]*#4dabff/);
    expect(css).toMatch(/@keyframes extreme-reservoir-flash-low \{[^@]*#ff9f1c/);
    expect(css).toMatch(/@keyframes extreme-reservoir-flash-extreme \{[^@]*#ffffff/);
    const rm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(rm).toContain('.extreme-reservoir--flash-high { animation: none;');
  });
});
