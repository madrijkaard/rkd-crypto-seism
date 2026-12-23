import { describe, it, expect } from 'vitest';
import {
  accumulationLevel,
  accumulationReservoirEntries,
  accumulationReservoirRows,
  isAccumulationReservoirRow,
} from '../app/shared/accumulation-reservoir';
import { accumulationShare, accumulationShareTooltip } from '../app/shared/accumulation-share';
import { marketSignal } from '../app/shared/market-signal';
import { topMarketCapSymbols } from '../app/shared/reservoir-top-marketcap';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0059: corrige a elegibilidade da spec 0058. Só entram no Reservatório de Zona de Acumulação criptos ok,
// com zona atual válida e 3 zonas mais ativas vizinhas imediatas, em qualquer ordem, que ainda não têm sinal.

const row = (
  symbol: string,
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  leastActiveZones: number[] | undefined,
  status: RowStatus = 'ok',
): MonitorRow => ({ symbol, status, zone, mostActiveZones, leastActiveZones });

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [[...a]];
  const out: number[][] = [];
  a.forEach((v, i) => {
    for (const p of permutations([...a.slice(0, i), ...a.slice(i + 1)])) out.push([v, ...p]);
  });
  return out;
}

describe('spec 0059: criptos com sinal ficam fora do Reservatório de Zona de Acumulação', () => {
  it('Touro (zona acima das 3 e nas 2 menos ativas) fica de fora', () => {
    const bull = row('BULLUSDT', 7, [4, 6, 5], [7, 8]);
    expect(marketSignal(bull)).toBe('bull');
    expect(isAccumulationReservoirRow(bull)).toBe(false);
    expect(accumulationLevel(bull)).toBeUndefined();
  });

  it('Urso (zona abaixo das 3 e nas 2 menos ativas) fica de fora', () => {
    const bear = row('BEARUSDT', 2, [3, 5, 4], [1, 2]);
    expect(marketSignal(bear)).toBe('bear');
    expect(isAccumulationReservoirRow(bear)).toBe(false);
    expect(accumulationLevel(bear)).toBeUndefined();
  });

  it('Touro e Urso ficam de fora em qualquer ordem das 3 mais ativas', () => {
    for (const p of permutations([4, 5, 6])) {
      expect(accumulationLevel(row('BULLUSDT', 8, p, [8, 1]))).toBeUndefined();
      expect(accumulationLevel(row('BEARUSDT', 3, p, [2, 3]))).toBeUndefined();
    }
  });
});

describe('spec 0059: níveis com criptos ainda sem sinal', () => {
  it('nível 5: zona acima das 3, fora das 2 menos ativas', () => {
    const r = row('AUSDT', 7, [4, 6, 5], [1, 2]);
    expect(marketSignal(r)).toBeUndefined();
    expect(accumulationLevel(r)).toBe(5);
  });

  it('nível 1: zona abaixo das 3, fora das 2 menos ativas', () => {
    const r = row('AUSDT', 2, [3, 5, 4], [7, 8]);
    expect(marketSignal(r)).toBeUndefined();
    expect(accumulationLevel(r)).toBe(1);
  });

  it('níveis 4, 3 e 2 continuam iguais, mesmo com a zona atual nas 2 menos ativas', () => {
    expect(accumulationLevel(row('AUSDT', 6, [4, 6, 5], [6, 1]))).toBe(4);
    expect(accumulationLevel(row('AUSDT', 7, [8, 6, 7], [7, 1]))).toBe(3);
    expect(accumulationLevel(row('AUSDT', 3, [3, 5, 4], [3, 8]))).toBe(2);
  });

  it('a ordem das 3 mais ativas não muda a entrada nem o nível', () => {
    const cases: [number, number[], number[], number][] = [
      [7, [4, 6, 5], [1, 2], 5],
      [6, [4, 6, 5], [6, 1], 4],
      [7, [8, 6, 7], [7, 1], 3],
      [3, [3, 5, 4], [3, 8], 2],
      [2, [3, 5, 4], [7, 8], 1],
    ];
    for (const [zone, top, bottom, level] of cases) {
      for (const p of permutations(top)) expect(accumulationLevel(row('AUSDT', zone, p, bottom))).toBe(level);
    }
  });

  it('linha sem dados válidos das 2 menos ativas não tem sinal e continua entrando', () => {
    expect(accumulationLevel(row('AUSDT', 7, [4, 6, 5], undefined))).toBe(5);
    expect(accumulationLevel(row('AUSDT', 2, [3, 5, 4], undefined))).toBe(1);
    expect(accumulationLevel(row('AUSDT', 7, [4, 6, 5], [7]))).toBe(5);
    expect(accumulationLevel(row('AUSDT', 2, [3, 5, 4], [2, 9]))).toBe(1);
  });

  it('3 mais ativas não vizinhas ficam fora, com ou sem dados das 2 menos ativas', () => {
    expect(accumulationLevel(row('AUSDT', 4, [5, 3, 2], [1, 8]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 1, [5, 3, 2], [1, 8]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 8, [1, 8, 2], undefined))).toBeUndefined();
  });

  it('linhas não ok ou sem zona atual válida continuam fora', () => {
    for (const st of ['error', 'unavailable', 'loading'] as RowStatus[]) {
      expect(isAccumulationReservoirRow(row('AUSDT', 5, [4, 5, 6], [1, 2], st))).toBe(false);
    }
    expect(isAccumulationReservoirRow(row('AUSDT', undefined, [4, 5, 6], [1, 2]))).toBe(false);
  });
});

