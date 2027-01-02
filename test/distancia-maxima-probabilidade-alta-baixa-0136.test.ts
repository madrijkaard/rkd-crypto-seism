import { describe, it, expect } from 'vitest';
import {
  BTC_PANORAMA_COLUMNS,
  type BtcPanoramaColumn,
  type BtcPanoramaSnapshot,
} from '../app/shared/btc-panorama';
import {
  btcPanoramaColumnProbability,
  btcPanoramaProbability,
  btcPanoramaProbabilityTooltip,
  formatBtcPanoramaPct,
} from '../app/shared/btc-panorama-probability';

type Layout = [number, number[], number[]];

function col(layout: Layout, index = 0, extra: Partial<BtcPanoramaColumn> = {}): BtcPanoramaColumn {
  const [zone, most, least] = layout;
  return {
    ...BTC_PANORAMA_COLUMNS[index],
    status: 'ok',
    data: {
      price: 100,
      zone,
      limits: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      zoneActivity: [0, 0, 0, 0, 0, 0, 0, 0],
      mostActiveZones: most,
      leastActiveZones: least,
    },
    ...extra,
  };
}

function snap(layouts: Layout[]): BtcPanoramaSnapshot {
  return { columns: layouts.map((l, i) => col(l, i)) };
}

function score(l: Layout): [number, number] {
  const p = btcPanoramaColumnProbability(col(l));
  return [p.up, p.down];
}

function shown(s: BtcPanoramaSnapshot | undefined): string {
  const p = btcPanoramaProbability(s);
  return formatBtcPanoramaPct(p.upPct) + ' / ' + formatBtcPanoramaPct(p.downPct);
}

// Espelho vertical: Z1 <-> Z8, Z2 <-> Z7 etc.
function mirror([w, blue, orange]: Layout): Layout {
  return [9 - w, blue.map((z) => 9 - z), orange.map((z) => 9 - z)];
}

