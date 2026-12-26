import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  applySnapshotToZoneVariationMap,
  createZoneVariationMapState,
  zonePositionPct,
  zoneVariationFillMap,
  zoneVariationTooltip,
  type ZoneVariationMapState,
} from '../app/shared/zone-variation-reservoir';
import { getZone } from '../app/zones/zones';
import { SORT_KEYS, sortRows } from '../app/shared/table-sort';
import type { MonitorRow, MonitorSnapshot } from '../app/shared/monitor-types';

// Spec 0093: coluna "Variação Zona" — posição logarítmica do preço dentro da zona atual.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

// Limites logarítmicos de 100 a 100 * 2^8 (cada zona dobra o preço): meio logarítmico exato.
const L = Array.from({ length: 9 }, (_, i) => 100 * 2 ** i);
const mid = (z: number, limits = L) => Math.sqrt(limits[z - 1] * limits[z]);

type R = Partial<MonitorRow> & { symbol: string };
const row = (r: R): MonitorRow => ({ status: 'ok', zone: 4, limits: L, price: mid(4), ...r }) as MonitorRow;
/** Linha com preço e zona coerentes (zona calculada como o monitor faz). */
const at = (symbol: string, price: number, limits = L): MonitorRow => row({ symbol, price, limits, zone: getZone(price, limits) });

let cycle = 0;
function snap(rows: MonitorRow[], opts: { loading?: boolean; timeframe?: string; cycle?: number } = {}): MonitorSnapshot {
  return { timeframe: opts.timeframe ?? '1h', timeframes: ['1h'], candleCount: 200, pollIntervalSeconds: 10, loading: opts.loading ?? false, progress: {} as MonitorSnapshot['progress'], rows, lastCycleAt: opts.cycle ?? ++cycle };
}
const run = (steps: MonitorSnapshot[], start: ZoneVariationMapState = createZoneVariationMapState()) => steps.reduce(applySnapshotToZoneVariationMap, start);

describe('spec 0093: cálculo logarítmico da posição na zona', () => {
  it('0% no fundo, 100% no topo e 50% no meio logarítmico', () => {
    expect(zonePositionPct(L[3], L, 4)).toBeCloseTo(0, 9);
    expect(zonePositionPct(L[4], L, 4)).toBeCloseTo(100, 9);
    expect(zonePositionPct(mid(4), L, 4)).toBeCloseTo(50, 9);
  });

  it('exemplo numérico: fundo 100, topo 110, preço 105 ≈ 51,2%', () => {
    const limits = [100, 110, 121, 133.1, 146.41, 161.051, 177.1561, 194.87171, 214.358881];
    const expected = ((Math.log(105) - Math.log(100)) / (Math.log(110) - Math.log(100))) * 100;
    expect(expected).toBeCloseTo(51.2, 1);
    expect(zonePositionPct(105, limits, 1)).toBeCloseTo(expected, 9);
  });

  it('limita o resultado a [0, 100]', () => {
    expect(zonePositionPct(L[2] / 2, L, 4)).toBe(0);
    expect(zonePositionPct(L[6], L, 4)).toBe(100);
  });

  it('proteções: valores inválidos devolvem null; fundo <= 0 ou topo <= fundo devolvem 0', () => {
    expect(zonePositionPct(undefined, L, 4)).toBeNull();
    expect(zonePositionPct(NaN, L, 4)).toBeNull();
    expect(zonePositionPct(0, L, 4)).toBeNull();
    expect(zonePositionPct(-5, L, 4)).toBeNull();
    expect(zonePositionPct(mid(4), undefined, 4)).toBeNull();
    expect(zonePositionPct(mid(4), L.slice(0, 8), 4)).toBeNull();
    expect(zonePositionPct(mid(4), [...L.slice(0, 8), Infinity], 4)).toBeNull();
    expect(zonePositionPct(mid(4), L, -1)).toBeNull();
    expect(zonePositionPct(mid(4), L, 9)).toBeNull();
    expect(zonePositionPct(mid(4), L, 2.5)).toBeNull();
    expect(zonePositionPct(mid(4), L, undefined)).toBeNull();
    expect(zonePositionPct(5, [-10, -5, 1, 2, 3, 4, 5, 6, 7], 1)).toBe(0);
  });

  it('limite compartilhado: preço exatamente num limite interno é 100% da zona de baixo', () => {
    const z = getZone(L[4], L);
    expect(z).toBe(4);
    expect(zonePositionPct(L[4], L, z)).toBeCloseTo(100, 9);
    const s = run([snap([at('ETHUSDT', mid(4))]), snap([at('ETHUSDT', L[4])])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 4, flash: 'high' });
    expect(s.entries.ETHUSDT.positionPct).toBeCloseTo(100, 9);
  });

  it('zona ausente na linha é calculada com getZone', () => {
    const s = run([snap([row({ symbol: 'ETHUSDT', zone: undefined, price: mid(6) })])]);
    expect(s.entries.ETHUSDT.zone).toBe(6);
    expect(s.entries.ETHUSDT.positionPct).toBeCloseTo(50, 9);
  });
});

