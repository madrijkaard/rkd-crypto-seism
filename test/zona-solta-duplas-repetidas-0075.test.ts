import { describe, it, expect } from 'vitest';
import { countedZones } from '../app/shared/stack-chart';

// Spec 0075: a zona solta após duplas repetidas completas passa a ser contada. Spec 0118: contagem verificada por countedZones(...).length.

describe('spec 0075: contagem com zona solta após duplas repetidas', () => {
  const cases: Array<[number[], number]> = [
    [[8, 7, 6, 7, 6, 7], 6], // HYPEUSDT; Spec 0077: todas as zonas
    [[8, 7, 6, 7, 6, 7, 6], 7],
    [[8, 7, 6, 7, 6, 7, 8], 7],
    [[3, 4, 3, 4, 3], 5],
    [[3, 4, 3, 4, 3, 4], 6],
    [[3, 4, 3, 4, 5], 5],
    [[3, 4, 3], 3],
    [[3, 4, 3, 4, 3, 5], 6],
    [[3, 4, 3, 4, 3, 4, 3], 7],
    [[1, 2, 3, 4], 4],
    [[5], 1],
    [[], 0],
  ];
  for (const [p, n] of cases) {
    it(JSON.stringify(p) + ' = ' + n, () => expect(countedZones(p).length).toBe(n));
  }

  it('HYPEUSDT: a zona solta conta enquanto estiver solta e deixa de contar quando a dupla fecha', () => {
    // Spec 0077: todas as zonas percorridas.
    expect(countedZones([8, 7, 6, 7, 6, 7]).length).toBe(6);
    expect(countedZones([8, 7, 6, 7, 6, 7, 6]).length).toBe(7);
    expect(countedZones([8, 7, 6, 7, 6, 7, 6, 7]).length).toBe(8);
    expect(countedZones([8, 7, 6, 7, 6, 7, 6, 7, 6]).length).toBe(9);
  });

});
