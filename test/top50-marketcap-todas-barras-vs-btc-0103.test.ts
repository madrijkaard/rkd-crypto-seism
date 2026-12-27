import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  topVsBtcEntries,
  computeVsBtcYAxis,
  formatVsBtcBarPct,
  formatVsBtcAxisTick,
  vsBtcChartEmptyMessage,
  vsBtcChartMeta,
} from '../app/shared/vs-btc-bar-chart';
import type { MonitorRow } from '../app/shared/monitor-types';
import type { MarketCaps } from '../app/shared/market-cap-sort';

// Spec 0103: modal "Top 50 Marketcap vs BTC" exibe todas as 50 barras (positivas, zero e negativas), ordenadas por vs BTC decrescente.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, btcChangePct: number | undefined, over: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol, status: 'ok', btcChangePct, btcChangeSource: 'pair', ...over }) as MonitorRow;

const pad = (i: number) => String(i).padStart(2, '0');

/**
 * BTC (referência, maior marketcap, #1) + 59 altcoins M01..M59 em ordem decrescente de marketcap.
 * vs BTC: 7 positivas (M01..M07), M08 zero e as demais negativas, ficando mais negativas conforme o índice cresce.
 */
function fixture(): { rows: MonitorRow[]; caps: MarketCaps } {
  const rows: MonitorRow[] = [row('BTCUSDT', 0, { btcChangeSource: 'reference' })];
  const caps: MarketCaps = { BTCUSDT: 1_000_000_000_000 };
  for (let i = 1; i <= 59; i++) {
    const pct = i <= 7 ? 8 - i : i === 8 ? 0 : -(i - 8) / 4;
    rows.push(row('M' + pad(i) + 'USDT', pct, { lastExtreme: i % 2 ? 'top' : 'bottom' }));
    caps['M' + pad(i) + 'USDT'] = 900_000_000_000 - i * 1_000_000_000;
  }
  return { rows, caps };
}