describe('spec 0093: contornos', () => {
  it('azul ao atingir 100% em Z1..Z7', () => {
    for (let z = 1; z <= 7; z++) {
      const s = run([snap([at('ETHUSDT', mid(z))]), snap([at('ETHUSDT', L[z])])]);
      expect(s.entries.ETHUSDT.zone).toBe(z);
      expect(s.entries.ETHUSDT.flash).toBe('high');
    }
  });

  it('azul ao subir de zona', () => {
    const s = run([snap([at('ETHUSDT', mid(3))]), snap([at('ETHUSDT', mid(5))])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 5, flash: 'high' });
  });

  it('laranja ao atingir 0% em Z2..Z8', () => {
    const s = run([snap([at('ETHUSDT', mid(4))]), snap([row({ symbol: 'ETHUSDT', zone: 4, price: L[3] })])]);
    expect(s.entries.ETHUSDT.positionPct).toBeCloseTo(0, 9);
    expect(s.entries.ETHUSDT.flash).toBe('low');
  });

  it('laranja ao descer de zona (fundo atingido aparece como 100% da zona de baixo)', () => {
    const s = run([snap([at('ETHUSDT', mid(5))]), snap([at('ETHUSDT', L[4] - 0.001)])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 4, flash: 'low' });
  });

  it('branco bearish em Z8 ao atingir 100%', () => {
    const s = run([snap([at('ETHUSDT', mid(8))]), snap([at('ETHUSDT', L[8])])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 8, flash: 'extreme', extremeKind: 'bearish' });
  });

  it('branco bearish em Z8 com nova máxima das máximas (limits[8] maior)', () => {
    const higher = L.map((v) => v * 1.01);
    const s = run([snap([at('ETHUSDT', mid(8))]), snap([at('ETHUSDT', mid(8, higher), higher)])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 8, flash: 'extreme', extremeKind: 'bearish' });
  });

  it('branco bullish em Z1 ao atingir 0%', () => {
    const s = run([snap([at('ETHUSDT', mid(1))]), snap([at('ETHUSDT', L[0])])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 1, flash: 'extreme', extremeKind: 'bullish' });
    expect(s.entries.ETHUSDT.positionPct).toBeCloseTo(0, 9);
  });

  it('branco bullish em Z1 com nova mínima das mínimas (limits[0] menor)', () => {
    const lower = L.map((v) => v * 0.99);
    const s = run([snap([at('ETHUSDT', mid(1))]), snap([at('ETHUSDT', mid(1, lower), lower)])]);
    expect(s.entries.ETHUSDT).toMatchObject({ zone: 1, flash: 'extreme', extremeKind: 'bullish' });
  });

  it('branco tem prioridade: subir para Z8 e ficar em 100%, descer para Z1 e ficar em 0%', () => {
    const up = run([snap([at('ETHUSDT', mid(6))]), snap([at('ETHUSDT', L[8])])]);
    expect(up.entries.ETHUSDT).toMatchObject({ flash: 'extreme', extremeKind: 'bearish' });
    const down = run([snap([at('ETHUSDT', mid(3))]), snap([at('ETHUSDT', L[0])])]);
    expect(down.entries.ETHUSDT).toMatchObject({ flash: 'extreme', extremeKind: 'bullish' });
  });

  it('extremo antigo saindo da janela não dispara branco por si só', () => {
    const lowerHigh = [...L.slice(0, 8), L[8] * 0.98];
    const s8 = run([snap([at('ETHUSDT', mid(8))]), snap([at('ETHUSDT', mid(8, lowerHigh), lowerHigh)])]);
    expect(s8.entries.ETHUSDT.flash).toBe('none');
    const higherLow = [L[0] * 1.02, ...L.slice(1)];
    const s1 = run([snap([at('ETHUSDT', mid(1))]), snap([at('ETHUSDT', mid(1, higherLow), higherLow)])]);
    expect(s1.entries.ETHUSDT.flash).toBe('none');
  });

  it('mudança de limites que muda a zona conta como subida ou descida', () => {
    const s1 = run([snap([row({ symbol: 'ETHUSDT', zone: 4, price: mid(4) })])]);
    const up = applySnapshotToZoneVariationMap(s1, snap([row({ symbol: 'ETHUSDT', zone: 5, price: mid(5) })]));
    expect(up.entries.ETHUSDT.flash).toBe('high');
    const down = applySnapshotToZoneVariationMap(s1, snap([row({ symbol: 'ETHUSDT', zone: 3, price: mid(3) })]));
    expect(down.entries.ETHUSDT.flash).toBe('low');
  });

  it('sem contorno na carga inicial, na primeira leitura válida e na troca de tempo gráfico', () => {
    const s0 = run([snap([at('ETHUSDT', L[8])])]);
    expect(s0.entries.ETHUSDT.flash).toBe('none');
    const s1 = applySnapshotToZoneVariationMap(s0, snap([at('ETHUSDT', L[8]), at('SOLUSDT', L[0])]));
    expect(s1.entries.SOLUSDT.flash).toBe('none');
    const s2 = applySnapshotToZoneVariationMap(s1, snap([at('ETHUSDT', L[8])], { timeframe: '4h' }));
    expect(s2.timeframe).toBe('4h');
    expect(s2.entries.ETHUSDT.flash).toBe('none');
  });

  it('ignora snapshots em carregamento e repetidos', () => {
    const s0 = run([snap([at('ETHUSDT', mid(4))])]);
    expect(applySnapshotToZoneVariationMap(s0, snap([at('ETHUSDT', L[4])], { loading: true }))).toBe(s0);
    const rep = snap([at('ETHUSDT', L[4])], { cycle: 900 });
    const s1 = applySnapshotToZoneVariationMap(s0, rep);
    expect(s1.entries.ETHUSDT.flash).toBe('high');
    expect(applySnapshotToZoneVariationMap(s1, rep)).toBe(s1);
  });

  it('contorno volta a none na atualização seguinte sem novo evento', () => {
    const s1 = run([snap([at('ETHUSDT', mid(3))]), snap([at('ETHUSDT', mid(5))])]);
    expect(s1.entries.ETHUSDT.flash).toBe('high');
    const s2 = applySnapshotToZoneVariationMap(s1, snap([at('ETHUSDT', mid(5) * 1.01)]));
    expect(s2.entries.ETHUSDT.flash).toBe('none');
    expect(s2.entries.ETHUSDT.extremeKind).toBeUndefined();
  });

  it('linha sem valor preserva a última leitura válida sem contorno e compara com ela depois', () => {
    const s1 = run([snap([at('ETHUSDT', mid(3))])]);
    const s2 = applySnapshotToZoneVariationMap(s1, snap([row({ symbol: 'ETHUSDT', status: 'error' })]));
    expect(s2.entries.ETHUSDT).toMatchObject({ zone: 3, flash: 'none' });
    const s3 = applySnapshotToZoneVariationMap(s2, snap([row({ symbol: 'ETHUSDT', limits: undefined })]));
    expect(s3.entries.ETHUSDT.zone).toBe(3);
    const s4 = applySnapshotToZoneVariationMap(s3, snap([at('ETHUSDT', mid(5))]));
    expect(s4.entries.ETHUSDT.flash).toBe('high');
    const s5 = run([snap([row({ symbol: 'XRPUSDT', zone: -1 })])]);
    expect(s5.entries.XRPUSDT).toBeUndefined();
  });

  it('paridades independentes, incluindo BTCUSDT', () => {
    const s = run([
      snap([at('BTCUSDT', mid(8)), at('ETHUSDT', mid(3)), at('SOLUSDT', mid(5))]),
      snap([at('BTCUSDT', L[8]), at('ETHUSDT', mid(4)), at('SOLUSDT', mid(4))]),
    ]);
    expect(s.entries.BTCUSDT).toMatchObject({ flash: 'extreme', extremeKind: 'bearish' });
    expect(s.entries.ETHUSDT.flash).toBe('high');
    expect(s.entries.SOLUSDT.flash).toBe('low');
  });
});

