import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { accumulationReservoirEntries, accumulationReservoirRows } from '../app/shared/accumulation-reservoir';
import { topMarketCapSymbols } from '../app/shared/reservoir-top-marketcap';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0064: no Reservatório de Zona de Acumulação, o contorno amarelo marca apenas as criptos que pertencem
// ao top 10 geral por marketcap da tabela (todas as linhas do snapshot), igual ao reservatório de 8 zonas.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

const row = (
  symbol: string,
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  leastActiveZones: number[] | undefined,
): MonitorRow => ({ symbol, status: 'ok', zone, mostActiveZones, leastActiveZones });

/** Cripto elegível para o reservatório: 3 mais ativas vizinhas, zona dentro delas, sem sinal. */
const inside = (symbol: string) => row(symbol, 5, [4, 5, 6], [1, 2]);
/** Cripto fora do reservatório: 3 mais ativas não vizinhas. */
const outside = (symbol: string) => row(symbol, 4, [1, 4, 8], [2, 3]);

/** Mesma regra usada pelo renderer para decidir o contorno de cada círculo do reservatório. */
const outlined = (rows: MonitorRow[], caps: Record<string, number>) => {
  const top = topMarketCapSymbols(rows, caps);
  return accumulationReservoirEntries(rows).map((e) => e.symbol).filter((s) => top.has(s));
};

describe('spec 0064: parte do top 10 geral fora do reservatório', () => {
  // Top 10 geral: BTC, ETH, TRX, ZEC, DOGE (fora) e SOL, XRP, ADA, LINK, AVAX (dentro).
  // 11ª a 15ª: BCH, LTC, NEAR, UNI, ATOM, todas dentro do reservatório.
  const rows: MonitorRow[] = [
    outside('BTCUSDT'), outside('ETHUSDT'), outside('TRXUSDT'), outside('ZECUSDT'), outside('DOGEUSDT'),
    inside('SOLUSDT'), inside('XRPUSDT'), inside('ADAUSDT'), inside('LINKUSDT'), inside('AVAXUSDT'),
    inside('BCHUSDT'), inside('LTCUSDT'), inside('NEARUSDT'), inside('UNIUSDT'), inside('ATOMUSDT'),
  ];
  const order = ['BTC', 'ETH', 'TRX', 'ZEC', 'DOGE', 'SOL', 'XRP', 'ADA', 'LINK', 'AVAX', 'BCH', 'LTC', 'NEAR', 'UNI', 'ATOM'];
  const caps: Record<string, number> = {};
  order.forEach((s, i) => (caps[s + 'USDT'] = 1000 - i));

  it('o reservatório contém as 5 do top 10 que estão nele e as posições 11ª a 15ª', () => {
    expect(accumulationReservoirRows(rows).map((r) => r.symbol)).toEqual([
      'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'BCHUSDT', 'LTCUSDT', 'NEARUSDT', 'UNIUSDT', 'ATOMUSDT',
    ]);
  });

  it('só as 5 do top 10 geral que estão no reservatório recebem o contorno', () => {
    expect(outlined(rows, caps).sort()).toEqual(['ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'SOLUSDT', 'XRPUSDT'].sort());
  });

  it('posições 11ª em diante (BCH, LTC, NEAR, UNI, ATOM) não são promovidas', () => {
    const top = topMarketCapSymbols(rows, caps);
    for (const s of ['BCHUSDT', 'LTCUSDT', 'NEARUSDT', 'UNIUSDT', 'ATOMUSDT']) expect(top.has(s)).toBe(false);
    expect(top.size).toBe(10);
  });

  it('a regra antiga (top 10 só dentro do reservatório) promoveria NEAR e UNI; a nova não', () => {
    const oldTop = topMarketCapSymbols(accumulationReservoirRows(rows), caps);
    expect(oldTop.has('NEARUSDT')).toBe(true);
    expect(oldTop.has('UNIUSDT')).toBe(true);
    const newTop = topMarketCapSymbols(rows, caps);
    expect(newTop.has('NEARUSDT')).toBe(false);
    expect(newTop.has('UNIUSDT')).toBe(false);
  });
});

describe('spec 0064: nenhuma cripto do top 10 geral no reservatório', () => {
  const rows: MonitorRow[] = [];
  const caps: Record<string, number> = {};
  for (let i = 0; i < 10; i++) {
    rows.push(outside('T' + i + 'USDT'));
    caps['T' + i + 'USDT'] = 1000 - i;
  }
  ['NEARUSDT', 'UNIUSDT', 'LTCUSDT'].forEach((s, i) => {
    rows.push(inside(s));
    caps[s] = 100 - i;
  });

  it('nenhum círculo do reservatório recebe o contorno amarelo', () => {
    expect(accumulationReservoirEntries(rows).map((e) => e.symbol)).toEqual(['NEARUSDT', 'UNIUSDT', 'LTCUSDT']);
    expect(outlined(rows, caps)).toEqual([]);
  });
});

describe('spec 0064: todas as 10 do top 10 geral no reservatório', () => {
  const rows: MonitorRow[] = [];
  const caps: Record<string, number> = {};
  for (let i = 0; i < 12; i++) {
    rows.push(inside('C' + i + 'USDT'));
    caps['C' + i + 'USDT'] = 1000 - i;
  }
  rows.push(outside('XUSDT'));
  caps.XUSDT = 1;

  it('as 10 recebem o contorno e a 11ª e a 12ª não', () => {
    const got = outlined(rows, caps);
    expect(got).toHaveLength(10);
    for (let i = 0; i < 10; i++) expect(got).toContain('C' + i + 'USDT');
    expect(got).not.toContain('C10USDT');
    expect(got).not.toContain('C11USDT');
  });
});

describe('spec 0064: renderer', () => {
  const start = renderer.indexOf('function renderAccumulationReservoir');
  const end = renderer.indexOf('function openAccumulationReservoir');
  const block = renderer.slice(start, end);

  it('renderAccumulationReservoir usa o top 10 geral do snapshot', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toContain('const topMarketCap = topMarketCapSymbols(snap.rows, marketCaps);');
    expect(block).not.toContain('topMarketCapSymbols(accumulationReservoirRows(snap.rows)');
    expect(renderer).not.toContain('accumulationReservoirRows');
  });

  it('o contorno e a dica continuam dependendo de topMarketCap', () => {
    expect(block).toContain('const isTop = topMarketCap.has(b.symbol);');
    expect(block).toContain("el.classList.toggle('reservoir-bubble--top10', isTop)");
    expect(block).toContain("(isTop ? ' · Top 10 por marketcap' : '')");
  });

  it('o reservatório de 8 zonas continua usando o top 10 geral', () => {
    const z = renderer.slice(renderer.indexOf('function renderReservoir('), renderer.indexOf('function openReservoir('));
    expect(z).toContain('topMarketCapSymbols(snap.rows, marketCaps)');
  });
});