const rule = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('spec 0103: todas as 50 barras das Top 50 por marketcap', () => {
  it('devolve exatamente 50 barras quando há pelo menos 50 criptos além da referência, mesmo com o BTC em #1', () => {
    const { rows, caps } = fixture();
    const { entries, universeCount } = topVsBtcEntries(rows, caps);
    expect(entries).toHaveLength(50);
    expect(universeCount).toBe(50);
    expect(entries.map((e) => e.symbol)).not.toContain('BTCUSDT');
  });

  it('inclui valores positivos, zero e negativos, em ordem estritamente decrescente de vs BTC', () => {
    const { rows, caps } = fixture();
    const { entries, positiveCount } = topVsBtcEntries(rows, caps);
    expect(entries.some((e) => e.pct > 0)).toBe(true);
    expect(entries.some((e) => e.pct === 0)).toBe(true);
    expect(entries.some((e) => e.pct < 0)).toBe(true);
    expect(positiveCount).toBe(7);
    for (let i = 1; i < entries.length; i++) expect(entries[i - 1].pct).toBeGreaterThan(entries[i].pct);
    expect(entries[0].symbol).toBe('M01USDT');
    expect(entries[7].symbol).toBe('M08USDT');
    expect(entries[7].pct).toBe(0);
    expect(entries[49].symbol).toBe('M50USDT');
    expect(entries[49].pct).toBeLessThan(0);
  });

  it('exclui criptos a partir da posição #52 por marketcap (contando o BTC), mesmo com vs BTC muito alto', () => {
    const { rows, caps } = fixture();
    const boosted = rows.map((r) => (r.symbol === 'M51USDT' || r.symbol === 'M58USDT' ? { ...r, btcChangePct: 99 } : r));
    const syms = topVsBtcEntries(boosted, caps).entries.map((e) => e.symbol);
    expect(syms).toHaveLength(50);
    expect(syms).toContain('M50USDT');
    expect(syms).not.toContain('M51USDT');
    expect(syms).not.toContain('M58USDT');
  });

  it('mantém a posição original de marketcap (Mcap #N) e o último extremo, inclusive em barras negativas', () => {
    const { rows, caps } = fixture();
    const { entries } = topVsBtcEntries(rows, caps);
    const m01 = entries.find((e) => e.symbol === 'M01USDT')!;
    const m50 = entries.find((e) => e.symbol === 'M50USDT')!;
    expect(m01.marketCapRank).toBe(2);
    expect(m50.marketCapRank).toBe(51);
    expect(m50.pct).toBeLessThan(0);
    expect(m50.lastExtreme).toBe('bottom');
  });

  it('ignora linhas não ok e valores ausentes ou não finitos, mas não zero nem negativos', () => {
    const rows = [
      row('BTCUSDT', 0, { btcChangeSource: 'reference' }),
      row('AAAUSDT', -1),
      row('BBBUSDT', 0),
      row('CCCUSDT', undefined),
      row('DDDUSDT', Number.NaN),
      row('EEEUSDT', -4, { status: 'error' }),
      row('FFFUSDT', 2),
    ];
    expect(topVsBtcEntries(rows).entries.map((e) => e.symbol)).toEqual(['FFFUSDT', 'BBBUSDT', 'AAAUSDT']);
  });

  it('desempata valores iguais por marketcap decrescente e depois symbol crescente', () => {
    const rows = [row('ZZZUSDT', -2), row('AAAUSDT', -2), row('MMMUSDT', -2), row('BBBUSDT', 1)];
    const caps = { ZZZUSDT: 10, AAAUSDT: 10, MMMUSDT: 500 };
    expect(topVsBtcEntries(rows, caps).entries.map((e) => e.symbol)).toEqual(['BBBUSDT', 'MMMUSDT', 'AAAUSDT', 'ZZZUSDT']);
  });

  it('não altera as linhas recebidas', () => {
    const { rows, caps } = fixture();
    const copy = JSON.stringify(rows);
    topVsBtcEntries(rows, caps);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0103: eixo Y cruzando o 0%', () => {
  const ascending = (ticks: number[]) => {
    for (let i = 1; i < ticks.length; i++) expect(ticks[i]).toBeGreaterThan(ticks[i - 1]);
  };

  it('valores positivos e negativos: inclui 0, yMin < min, yMax > max e 4 a 8 marcações', () => {
    for (const [min, max] of [[-3, 7.67], [-7.67, 3], [-0.5, 0.5], [-10, 0.1], [-0.1, 10], [-50, 50], [-1, 1], [-12.4, 7.67]]) {
      const { yMin, yMax, ticks } = computeVsBtcYAxis(min, max);
      expect(yMin).toBeLessThan(min);
      expect(yMax).toBeGreaterThan(max);
      expect(ticks).toContain(0);
      expect(ticks[0]).toBe(yMin);
      expect(ticks[ticks.length - 1]).toBe(yMax);
      expect(ticks.length).toBeGreaterThanOrEqual(4);
      expect(ticks.length).toBeLessThanOrEqual(8);
      ascending(ticks);
      const step = ticks[1] - ticks[0];
      for (let i = 2; i < ticks.length; i++) expect(ticks[i] - ticks[i - 1]).toBeCloseTo(step, 9);
    }
  });

  it('somente positivos: yMin = 0 e yMax > max (igual à spec 0100)', () => {
    const a = computeVsBtcYAxis(0, 7.67);
    expect(a.yMin).toBe(0);
    expect(a.yMax).toBeGreaterThan(7.67);
    expect(a.ticks[0]).toBe(0);
    expect(a).toEqual(computeVsBtcYAxis(7.67));
  });

  it('somente negativos: yMax = 0 e yMin < min', () => {
    for (const min of [-0.3, -5, -12, -0.02, -80]) {
      const { yMin, yMax, ticks } = computeVsBtcYAxis(min, 0);
      expect(yMax).toBe(0);
      expect(yMin).toBeLessThan(min);
      expect(ticks).toContain(0);
      expect(ticks[0]).toBe(yMin);
      expect(ticks[ticks.length - 1]).toBe(0);
      expect(ticks.length).toBeGreaterThanOrEqual(4);
      expect(ticks.length).toBeLessThanOrEqual(6);
      ascending(ticks);
    }
  });

  it('todos zero ou inválidos: escala padrão de 0 a 1', () => {
    const expected = { yMin: 0, yMax: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
    expect(computeVsBtcYAxis(0, 0)).toEqual(expected);
    expect(computeVsBtcYAxis(Number.NaN, Number.NaN)).toEqual(expected);
  });

  it('formata percentuais negativos, zero e positivos sem "-0.00%"', () => {
    expect(formatVsBtcBarPct(-1.3)).toBe('-1.30%');
    expect(formatVsBtcBarPct(-1.304, true)).toBe('-1.30%*');
    expect(formatVsBtcBarPct(0)).toBe('0.00%');
    expect(formatVsBtcBarPct(-0.001)).toBe('0.00%');
    expect(formatVsBtcBarPct(-0)).toBe('0.00%');
    expect(formatVsBtcBarPct(2.5)).toBe('+2.50%');
  });

  it('formata marcações negativas, zero e positivas do eixo Y', () => {
    expect(formatVsBtcAxisTick(-4)).toBe('-4%');
    expect(formatVsBtcAxisTick(-2.5)).toBe('-2.5%');
    expect(formatVsBtcAxisTick(-0)).toBe('0%');
    expect(formatVsBtcAxisTick(0)).toBe('0%');
    expect(formatVsBtcAxisTick(2)).toBe('2%');
  });
});

describe('spec 0103: subtítulo e estado vazio', () => {
  it('subtítulo informa quantas maiores por marketcap e quantas acima do BTC', () => {
    expect(vsBtcChartMeta(50, 7, '15m')).toBe('50 maiores por marketcap · 7 acima do BTC · 15m');
    expect(vsBtcChartMeta(50, 7, '')).toBe('50 maiores por marketcap · 7 acima do BTC');
    expect(vsBtcChartMeta(0, 0, '15m')).toBe('0 maiores por marketcap · 0 acima do BTC · 15m');
  });

  it('estado vazio', () => {
    expect(vsBtcChartEmptyMessage(true)).toBe('Carregando…');
    expect(vsBtcChartEmptyMessage(false)).toBe('Nenhuma cripto com variação vs BTC disponível no momento');
  });
});

describe('spec 0103: barras negativas no CSS e no renderer', () => {
  it('posiciona .vs-btc-bar de forma absoluta dentro da coluna', () => {
    const bar = rule('.vs-btc-bar');
    expect(bar).toContain('position: absolute');
    expect(bar).toContain('left: 50%');
    expect(bar).toContain('transform: translateX(-50%)');
  });

  it('define .vs-btc-bar--neg com cantos inferiores arredondados e rótulo abaixo da barra', () => {
    expect(rule('.vs-btc-bar--neg')).toContain('border-radius: 0 0 4px 4px');
    const v = rule('.vs-btc-bar--neg .vs-btc-value');
    expect(v).toContain('top: 100%');
    expect(v).toContain('bottom: auto');
    expect(v).toContain('translate(-50%, 4px)');
  });

  it('mantém as cores por extremo da spec 0101', () => {
    expect(rule('.vs-btc-bar--top')).toContain('#2563eb');
    expect(rule('.vs-btc-bar--bottom')).toContain('#ff9f1c');
  });

  it('reserva margem inferior quando há barras negativas e destaca a linha do 0%', () => {
    expect(rule('.vs-btc-chart--neg .vs-btc-plot')).toContain('margin-bottom: 22px');
    expect(rule('.vs-btc-chart--neg .vs-btc-yaxis')).toContain('margin-bottom: 22px');
    expect(rule('.vs-btc-plot')).toContain('margin-top: 22px');
    expect(rule('.vs-btc-yaxis')).toContain('margin-top: 22px');
    expect(rule('.vs-btc-grid.zero')).toMatch(/border-top:\s*1px solid/);
  });

  it('renderer calcula a escala a partir do mínimo e do máximo e posiciona bottom/height a partir do zero', () => {
    const start = renderer.indexOf('function renderVsBtcChart(');
    const body = renderer.slice(start, renderer.indexOf('function openVsBtcChart(', start));
    expect(body).toContain('Math.min(m, e.pct), 0)');
    expect(body).toContain('computeVsBtcYAxis(minPct, maxPct)');
    expect(body).toContain('const span = rawSpan > 0 ? rawSpan : 1');
    expect(body).toContain('const zeroPct = ((0 - axis.yMin) / span) * 100');
    expect(body).toContain('((t - axis.yMin) / span) * 100');
    expect(body).toContain("'vs-btc-grid zero'");
    expect(body).toContain('(Math.abs(e.pct) / span) * 100');
    expect(body).toContain('negative ? zeroPct - barHeightPct : zeroPct');
    expect(body).toContain('v.bar.style.bottom = bottom');
    expect(body).toContain("' vs-btc-bar--neg'");
    expect(body).toContain("classList.toggle('vs-btc-chart--neg', hasNegative)");
    expect(body).toContain('vsBtcBarExtremeClass(e.lastExtreme)');
  });
});
