import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BTC_PANORAMA_COLUMNS, type BtcPanoramaColumn, type BtcPanoramaSnapshot } from '../app/shared/btc-panorama';
import {
  btcPanoramaColumnProbability,
  btcPanoramaColumnScore,
  btcPanoramaProbability,
  btcPanoramaProbabilityTooltip,
} from '../app/shared/btc-panorama-probability';

// Spec 0144: +10% quando há um círculo azul à frente do preço atual no sentido indicado.
type Layout = [number, number[], number[]];
function col([zone, most, least]: Layout, index = 1, extra: Partial<BtcPanoramaColumn> = {}): BtcPanoramaColumn {
  return {
    ...BTC_PANORAMA_COLUMNS[index],
    status: 'ok',
    data: {
      price: 100, zone, limits: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      zoneActivity: [0, 0, 0, 0, 0, 0, 0, 0],
      mostActiveZones: most, leastActiveZones: least,
    },
    ...extra,
  };
}
const snap = (ls: Layout[]): BtcPanoramaSnapshot => ({ columns: ls.map((l, i) => col(l, i)) });
const calc = (l: Layout) => btcPanoramaColumnProbability(col(l));
const mirror = ([w, blue, orange]: Layout): Layout => [9 - w, blue.map((z) => 9 - z), orange.map((z) => 9 - z)];

const up3: Layout = [3, [5, 3, 2], [8, 1]];
const up2: Layout = [4, [5, 3, 2], [8, 1]];
const down5: Layout = [6, [7, 6, 4], [8, 1]];
const down4: Layout = [5, [7, 6, 4], [8, 1]];