describe('spec 0093: tooltip', () => {
  it('formato base com zona, fundo, atual e topo', () => {
    const limits = [3000, 3050, 3100, 3210.5, 3310.8, 3400, 3500, 3600, 3700];
    const s = run([snap([row({ symbol: 'ETHUSDT', zone: 4, limits, price: 3262.1 })])]);
    expect(zoneVariationTooltip('ETHUSDT', s.entries.ETHUSDT)).toBe('ETHUSDT · Variação Zona: 52% · Z4 · Fundo: 3.210,50 · Atual: 3.262,10 · Topo: 3.310,80');
    expect(zoneVariationTooltip('XRPUSDT', undefined)).toBe('XRPUSDT · Variação Zona: —');
  });

  it('indicações de evento', () => {
    const bear = run([snap([at('BTCUSDT', mid(8))]), snap([at('BTCUSDT', L[8])])]);
    expect(zoneVariationTooltip('BTCUSDT', bear.entries.BTCUSDT)).toContain(' · Nova máxima das máximas (bearish)');
    const bull = run([snap([at('BTCUSDT', mid(1))]), snap([at('BTCUSDT', L[0])])]);
    expect(zoneVariationTooltip('BTCUSDT', bull.entries.BTCUSDT)).toContain(' · Nova mínima das mínimas (bullish)');
    const hi = run([snap([at('BTCUSDT', mid(3))]), snap([at('BTCUSDT', mid(4))])]);
    expect(zoneVariationTooltip('BTCUSDT', hi.entries.BTCUSDT)).toContain(' · Topo da zona atingido');
    const lo = run([snap([at('BTCUSDT', mid(4))]), snap([at('BTCUSDT', mid(3))])]);
    expect(zoneVariationTooltip('BTCUSDT', lo.entries.BTCUSDT)).toContain(' · Fundo da zona atingido');
  });
});

