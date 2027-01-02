
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BTC_PANORAMA_COLUMNS, type BtcPanoramaColumn, type BtcPanoramaSnapshot } from '../app/shared/btc-panorama';
import {
  btcPanoramaColumnProbability,
  btcPanoramaColumnScore,
  btcPanoramaProbability,
  btcPanoramaProbabilityTooltip,
  formatBtcPanoramaPct,
} from '../app/shared/btc-panorama-probability';
import { alarmValues, meetsThreshold } from '../app/shared/market-sound-alarm';

// Spec 0147: branco ao lado do azul do meio de três azuis em zonas imediatamente vizinhas.
type Layout = [number, number[], number[]];
function col([zone, most, least]: Layout, index = 3, extra: Partial<BtcPanoramaColumn> = {}): BtcPanoramaColumn {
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
const battle = { up: 0, down: 0, rules: [], reason: 'battle' };
const first: Layout = [5, [4, 5, 6], [1, 2]];
const second: Layout = [3, [2, 3, 4], [1, 7]];
const up20: Layout = [6, [4, 5, 6], [7, 8]];
const down20: Layout = [4, [4, 5, 6], [1, 2]];
const down15: Layout = [5, [5, 6, 8], [1, 2]];
const zero: Layout = [2, [1, 4, 7], [3, 8]];
const shown = (s: BtcPanoramaSnapshot) => {
  const p = btcPanoramaProbability(s);
  return [p.upPct, p.indecisionPct, p.downPct].map(formatBtcPanoramaPct).join(' / ');
};
const permutations = ([a, b, c]: number[]) => [
  [a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a],
];

describe('spec 0147: cenário de batalha', () => {
  it.each<[string, Layout]>([
    ['primeira imagem: dois laranjas abaixo', first],
    ['segunda imagem: um laranja de cada lado', second],
    ['dois laranjas acima', [5, [4, 5, 6], [7, 8]]],
  ])('não pontua: %s', (_name, l) => {
    expect(calc(l)).toEqual(battle);
    expect(btcPanoramaColumnScore(col(l))).toEqual({
      text: '', direction: undefined, noScore: true, description: '4h: não pontuou',
    });
  });

  it('não pontua em todas as posições dos três azuis vizinhos, dos laranjas e da ordem de atividade', () => {
    let layouts = 0;
    const zones = [1, 2, 3, 4, 5, 6, 7, 8];
    for (let low = 1; low <= 6; low++) {
      const blues = [low, low + 1, low + 2];
      for (const o1 of zones) for (const o2 of zones) {
        if (o1 >= o2 || blues.includes(o1) || blues.includes(o2)) continue;
        layouts++;
        for (const order of permutations(blues)) {
          for (const index of [0, 1, 2, 3]) {
            expect(btcPanoramaColumnProbability(col([low + 1, order, [o1, o2]], index))).toEqual(battle);
          }
        }
      }
    }
    expect(layouts).toBe(60);
  });

  it('mantém +20% nas extremidades e imediatamente fora dos três azuis', () => {
    expect(calc(up20)).toEqual({ up: 20, down: 0, rules: [2, 3], reason: 'up' });
    expect(calc(down20)).toEqual({ up: 0, down: 20, rules: [4, 5], reason: 'down' });
    expect(calc([7, [4, 5, 6], [7, 8]])).toEqual({ up: 20, down: 0, rules: [2], reason: 'up' });
    expect(calc([3, [4, 5, 6], [1, 2]])).toEqual({ up: 0, down: 20, rules: [4], reason: 'down' });
  });

  it('não considera batalha quando os azuis não são vizinhos imediatos', () => {
    expect(calc([4, [2, 4, 5], [1, 8]])).toEqual({ up: 0, down: 10, rules: [5], reason: 'down', blueAhead: true });
    expect(calc([2, [1, 2, 4], [3, 5]])).toEqual({ up: 10, down: 0, rules: [3], reason: 'up', blueAhead: true });
    expect(calc([4, [2, 4, 6], [1, 8]])).toEqual({ up: 0, down: 0, rules: [], reason: 'inconclusive' });
    expect(calc([3, [5, 3, 2], [8, 1]])).toEqual({ up: 10, down: 0, rules: [3], reason: 'up', blueAhead: true });
  });

  it('mantém os motivos de coluna sem dados e preço fora das zonas', () => {
    expect(btcPanoramaColumnProbability(undefined).reason).toBe('missing');
    expect(calc([-1, [4, 5, 6], [1, 2]]).reason).toBe('outside');
    expect(btcPanoramaColumnScore(col(first, 3, { status: 'unavailable' })).noScore).toBe(false);
  });

  it('informa o cenário de batalha na dica', () => {
    const s = snap([first, second, zero, first]);
    s.columns[3] = { ...s.columns[3], stale: true };
    const lines = btcPanoramaProbabilityTooltip(btcPanoramaProbability(s)).split('\n');
    expect(lines[1]).toBe('Probabilidade de alta: 0% · Indecisão: 100% · Probabilidade de baixa: 0%');
    expect(lines.slice(2, 6)).toEqual([
      '15min: sem pontuação (cenário de batalha: preço no azul do meio)',
      '30min: sem pontuação (cenário de batalha: preço no azul do meio)',
      '1h: sem pontuação (inconclusivo: não há 2 zonas mais ativas vizinhas)',
      '4h: sem pontuação (cenário de batalha: preço no azul do meio) · desatualizado',
    ]);
  });

  it('atualiza os totais, a indecisão e os valores do alerta sonoro', () => {
    const s = snap([up20, down15, zero, first]);
    const p = btcPanoramaProbability(s);
    expect(p.complete).toBe(true);
    expect(shown(s)).toBe('20% / 65% / 15%');
    const alarm = alarmValues({ rows: [], btcPanorama: s });
    expect([alarm.probabilityUp, alarm.probabilityDown]).toEqual([20, 15]);
    // Antes da spec 0147, a baixa somaria 25% e atenderia a um limite de 20%.
    expect(meetsThreshold(alarm.probabilityDown, 20)).toBe(false);

    expect(shown(snap([up20, down15, zero, second]))).toBe('20% / 65% / 15%');
    const all = snap([first, second, first, second]);
    expect(btcPanoramaProbability(all).complete).toBe(true);
    expect(shown(all)).toBe('0% / 100% / 0%');
    expect(alarmValues({ rows: [], btcPanorama: all })).toMatchObject({ probabilityUp: 0, probabilityDown: 0 });
  });

  it('usa a camada cinza existente e documenta a regra no README', () => {
    const root = path.resolve(__dirname, '..');
    const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
    const renderer = read('app/renderer/renderer.ts');
    expect(renderer).toContain("header.head.classList.toggle('btc-panorama-column--no-score', score.noScore);");
    expect(read('static/styles.css')).toContain('.btc-panorama-column--no-score::after');
    const line = read('README.md').split('\n').find((l) => l.startsWith('| BTCUSDT multi-timeframe panorama modal |')) ?? '';
    expect(line).toContain('Since spec 0147');
    expect(line).toContain('cenário de batalha: preço no azul do meio');
  });
});
