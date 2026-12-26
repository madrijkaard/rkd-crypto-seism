import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { marketWeather, weatherLevel, weatherTooltip } from '../app/shared/market-weather';
import { WEATHER_ICONS } from '../app/shared/market-weather-icons';
import { filterRows } from '../app/shared/table-filter';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const row = (symbol: string, dailyChangePct: number | undefined, status: RowStatus = 'ok'): MonitorRow => ({ symbol, status, dailyChangePct });

/** Monta linhas com "positive" verdes e o restante negativas, total "total". */
function rowsWith(positive: number, total: number): MonitorRow[] {
  return Array.from({ length: total }, (_, i) => row('S' + i, i < positive ? 1.5 : -1.5));
}
const levelOf = (positive: number, total: number) => marketWeather(rowsWith(positive, total)).level;

describe('faixas do tempo do mercado (fronteiras)', () => {
  it('níveis pelas fronteiras exatas', () => {
    expect(weatherLevel(100)).toBe(1);
    expect(weatherLevel(80.01)).toBe(1);
    expect(weatherLevel(80)).toBe(2);
    expect(weatherLevel(60.01)).toBe(2);
    expect(weatherLevel(60)).toBe(3);
    expect(weatherLevel(40.01)).toBe(3);
    expect(weatherLevel(40)).toBe(4);
    expect(weatherLevel(20.01)).toBe(4);
    expect(weatherLevel(20)).toBe(5);
    expect(weatherLevel(0)).toBe(5);
  });
  it('com linhas reais: 100, 80,01, 80, 60,01, 60, 40,01, 40, 20,01, 20 e 0', () => {
    expect(levelOf(100, 100)).toBe(1);
    expect(levelOf(8001, 10000)).toBe(1);
    expect(levelOf(80, 100)).toBe(2);
    expect(levelOf(6001, 10000)).toBe(2);
    expect(levelOf(60, 100)).toBe(3);
    expect(levelOf(4001, 10000)).toBe(3);
    expect(levelOf(40, 100)).toBe(4);
    expect(levelOf(2001, 10000)).toBe(4);
    expect(levelOf(20, 100)).toBe(5);
    expect(levelOf(0, 100)).toBe(5);
  });
  it('contagem, percentual e nome', () => {
    const w = marketWeather(rowsWith(85, 100));
    expect(w).toEqual({ level: 1, label: 'Sol radiante sem nuvens', positive: 85, total: 100, percent: 85 });
    expect(marketWeather(rowsWith(50, 100)).label).toBe('Só nuvens brancas, sem sol');
    expect(marketWeather(rowsWith(10, 100)).label).toBe('Nuvens carregadas, chuva com raios');
  });
});

describe('base do cálculo', () => {
  it('variação zero e negativa não contam como verde', () => {
    const w = marketWeather([row('A', 0), row('B', -0), row('C', -2), row('D', 0.01)]);
    expect(w.positive).toBe(1);
    expect(w.total).toBe(4);
    expect(w.percent).toBe(25);
  });
  it('linhas com erro, indisponíveis, carregando ou sem variação válida são excluídas', () => {
    const w = marketWeather([
      row('A', 3),
      row('B', -3),
      row('C', 5, 'error'),
      row('D', 5, 'unavailable'),
      row('E', 5, 'loading'),
      row('F', undefined),
      row('G', NaN),
      row('H', Infinity),
    ]);
    expect(w.total).toBe(2);
    expect(w.positive).toBe(1);
    expect(w.percent).toBe(50);
  });
  it('base vazia: nível neutro 0 e dica "Calculando…"', () => {
    for (const rows of [[], [row('A', 2, 'loading')], [row('B', undefined)]]) {
      const w = marketWeather(rows);
      expect(w).toEqual({ level: 0, label: '', positive: 0, total: 0, percent: undefined });
      expect(weatherTooltip(w)).toBe('Calculando…');
    }
  });
  it('não depende dos filtros: usa as linhas completas do snapshot', () => {
    const rows = [row('BTCUSDT', 1), row('ETHUSDT', -1), row('SOLUSDT', -1), row('ADAUSDT', -1)];
    const before = marketWeather(rows);
    const filtered = filterRows(rows, 'BTC');
    expect(filtered).toHaveLength(1);
    // O renderer chama marketWeather(snap.rows); filtrar uma cópia não muda o resultado.
    expect(marketWeather(rows)).toEqual(before);
    expect(before).toMatchObject({ level: 4, positive: 1, total: 4, percent: 25 });
  });
});

describe('dica e ícones', () => {
  it('dica com nome, percentual e contagem', () => {
    const rows = [...rowsWith(115, 136)];
    expect(weatherTooltip(marketWeather(rows))).toBe('Sol radiante sem nuvens · 85% positivas (115 de 136)');
  });
  it('há um SVG para cada situação, sem opacidade', () => {
    for (const l of [1, 2, 3, 4, 5] as const) {
      expect(WEATHER_ICONS[l]).toMatch(/^<svg /);
      expect(WEATHER_ICONS[l]).not.toMatch(/opacity/);
    }
    expect(new Set(Object.values(WEATHER_ICONS)).size).toBe(5);
  });
});

describe('tela (HTML)', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'static', 'index.html'), 'utf8');
  it('o contêiner do ícone existe no fim da linha de status, depois de Resistência (spec 0041)', () => {
    expect(html).toContain('id="market-weather"');
    expect(html).toContain('id="market-weather-icon"');
    const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));
    const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
    expect(toolbar).not.toContain('id="market-weather"');
    expect(status).toContain('id="market-weather"');
    expect(status.indexOf('id="market-weather"')).toBeGreaterThan(status.indexOf('id="market-resistance"'));
    expect(status.indexOf('id="market-weather"')).toBeGreaterThan(status.indexOf('id="market-overbought"'));
    expect(toolbar).not.toContain('<div class="progress">');
    const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));
    expect(filter).not.toContain('id="market-weather"');
  });
  it('a barra de carregamento existe no fim da linha dos filtros', () => {
    const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));
    expect(filter).toContain('<div class="progress">');
    expect(filter.indexOf('<div class="progress">')).toBeGreaterThan(filter.indexOf('id="marketcap-sort"'));
  });
});
