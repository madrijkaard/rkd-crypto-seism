import { describe, it, expect } from 'vitest';
import { zonesTraveled, stackChartPoints, stackChartPointTooltip } from '../app/shared/stack-chart';

// Spec 0075: a zona solta após duplas repetidas completas passa a ser contada.

describe('spec 0075: contagem com zona solta após duplas repetidas', () => {
  const cases: Array<[number[], number]> = [
    [[8, 7, 6, 7, 6, 7], 4], // HYPEUSDT
    [[8, 7, 6, 7, 6, 7, 6], 3],
    [[8, 7, 6, 7, 6, 7, 8], 5],
    [[3, 4, 3, 4, 3], 3],
    [[3, 4, 3, 4, 3, 4], 2],
    [[3, 4, 3, 4, 5], 3],
    [[3, 4, 3], 3],
    [[3, 4, 3, 4, 3, 5], 4],
    [[3, 4, 3, 4, 3, 4, 3], 3],
    [[1, 2, 3, 4], 4],
    [[5], 1],
    [[], 0],
  ];
  for (const [p, n] of cases) {
    it(JSON.stringify(p) + ' = ' + n, () => expect(zonesTraveled(p)).toBe(n));
  }

  it('HYPEUSDT: a zona solta conta enquanto estiver solta e deixa de contar quando a dupla fecha', () => {
    expect(zonesTraveled([8, 7, 6, 7, 6, 7])).toBe(4);
    expect(zonesTraveled([8, 7, 6, 7, 6, 7, 6])).toBe(3);
    expect(zonesTraveled([8, 7, 6, 7, 6, 7, 6, 7])).toBe(4); // Z7 solto de novo
    expect(zonesTraveled([8, 7, 6, 7, 6, 7, 6, 7, 6])).toBe(3);
  });

  it('a dica do círculo usa a nova contagem', () => {
    const [p] = stackChartPoints([{ symbol: 'HYPEUSDT', status: 'ok', sinceExtremePct: 7.5, path: [8, 7, 6, 7, 6, 7] }]);
    expect(stackChartPointTooltip(p)).toBe('HYPEUSDT · Acumulação 7,5% · 4 zonas percorridas');
  });
});