describe('spec 0093: coluna na tabela', () => {
  const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));

  it('cabeçalho "Variação Zona" logo após "Extremo" e antes de "Acumulação", com 12 colunas', () => {
    expect(head).toContain('<th data-key="zoneVariation" class="sortable num" title="Posição do preço dentro da zona atual (0% = fundo da zona, 100% = topo da zona)">Variação Zona <span class="sort-ind"></span></th>');
    const labels = Array.from(head.matchAll(/<th(?:\s[^>]*)?>([^<]*)/g)).map((m) => m[1].trim());
    expect(labels.indexOf('Variação Zona')).toBe(labels.indexOf('Extremo') + 1);
    expect(labels.indexOf('Acumulação')).toBe(labels.indexOf('Variação Zona') + 1);
    expect(head.match(/<th[ >]/g)).toHaveLength(12);
    expect(html).not.toContain('Variação Extremo');
    expect(html).not.toContain('extremeVariation');
  });

  it('renderer: 12 células, colSpan 12, estado atualizado no render e célula atualizada por linha', () => {
    expect(renderer).toContain('td.colSpan = 12;');
    expect(renderer).toContain('Array.from({ length: 12 }');
    expect(renderer).toContain('zoneVariationState = applySnapshotToZoneVariationMap(zoneVariationState, snap);');
    expect(renderer).toContain('updateZoneVariationCell(v, row);');
    expect(renderer).toContain("zoneVarWater.className = 'extreme-reservoir-water extreme-reservoir-water--empty';");
    expect(renderer).toContain('void v.zoneVarBox.offsetWidth;');
    expect(renderer).toContain('key !== v.zoneVarShownKey');
    expect(renderer).toContain("const entry = row.status === 'ok' ? zoneVariationState.entries[row.symbol] : undefined;");
    expect(renderer).not.toContain('extreme-variation-reservoir');
    expect(renderer).not.toContain('Variação Extremo');
  });
});

describe('spec 0093: ordenação', () => {
  const rows = [row({ symbol: 'AAAUSDT' }), row({ symbol: 'BBBUSDT' }), row({ symbol: 'CCCUSDT' }), row({ symbol: 'DDDUSDT' })];
  const fill = { AAAUSDT: 50, BBBUSDT: 10, CCCUSDT: 90, DDDUSDT: null };

  it('a chave fica logo após lastExtreme', () => {
    expect(SORT_KEYS.indexOf('zoneVariation')).toBe(SORT_KEYS.indexOf('lastExtreme') + 1);
    expect(SORT_KEYS.indexOf('sinceExtreme')).toBe(SORT_KEYS.indexOf('zoneVariation') + 1);
    expect(SORT_KEYS).not.toContain('extremeVariation');
  });

  it('crescente e decrescente pela posição na zona, ausentes no fim', () => {
    expect(sortRows(rows, 'zoneVariation', 'asc', fill).map((r) => r.symbol)).toEqual(['BBBUSDT', 'AAAUSDT', 'CCCUSDT', 'DDDUSDT']);
    expect(sortRows(rows, 'zoneVariation', 'desc', fill).map((r) => r.symbol)).toEqual(['CCCUSDT', 'AAAUSDT', 'BBBUSDT', 'DDDUSDT']);
  });

  it('o renderer passa o mapa de posições ao sortRows', () => {
    expect(renderer).toContain('sortRows(snap.rows, sortKey, sortDir, zoneVariationFillMap(zoneVariationState))');
    const s = run([snap([at('ETHUSDT', mid(4))])]);
    expect(zoneVariationFillMap(s).ETHUSDT).toBeCloseTo(50, 9);
  });
});

describe('spec 0093: estilos', () => {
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
