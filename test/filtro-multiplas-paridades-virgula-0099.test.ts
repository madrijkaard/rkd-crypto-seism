import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { filterRows, normalizeFilter, parseFilterTerms } from '../app/shared/table-filter';
import type { MonitorRow } from '../app/shared/monitor-types';

const ok = (symbol: string): MonitorRow => ({ symbol, status: 'ok', dailyChangePct: 1, zone: 3, lastExtreme: 'top', sinceExtremePct: 10, path: [3] });

// Ordem simulando marketcap decrescente.
const rows: MonitorRow[] = [
  ok('BTCUSDT'),
  ok('ETHUSDT'),
  ok('BNBUSDT'),
  ok('SOLUSDT'),
  { symbol: 'XRPUSDT', status: 'unavailable' },
  ok('ADAUSDT'),
  ok('DOGEUSDT'),
];
const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);

const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');

describe('spec 0099: parseFilterTerms', () => {
  it('separa múltiplas paridades por vírgula sem espaços', () => {
    expect(parseFilterTerms('btc,eth,sol')).toEqual(['BTC', 'ETH', 'SOL']);
  });

  it('remove espaços variados ao redor de cada termo', () => {
    expect(parseFilterTerms(' btc , eth ,  sol ')).toEqual(['BTC', 'ETH', 'SOL']);
  });

  it('descarta vírgula final durante a digitação e vírgulas extras', () => {
    expect(parseFilterTerms('btc, ')).toEqual(['BTC']);
    expect(parseFilterTerms(',btc,,eth,')).toEqual(['BTC', 'ETH']);
  });

  it('texto apenas com vírgulas e espaços devolve lista vazia', () => {
    expect(parseFilterTerms(', , ')).toEqual([]);
    expect(parseFilterTerms(',')).toEqual([]);
    expect(parseFilterTerms('')).toEqual([]);
    expect(parseFilterTerms('   ')).toEqual([]);
    expect(parseFilterTerms(undefined)).toEqual([]);
    expect(parseFilterTerms(null)).toEqual([]);
  });

  it('espaço sem vírgula não separa termos', () => {
    expect(parseFilterTerms('btc eth')).toEqual(['BTC ETH']);
  });

  it('remove termos duplicados preservando a ordem', () => {
    expect(parseFilterTerms('sol, btc, SOL, BTC')).toEqual(['SOL', 'BTC']);
  });

  it('mantém normalizeFilter com o comportamento original', () => {
    expect(normalizeFilter('  sol ')).toBe('SOL');
    expect(normalizeFilter('btc, eth')).toBe('BTC, ETH');
    expect(normalizeFilter(undefined)).toBe('');
  });
});

describe('spec 0099: filterRows com múltiplas paridades', () => {
  it('retorna as paridades que contêm qualquer um dos termos, na ordem recebida', () => {
    expect(syms(filterRows(rows, 'btc,eth,sol'))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
    expect(syms(filterRows(rows, ' btc , eth ,  sol '))).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
  });

  it('busca parcial sem diferenciar maiúsculas', () => {
    expect(syms(filterRows(rows, 'bt, et'))).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(syms(filterRows(rows, 'BT, Et'))).toEqual(['BTCUSDT', 'ETHUSDT']);
  });

  it('vírgula final e vírgulas extras não alteram o resultado', () => {
    expect(syms(filterRows(rows, 'btc, '))).toEqual(['BTCUSDT']);
    expect(syms(filterRows(rows, ',btc,,eth,'))).toEqual(['BTCUSDT', 'ETHUSDT']);
  });

  it('apenas vírgulas e espaços devolve todas as linhas', () => {
    expect(syms(filterRows(rows, ', , '))).toEqual(syms(rows));
    expect(syms(filterRows(rows, ','))).toEqual(syms(rows));
  });

  it('espaço sem vírgula não separa paridades', () => {
    expect(syms(filterRows(rows, 'btc eth'))).toEqual([]);
  });

  it('termos sobrepostos não duplicam linhas', () => {
    expect(syms(filterRows(rows, 'btc, btcusdt'))).toEqual(['BTCUSDT']);
    expect(syms(filterRows(rows, 'usdt, btc, eth'))).toEqual(syms(rows));
  });

  it('preserva a ordem recebida (ex.: marketcap) independentemente da ordem dos termos', () => {
    expect(syms(filterRows(rows, 'doge, sol, eth'))).toEqual(['ETHUSDT', 'SOLUSDT', 'DOGEUSDT']);
    const reversed = [...rows].reverse();
    expect(syms(filterRows(reversed, 'doge, sol, eth'))).toEqual(['DOGEUSDT', 'SOLUSDT', 'ETHUSDT']);
  });

  it('compatível com a busca de um único termo', () => {
    expect(syms(filterRows(rows, 'sol'))).toEqual(['SOLUSDT']);
    expect(syms(filterRows(rows, '  btc  '))).toEqual(['BTCUSDT']);
    expect(syms(filterRows(rows, ''))).toEqual(syms(rows));
    expect(syms(filterRows(rows, undefined))).toEqual(syms(rows));
    expect(syms(filterRows(rows, 'zzz'))).toEqual([]);
  });

  it('paridades indisponíveis também são encontradas por múltiplos termos', () => {
    expect(syms(filterRows(rows, 'xrp, ada'))).toEqual(['XRPUSDT', 'ADAUSDT']);
  });

  it('não altera a lista original', () => {
    const copy = syms(rows);
    const out = filterRows(rows, ', , ');
    expect(out).not.toBe(rows);
    filterRows(rows, 'btc, eth');
    expect(syms(rows)).toEqual(copy);
  });
});

describe('spec 0099: integração na tela principal', () => {
  const renderer = read('app/renderer/renderer.ts');
  const html = read('static/index.html');

  it('renderer considera o filtro de texto ativo somente com ao menos um termo válido', () => {
    expect(renderer).toContain("import { filterRows, parseFilterTerms } from '../shared/table-filter.js';");
    expect(renderer).toContain("const filterActive = parseFilterTerms(filterQuery).length > 0 || overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;");
    expect(renderer).not.toContain("normalizeFilter(filterQuery) !== ''");
  });

  it('os demais filtros continuam em interseção a partir do filtro de texto', () => {
    expect(renderer).toContain('const textFiltered = filterRows(ordered, filterQuery);');
    expect(renderer).toContain('const sequentialFiltered = filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly);');
    expect(renderer).toContain('const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);');
  });

  it('placeholder do campo indica múltiplas paridades separadas por vírgula', () => {
    expect(html).toContain('id="symbol-filter"');
    expect(html).toContain('placeholder="Filtrar paridades (BTC, ETH)…"');
    expect(html).not.toContain('placeholder="Filtrar paridade…"');
  });
});
