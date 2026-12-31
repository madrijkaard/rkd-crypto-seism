import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { accumulationReservoirRows } from '../app/shared/accumulation-reservoir';
import { topMarketCapSymbols } from '../app/shared/reservoir-top-marketcap';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0064: o top 10 geral por marketcap considera todas as linhas do snapshot.
// Spec 0119: o contorno amarelo fica somente no Reservatório de zonas.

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

  it('posições 11ª em diante (BCH, LTC, NEAR, UNI, ATOM) não são promovidas', () => {
    const top = topMarketCapSymbols(rows, caps);
    for (const s of ['BCHUSDT', 'LTCUSDT', 'NEARUSDT', 'UNIUSDT', 'ATOMUSDT']) expect(top.has(s)).toBe(false);
    expect(top.size).toBe(10);
  });
});

describe('spec 0064: renderer', () => {
  it('o reservatório de 8 zonas continua usando o top 10 geral', () => {
    const z = renderer.slice(renderer.indexOf('function renderReservoir('), renderer.indexOf('function openReservoir('));
    expect(z).toContain('topMarketCapSymbols(snap.rows, marketCaps)');
  });
});