describe('spec 0144: +10% com círculo azul à frente', () => {
  it.each<[string, Layout, number[], 'up' | 'down']>([
    ['Alta A', up3, [3], 'up'],
    ['Alta B', up2, [2], 'up'],
    ['Baixa A', down5, [5], 'down'],
    ['Baixa B', down4, [4], 'down'],
  ])('%s pontua +10%%', (_name, l, rules, reason) => {
    expect(calc(l)).toEqual({
      up: reason === 'up' ? 10 : 0,
      down: reason === 'down' ? 10 : 0,
      rules, reason, blueAhead: true,
    });
  });

  it.each<[string, Layout, number[], 'up' | 'down']>([
    ['alta, regra 3', [4, [4, 3, 1], [8, 7]], [3], 'up'],
    ['alta, regra 2', [5, [4, 3, 1], [8, 7]], [2], 'up'],
    ['baixa, regra 5', [5, [5, 6, 8], [1, 2]], [5], 'down'],
    ['baixa, regra 4', [4, [5, 6, 8], [1, 2]], [4], 'down'],
  ])('mantém +15%% sem azul à frente: %s', (_name, l, rules, reason) => {
    // Azuis atrás do movimento e o azul na mesma zona do branco não reduzem a pontuação.
    expect(calc(l)).toEqual({
      up: reason === 'up' ? 15 : 0,
      down: reason === 'down' ? 15 : 0,
      rules, reason,
    });
  });

  it('considera o azul distante e não pontua o cenário de batalha', () => {
    expect(calc([3, [2, 3, 8], [1, 6]])).toMatchObject({ up: 10, down: 0, reason: 'up', blueAhead: true });
    expect(calc(mirror([3, [2, 3, 8], [1, 6]]))).toMatchObject({ up: 0, down: 10, reason: 'down', blueAhead: true });
    expect(calc([4, [2, 3, 5], [8, 1]])).toMatchObject({ up: 10, down: 0, reason: 'up' });
    // Spec 0147: o branco no azul do meio de três azuis consecutivos é um cenário de batalha.
    expect(calc([4, [3, 4, 5], [7, 8]])).toEqual({ up: 0, down: 0, rules: [], reason: 'battle' });
    expect(calc([4, [3, 4, 5], [1, 2]])).toEqual({ up: 0, down: 0, rules: [], reason: 'battle' });
  });

  it('preserva +20% e os casos sem pontuação', () => {
    expect(calc([5, [3, 4, 5], [8, 1]])).toEqual({ up: 20, down: 0, rules: [2, 3], reason: 'up' });
    expect(calc([3, [3, 4, 5], [8, 1]])).toEqual({ up: 0, down: 20, rules: [4, 5], reason: 'down' });
    const zero: [Layout, string][] = [
      [[4, [3, 4, 5], [2, 7]], 'battle'],
      [[6, [2, 3, 8], [5, 1]], 'distant'],
      [[5, [3, 4, 8], [1, 2]], 'divergence'],
      [[2, [1, 4, 7], [3, 8]], 'inconclusive'],
      [[-1, [3, 4, 5], [1, 8]], 'outside'],
    ];
    for (const [l, reason] of zero) {
      const p = calc(l);
      expect(p).toMatchObject({ up: 0, down: 0, reason });
      expect(p).not.toHaveProperty('blueAhead');
      expect(btcPanoramaColumnScore(col(l)).noScore).toBe(true);
    }
    const unavailableColumns: (BtcPanoramaColumn | undefined)[] = [
      undefined,
      { ...BTC_PANORAMA_COLUMNS[1], status: 'loading' },
      { ...BTC_PANORAMA_COLUMNS[1], status: 'error' },
    ];
    for (const c of unavailableColumns) {
      expect(btcPanoramaColumnProbability(c)).toEqual({ up: 0, down: 0, rules: [], reason: 'missing' });
    }
  });

  it('mantém a simetria em todas as combinações', () => {
    const zs = [1, 2, 3, 4, 5, 6, 7, 8];
    for (let a = 1; a <= 8; a++) for (let b = a + 1; b <= 8; b++) for (let c = b + 1; c <= 8; c++) {
      const blue = [a, b, c];
      for (let o1 = 1; o1 <= 8; o1++) for (let o2 = o1 + 1; o2 <= 8; o2++) {
        if (blue.includes(o1) || blue.includes(o2)) continue;
        const orange = [o1, o2];
        for (const w of zs) {
          const l: Layout = [w, blue, orange];
          const p = calc(l);
          const m = calc(mirror(l));
          expect([m.up, m.down, m.blueAhead]).toEqual([p.down, p.up, p.blueAhead]);
          expect(p.blueAhead === true).toBe(p.up === 10 || p.down === 10);
          if (p.up === 10 || p.up === 15) expect(p.up).toBe(blue.some((z) => z > w) ? 10 : 15);
          if (p.down === 10 || p.down === 15) expect(p.down).toBe(blue.some((z) => z < w) ? 10 : 15);
          if (p.up === 20) expect(blue.some((z) => z > w)).toBe(false);
          if (p.down === 20) expect(blue.some((z) => z < w)).toBe(false);
        }
      }
    }
  });

  it('explica o azul à frente nas dicas e mostra +10% em neon sem camada cinza', () => {
    const s = snap([up3, down5, [4, [4, 3, 1], [8, 7]], [5, [3, 4, 5], [8, 1]]]);
    s.columns[1] = { ...s.columns[1], stale: true };
    const tip = btcPanoramaProbabilityTooltip(btcPanoramaProbability(s));
    expect(tip).toContain('15min: alta +10% (azul à frente)');
    expect(tip).toContain('30min: baixa +10% (azul à frente) · desatualizado');
    expect(tip).toContain('1h: alta +15%');
    expect(tip.split('\n')).toContain('4h: alta +20%');
    expect(tip).toContain('Cada tempo gráfico vale +15%, ou +10% quando há um círculo azul à frente no sentido indicado, ou +20%');

    expect(btcPanoramaColumnScore(s.columns[0])).toEqual({
      text: '+10%', direction: 'up', noScore: false, description: '15min: probabilidade de alta +10% (azul à frente)',
    });
    expect(btcPanoramaColumnScore(s.columns[1])).toEqual({
      text: '+10%', direction: 'down', noScore: false, description: '30min: probabilidade de baixa +10% (azul à frente) · desatualizado',
    });
    expect(btcPanoramaColumnScore(s.columns[2]).description).toBe('1h: probabilidade de alta +15%');
  });

  it('soma +10%, +15% e +20% e mantém o máximo de 80%', () => {
    const free: Layout = [4, [4, 3, 1], [8, 7]];
    const twenty: Layout = [5, [3, 4, 5], [8, 1]];
    const p = btcPanoramaProbability(snap([up3, free, twenty, down4]));
    expect([p.upPct, p.downPct]).toEqual([45, 10]);
    const max = btcPanoramaProbability(snap([twenty, twenty, twenty, twenty]));
    expect([max.upPct, max.downPct]).toEqual([80, 0]);
    const maxDown = btcPanoramaProbability(snap([twenty, twenty, twenty, twenty].map(mirror)));
    expect([maxDown.upPct, maxDown.downPct]).toEqual([0, 80]);
  });

  it('documenta a variação no README', () => {
    const readme = fs.readFileSync(path.resolve(__dirname, '..', 'README.md'), 'utf8');
    const line = readme.split('\n').find((l) => l.startsWith('| BTCUSDT multi-timeframe panorama modal |')) ?? '';
    expect(line).toContain('Since spec 0144');
    expect(line).toContain('+10%');
  });
});