describe('spec 0059: entrada e saída entre snapshots', () => {
  it('ao ganhar sinal a cripto sai na atualização seguinte; ao perder o sinal e seguir elegível, volta', () => {
    const before = [row('BTCUSDT', 7, [4, 6, 5], [1, 2]), row('ETHUSDT', 5, [4, 5, 6], [1, 2])];
    expect(accumulationReservoirEntries(before).map((e) => e.symbol)).toEqual(['BTCUSDT', 'ETHUSDT']);

    const withSignal = [row('BTCUSDT', 7, [4, 6, 5], [7, 8]), row('ETHUSDT', 5, [4, 5, 6], [1, 2])];
    expect(marketSignal(withSignal[0])).toBe('bull');
    expect(accumulationReservoirEntries(withSignal).map((e) => e.symbol)).toEqual(['ETHUSDT']);

    const lostSignal = [row('BTCUSDT', 7, [4, 6, 5], [1, 3]), row('ETHUSDT', 5, [4, 5, 6], [1, 2])];
    expect(marketSignal(lostSignal[0])).toBeUndefined();
    expect(accumulationReservoirEntries(lostSignal)).toEqual([
      { symbol: 'BTCUSDT', label: 'BTC', zone: 5 },
      { symbol: 'ETHUSDT', label: 'ETH', zone: 3 },
    ]);
  });

  it('ao perder o sinal mas deixar de ser elegível, a cripto não volta', () => {
    const after = [row('BTCUSDT', 7, [4, 6, 2], [1, 3])];
    expect(accumulationReservoirEntries(after)).toEqual([]);
  });
});

describe('spec 0059: percentual, dica e top 10 coerentes com a nova elegibilidade', () => {
  const rows: MonitorRow[] = [
    row('BTCUSDT', 7, [4, 6, 5], [1, 2]), // nível 5, sem sinal
    row('ETHUSDT', 8, [4, 6, 5], [7, 8]), // Touro
    row('SOLUSDT', 6, [4, 6, 5], [6, 1]), // nível 4
    row('XRPUSDT', 7, [8, 6, 7], [7, 1]), // nível 3
    row('ADAUSDT', 3, [3, 5, 4], [3, 8]), // nível 2
    row('DOGEUSDT', 2, [3, 5, 4], [7, 8]), // nível 1, sem sinal
    row('LTCUSDT', 2, [3, 5, 4], [1, 2]), // Urso
    row('GAPUSDT', 4, [5, 3, 2], [1, 8]), // não vizinhas
    row('ERRUSDT', 5, [4, 5, 6], [1, 2], 'error'),
  ];
  const expected = ['BTCUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT'];

  it('a soma dos círculos é igual à contagem do percentual e exclui Touro e Urso', () => {
    const entries = accumulationReservoirEntries(rows);
    expect(entries.map((e) => e.symbol)).toEqual(expected);
    expect(entries.map((e) => e.zone)).toEqual([5, 4, 3, 2, 1]);
    const share = accumulationShare(rows);
    expect(share.accumulationCount).toBe(entries.length);
    expect(share.accumulationCount).toBe(5);
    expect(share.total).toBe(8);
    expect(accumulationReservoirRows(rows).map((r) => r.symbol)).toEqual(expected);
  });

  it('a dica diz que são criptos ainda sem sinal', () => {
    const tip = accumulationShareTooltip(accumulationShare(rows));
    expect(tip).toBe(
      'Zona de Acumulação: 3 zonas mais ativas vizinhas imediatas, em qualquer ordem, ainda sem sinal: 5/8 (63%) · clique para abrir o reservatório',
    );
  });

  // Spec 0064: o contorno usa o top 10 geral da tabela (todas as linhas), e não o top 10 só do reservatório.
  it('o top 10 por marketcap é o top 10 geral da tabela, incluindo criptos fora do reservatório', () => {
    const caps = { ETHUSDT: 900, LTCUSDT: 800, BTCUSDT: 700, SOLUSDT: 600, XRPUSDT: 500, ADAUSDT: 400, DOGEUSDT: 300, GAPUSDT: 1000 };
    const top = topMarketCapSymbols(rows, caps);
    // Só há 8 linhas com zona válida e marketcap, então todas entram no top 10 geral, inclusive Touro, Urso e a não vizinha.
    expect([...top].sort()).toEqual([...expected, 'ETHUSDT', 'LTCUSDT', 'GAPUSDT'].sort());
    // As criptos do reservatório que estão no top 10 geral recebem o contorno.
    const inReservoirWithOutline = accumulationReservoirRows(rows).map((r) => r.symbol).filter((s) => top.has(s));
    expect(inReservoirWithOutline).toEqual(expected);
  });

  // Spec 0064: uma cripto com sinal e maior marketcap ocupa uma vaga do top 10 geral, sem promover a 11ª.
  it('com mais de 10 criptos, o top 10 geral inclui a que tem sinal e não promove a 11ª', () => {
    const many: MonitorRow[] = [];
    const caps: Record<string, number> = {};
    for (let i = 0; i < 12; i++) {
      many.push(row('C' + i + 'USDT', 5, [4, 5, 6], [1, 2]));
      caps['C' + i + 'USDT'] = 100 - i;
    }
    many.push(row('BULLUSDT', 8, [4, 5, 6], [8, 1]));
    caps.BULLUSDT = 1000;
    const top = topMarketCapSymbols(many, caps);
    expect(top.size).toBe(10);
    expect(top.has('BULLUSDT')).toBe(true);
    expect(top.has('C0USDT')).toBe(true);
    expect(top.has('C8USDT')).toBe(true);
    // C9 é a 11ª e C10 a 12ª do geral: não são promovidas, mesmo com BULL fora do reservatório.
    expect(top.has('C9USDT')).toBe(false);
    expect(top.has('C10USDT')).toBe(false);
  });
});