describe('spec 0136: limite de distância na Probabilidade de Alta ou Baixa', () => {
  it.each< [string, Layout, number, number, string] >([
    ["Alta, branco uma zona mais longe (pergunta do usuário)", [6, [2, 3, 4], [1, 8]], 0, 0, 'distant'],
    ["Alta, branco imediatamente acima dos 3 azuis", [5, [2, 3, 4], [1, 8]], 20, 0, 'up'],
    ["Alta, branco do lado do azul mais alto", [4, [2, 3, 4], [1, 8]], 20, 0, 'up'],
    ["Alta, par de 2 azuis e terceiro azul separado", [4, [2, 3, 7], [1, 8]], 10, 0, 'up'],
    ["Alta, do lado do azul mais alto de um par", [3, [2, 3, 7], [4, 8]], 10, 0, 'up'],
    ["Alta, do lado de um azul isolado, longe do par", [7, [2, 3, 7], [1, 8]], 0, 0, 'distant'],
    ["Baixa, branco uma zona mais longe", [2, [5, 6, 7], [1, 8]], 0, 0, 'distant'],
    ["Baixa, branco imediatamente abaixo dos 3 azuis", [4, [5, 6, 7], [1, 8]], 0, 20, 'down'],
    ["Baixa, branco do lado do azul mais baixo", [5, [5, 6, 7], [1, 8]], 0, 20, 'down'],
    ["Baixa, par de 2 azuis imediatamente abaixo", [3, [4, 5, 8], [1, 7]], 0, 15, 'down'],
    ["Baixa, par de 2 azuis, branco afastado", [2, [4, 5, 8], [1, 7]], 0, 0, 'distant'],
    ["Batalha, branco no meio dos 3 azuis", [4, [3, 4, 5], [2, 7]], 0, 0, 'battle'],
  ])('%s', (_name, layout, up, down, reason) => {
    expect(btcPanoramaColumnProbability(col(layout))).toMatchObject({ up, down, reason });
  });

  it('reproduz o último estado real da spec 0135: 50% / 0%, desde a spec 0144', () => {
    const state = snap([
      [4, [7, 3, 2], [5, 6]],
      [4, [2, 3, 4], [5, 6]],
      [4, [4, 3, 5], [8, 1]],
      [4, [2, 3, 4], [1, 7]],
    ]);
    const p = btcPanoramaProbability(state);
    expect(p.columns.map((c) => [c.label, c.up, c.down, c.reason])).toEqual([
      ['15min', 10, 0, 'up'],
      ['30min', 20, 0, 'up'],
      ['1h', 0, 0, 'battle'],
      ['4h', 20, 0, 'up'],
    ]);
    expect(shown(state)).toBe('50% / 0%');
  });

  it('mantém divergência quando a posição é válida e nenhum laranja confirma', () => {
    const up: Layout = [5, [3, 4, 8], [1, 2]];
    const down: Layout = [4, [5, 6, 1], [7, 8]];
    for (const l of [up, down]) {
      expect(btcPanoramaColumnProbability(col(l))).toEqual({ up: 0, down: 0, rules: [], reason: 'divergence' });
    }
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(snap([up, down, up, down])))).toContain(
      '15min: sem pontuação (divergência: nenhum círculo laranja confirma o sentido)',
    );
  });

  it('mostra o afastamento na dica, com ou sem laranja confirmando, sem tratar como carregamento', () => {
    const far: Layout[] = [
      [6, [2, 3, 4], [1, 8]],
      [6, [2, 3, 4], [1, 5]],
      [2, [5, 6, 7], [1, 8]],
      [8, [2, 3, 7], [1, 6]],
    ];
    const p = btcPanoramaProbability(snap(far));
    expect(p.columns.map((c) => [c.up, c.down, c.reason])).toEqual(far.map(() => [0, 0, 'distant']));
    expect(p.complete).toBe(true);
    expect(shown(snap(far))).toBe('0% / 0%');
    const tip = btcPanoramaProbabilityTooltip(p).split('\n');
    expect(tip.slice(2, 6)).toEqual([
      '15min: sem pontuação (preço afastado das zonas mais ativas vizinhas)',
      '30min: sem pontuação (preço afastado das zonas mais ativas vizinhas)',
      '1h: sem pontuação (preço afastado das zonas mais ativas vizinhas)',
      '4h: sem pontuação (preço afastado das zonas mais ativas vizinhas)',
    ]);
    const stale = snap(far);
    stale.columns[0] = { ...stale.columns[0], stale: true };
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(stale))).toContain(
      '15min: sem pontuação (preço afastado das zonas mais ativas vizinhas) · desatualizado',
    );
  });

  it('mantém carregamento, preço fora das zonas e cenário inconclusivo', () => {
    expect(shown(undefined)).toBe('— / —');
    const state = snap([[6, [2, 3, 4], [1, 8]], [5, [2, 3, 4], [1, 8]], [-1, [2, 3, 4], [1, 8]], [4, [1, 4, 7], [2, 8]]]);
    const p = btcPanoramaProbability(state);
    expect(p.columns.map((c) => c.reason)).toEqual(['distant', 'up', 'outside', 'inconclusive']);
    expect(shown(state)).toBe('20% / 0%');
    state.columns[1] = { ...BTC_PANORAMA_COLUMNS[1], status: 'loading' };
    expect(shown(state)).toBe('— / —');
  });

  it('verifica todas as combinações em relação às regras anteriores', () => {
    const zs = [1, 2, 3, 4, 5, 6, 7, 8];
    let total = 0, removedUp = 0, removedDown = 0, scored = 0, conflicts = 0, battles = 0;
    for (const a of zs) for (const b of zs) for (const c of zs) {
      if (!(a < b && b < c)) continue;
      const blue = new Set([a, b, c]);
      for (const o1 of zs) for (const o2 of zs) {
        if (!(o1 < o2) || blue.has(o1) || blue.has(o2)) continue;
        const orange = [o1, o2];
        const pairs = zs.filter((k) => blue.has(k) && blue.has(k + 1));
        for (const w of zs) {
          total++;
          const l: Layout = [w, [a, b, c], orange];
          const p = btcPanoramaColumnProbability(col(l));
          const oldUp = (pairs.some((k) => w > k + 1) && orange.some((o) => o >= w))
            || (blue.has(w) && blue.has(w - 1) && orange.some((o) => o > w));
          const oldDown = (pairs.some((k) => w < k) && orange.some((o) => o <= w))
            || (blue.has(w) && blue.has(w + 1) && orange.some((o) => o < w));
          const oldConflict = oldUp && oldDown;
          // Spec 0147: o branco no azul do meio de três azuis consecutivos não pontua.
          const battle = b === a + 1 && c === b + 1 && w === b;
          expect(p.reason === 'battle').toBe(battle);
          if (battle) battles++;
          expect(p.reason === 'conflict').toBe(oldConflict && !battle);
          if (p.reason === 'conflict') conflicts++;
          const three = b === a + 1 && c === b + 1;
          const oldUpScore = oldUp && !oldConflict ? (three && (w === c || w === c + 1) ? 20 : 15) : 0;
          const oldDownScore = oldDown && !oldConflict ? (three && (w === a || w === a - 1) ? 20 : 15) : 0;

          const nearUp = (blue.has(w - 1) && blue.has(w - 2)) || (blue.has(w) && blue.has(w - 1));
          const nearDown = (blue.has(w + 1) && blue.has(w + 2)) || (blue.has(w) && blue.has(w + 1));
          const newUpScore = oldUpScore === 15 && [a, b, c].some((z) => z > w) ? 10 : oldUpScore;
          const newDownScore = oldDownScore === 15 && [a, b, c].some((z) => z < w) ? 10 : oldDownScore;
          expect([p.up, p.down]).toEqual(battle ? [0, 0] : [nearUp ? newUpScore : 0, nearDown ? newDownScore : 0]);
          if (oldUpScore && !p.up) removedUp++;
          if (oldDownScore && !p.down) removedDown++;
          if (p.up || p.down) scored++;
          if (pairs.length && !oldConflict && !battle && !p.up && !p.down) {
            expect(p.reason).toBe(nearUp || nearDown ? 'divergence' : 'distant');
          }
          expect(score(mirror(l))).toEqual([p.down, p.up]);
        }
      }
    }
    expect({ total, removedUp, removedDown, scored, conflicts, battles }).toEqual({
      total: 4480, removedUp: 475, removedDown: 475, scored: 960, conflicts: 0, battles: 60,
    });
  });
});
