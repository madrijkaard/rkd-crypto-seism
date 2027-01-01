import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { hasMarketCaps, marketCapOf, sortByMarketCap } from '../app/shared/market-cap-sort';
import { filterRows } from '../app/shared/table-filter';
import { filterRepeatedZones, filterSequentialZones } from '../app/shared/repeated-zones';
import { sortRows } from '../app/shared/table-sort';
import type { MonitorRow } from '../app/shared/monitor-types';

const row = (symbol: string, over: Partial<MonitorRow> = {}): MonitorRow => ({ symbol, status: 'ok', zone: 3, dailyChangePct: 1, path: [3], ...over });
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

// Ordem de entrada = ordem do arquivo de configuração.
const rows = [row('AAAUSDT'), row('SOLUSDT'), row('BTCUSDT'), row('ZZZUSDT'), row('ETHUSDT'), row('BBBUSDT')];
const caps = { BTCUSDT: 889e9, ETHUSDT: 168e9, SOLUSDT: 70e9 };

describe('ordenação por marketcap', () => {
  it('ordena do maior para o menor marketcap', () => {
    expect(syms(sortByMarketCap(rows, caps)).slice(0, 3)).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
  });
  it('linhas sem marketcap vão para o fim, na ordem em que estavam', () => {
    expect(syms(sortByMarketCap(rows, caps))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AAAUSDT', 'ZZZUSDT', 'BBBUSDT']);
  });
  it('marketcap zero, negativo ou NaN conta como sem valor', () => {
    expect(syms(sortByMarketCap(rows, { BTCUSDT: 0, ETHUSDT: -1, SOLUSDT: NaN, ZZZUSDT: 5 }))).toEqual(['ZZZUSDT', 'AAAUSDT', 'SOLUSDT', 'BTCUSDT', 'ETHUSDT', 'BBBUSDT']);
  });
  it('empates mantêm a ordem em que estavam', () => {
    expect(syms(sortByMarketCap(rows, { SOLUSDT: 10, ETHUSDT: 10, BTCUSDT: 10 }))).toEqual(['SOLUSDT', 'BTCUSDT', 'ETHUSDT', 'AAAUSDT', 'ZZZUSDT', 'BBBUSDT']);
  });
  it('sem nenhum marketcap (busca falhou) devolve a ordem original', () => {
    expect(syms(sortByMarketCap(rows, {}))).toEqual(syms(rows));
  });
  it('não altera a lista original', () => {
    const copy = syms(rows);
    sortByMarketCap(rows, caps);
    expect(syms(rows)).toEqual(copy);
  });
  it('não confunde nomes herdados do objeto com marketcap', () => {
    expect(marketCapOf({}, 'constructor')).toBeUndefined();
    expect(marketCapOf({}, 'toString')).toBeUndefined();
  });
  it('hasMarketCaps', () => {
    expect(hasMarketCaps({})).toBe(false);
    expect(hasMarketCaps({ BTCUSDT: 0 })).toBe(false);
    expect(hasMarketCaps(caps)).toBe(true);
  });
});

describe('integração com ordenação por coluna e filtros', () => {
  const zoned = [
    row('AAAUSDT', { path: [2, 3, 2, 3, 2, 3, 2, 3, 2, 3] }), // repetidas 5x
    row('SOLUSDT', { path: [1, 3, 5] }), // sequencial (5 zonas)
    row('BTCUSDT', { path: [2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 7] }), // repetidas 5x e sequencial (3 -> 7)
    row('ETHUSDT', { path: [4, 4, 4] }),
    row('ZZZUSDT', { path: [8, 4] }), // sequencial (5 zonas), sem marketcap
  ];
  const capsZ = { BTCUSDT: 889e9, ETHUSDT: 168e9, SOLUSDT: 70e9, AAAUSDT: 1e6 };

  it('o filtro de texto aplicado depois da ordem por marketcap preserva a ordem', () => {
    const ordered = sortByMarketCap(zoned, capsZ);
    expect(syms(filterRows(ordered, 'usdt'))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AAAUSDT', 'ZZZUSDT']);
    expect(syms(filterRows(ordered, 'T'))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AAAUSDT', 'ZZZUSDT']);
    expect(syms(filterRows(ordered, 'eth'))).toEqual(['ETHUSDT']);
  });
  it('"Zonas Repetidas 5x" sobre a ordem por marketcap', () => {
    const ordered = sortByMarketCap(zoned, capsZ);
    expect(syms(filterRepeatedZones(ordered, true))).toEqual(['BTCUSDT', 'AAAUSDT']);
  });
  it('"5 Zonas Sequenciais" sobre a ordem por marketcap, com a sem marketcap no fim', () => {
    const ordered = sortByMarketCap(zoned, capsZ);
    expect(syms(filterSequentialZones(ordered, true))).toEqual(['BTCUSDT', 'SOLUSDT', 'ZZZUSDT']);
  });
  it('os dois checkboxes juntos (interseção) mantêm a ordem por marketcap', () => {
    const ordered = sortByMarketCap(zoned, capsZ);
    const both = filterSequentialZones(filterRepeatedZones(ordered, true), true);
    expect(syms(both)).toEqual(['BTCUSDT']);
  });
  it('a ordenação por outra coluna continua funcionando e independe do marketcap', () => {
    expect(syms(sortRows(rows, 'symbol', 'asc'))).toEqual(['AAAUSDT', 'BBBUSDT', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'ZZZUSDT']);
  });
});

describe('tela (HTML)', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'static', 'index.html'), 'utf8');
  it('tem o botão de início com ícone de casa na linha dos filtros', () => {
    const start = html.indexOf('<button id="marketcap-sort"');
    const button = html.slice(start, html.indexOf('</button>', start));
    expect(button).toContain('aria-label="Início — ordem por marketcap.');
    expect(button).toContain('<svg');
    expect(button).not.toContain('Ordem por marketcap');
  });
  it('não ganhou coluna de marketcap: as 12 colunas da tabela (com "#" da spec 0042)', () => {
    const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));
    expect(head.match(/<th[ >]/g)).toHaveLength(12);
    expect(head).not.toMatch(/marketcap/i);
  });
});
