import { describe, it, expect } from 'vitest';
import type { Candle } from '../app/candles/candle';
import { analyzeZones } from '../app/zones/zones';
import { formatZoneList, rankZoneActivity, zoneBodyActivity, zoneBodySums, zoneListTooltip } from '../app/shared/zone-activity';
import { sortRows } from '../app/shared/table-sort';
import type { MonitorRow } from '../app/shared/monitor-types';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import type { AppConfig } from '../app/config/app-config';
import { candle } from './helpers';

const LIMITS = [100, 110, 120, 130, 140, 150, 160, 170, 180];

function c(i: number, open: number, close: number, high = Math.max(open, close), low = Math.min(open, close)): Candle {
  return candle(i, { open, close, high, low });
}

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));

describe('atividade das zonas por corpo', () => {
  it('distribui exatamente em pontos o corpo verde e o vermelho que atravessam várias zonas', () => {
    const sums = zoneBodySums([c(0, 105, 125), c(1, 155, 135)], LIMITS);
    close(sums, [5, 10, 5, 5, 10, 5, 0, 0]);
    expect(sums.reduce((a, b) => a + b, 0)).toBeCloseTo(40, 9);
  });

  it('soma verdes e vermelhos juntos na mesma zona', () => {
    const sums = zoneBodySums([c(0, 111, 119), c(1, 118, 112)], LIMITS);
    close(sums, [0, 8 + 6, 0, 0, 0, 0, 0, 0]);
  });

  it('doji contribui 0', () => {
    close(zoneBodySums([c(0, 145, 145, 160, 130)], LIMITS), [0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('ignora os pavios', () => {
    // Corpo 171→176 dentro da Z8; o pavio desce até 165 (Z7) e não conta.
    close(zoneBodySums([c(0, 171, 176, 179, 165)], LIMITS), [0, 0, 0, 0, 0, 0, 0, 5]);
  });

  it('não conta duas vezes o corpo que termina exatamente num limite', () => {
    close(zoneBodySums([c(0, 110, 120)], LIMITS), [0, 10, 0, 0, 0, 0, 0, 0]);
  });

  it('inclui o candle mais recente', () => {
    const past = [c(0, 111, 119), c(1, 112, 118)];
    const withLatest = [...past, c(2, 171, 179)];
    expect(zoneBodySums(past, LIMITS)[7]).toBe(0);
    expect(zoneBodySums(withLatest, LIMITS)[7]).toBeCloseTo(8, 9);
  });

  it('usa só os últimos candleCount candles, como a janela das zonas', () => {
    const sums = zoneBodySums([c(0, 171, 179), c(1, 111, 119), c(2, 112, 118)], LIMITS, 2);
    expect(sums[7]).toBe(0);
    expect(sums[1]).toBeCloseTo(14, 9);
  });

  it('ranking do exemplo da spec: desempate pela zona menor e zona com zero', () => {
    const act = zoneBodyActivity([c(0, 105, 125), c(1, 155, 135), c(2, 145, 145, 150, 140), c(3, 171, 176, 179, 165)], LIMITS);
    close(act.sums, [5, 10, 5, 5, 10, 5, 0, 5]);
    expect(act.mostActive).toEqual([2, 5, 1]);
    expect(act.leastActive).toEqual([7, 3]);
  });

  it('zonas com soma 0 entram como menos ativas', () => {
    const r = rankZoneActivity([3, 0, 5, 0, 7, 2, 9, 1]);
    expect(r.mostActive).toEqual([7, 5, 3]);
    expect(r.leastActive).toEqual([2, 4]);
  });

  it('desempate das menos ativas pela zona menor', () => {
    const r = rankZoneActivity([4, 4, 4, 4, 4, 4, 4, 4]);
    expect(r.mostActive).toEqual([1, 2, 3]);
    expect(r.leastActive).toEqual([4, 5]);
  });

  it('as menos ativas nunca repetem as mais ativas', () => {
    const r = rankZoneActivity([0, 0, 0, 0, 0, 0, 0, 0]);
    for (const z of r.leastActive) expect(r.mostActive).not.toContain(z);
    expect(r.leastActive).toEqual([4, 5]);
  });

  it('formata a lista e a dica', () => {
    expect(formatZoneList([4, 5, 3])).toBe('Z4, Z5, Z3');
    expect(formatZoneList(undefined)).toBe('—');
    expect(zoneListTooltip([2, 5, 1], [5, 10, 5, 5, 10, 5, 0, 5])).toBe('Z2: 10 · Z5: 10 · Z1: 5 (pontos de corpo)');
  });
});

describe('ordenação pelas novas colunas', () => {
  const rows: MonitorRow[] = [
    { symbol: 'AAA', status: 'ok', mostActiveZones: [5, 1, 2], leastActiveZones: [8, 7] },
    { symbol: 'BBB', status: 'ok', mostActiveZones: [2, 3, 4], leastActiveZones: [1, 6] },
    { symbol: 'CCC', status: 'unavailable' },
  ];
  it('ordena pela primeira zona listada, sem valor no fim', () => {
    expect(sortRows(rows, 'mostActive', 'asc').map((r) => r.symbol)).toEqual(['BBB', 'AAA', 'CCC']);
    expect(sortRows(rows, 'leastActive', 'desc').map((r) => r.symbol)).toEqual(['AAA', 'BBB', 'CCC']);
  });
});

describe('ZoneMonitor — atividade nas linhas', () => {
  it('expõe somas e rankings calculados com os limites da análise', async () => {
    const data = [c(0, 105, 125, 126, 100), c(1, 155, 135), c(2, 145, 145), c(3, 171, 176, 180, 165)];
    const src: CandleSource = {
      exchange: 'fake',
      supportedTimeframes: () => ['15m'],
      maxCandlesPerRequest: () => 1000,
      fetchLatest: async () => data.map((x) => ({ ...x })),
      fetchDailyCandle: async () => ({ ...candle(0), open: 100 }),
      listTradableSymbols: async () => new Set(['AAAUSDT']),
    };
    const symbols = ['AAAUSDT'];
    const config: AppConfig = { exchange: 'fake', timeframe: '15m', timeframes: ['15m'], candleCount: 4, symbols, symbol: symbols[0], pollIntervalSeconds: 3600, dailyChangeTimeZone: '0', maxConcurrentRequests: 3 };
    const m = new ZoneMonitor({ config, source: src, logger: { info: () => {}, warn: () => {}, error: () => {} } });
    await m.start();
    const row = m.getSnapshot().rows[0];
    m.stop();
    expect(row.status).toBe('ok');
    const a = analyzeZones(data, 4)!;
    const expected = zoneBodyActivity(data, a.limits, 4);
    expect(row.zoneActivity).toEqual(expected.sums);
    expect(row.mostActiveZones).toEqual(expected.mostActive);
    expect(row.leastActiveZones).toEqual(expected.leastActive);
    expect(row.zoneActivity!.reduce((x, y) => x + y, 0)).toBeCloseTo(20 + 20 + 5, 9);
  });
});
