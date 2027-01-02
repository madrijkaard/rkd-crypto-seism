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

const image: Layout[] = [
  [4, [7, 3, 2], [6, 1]],
  [4, [4, 3, 2], [6, 5]],
  [5, [5, 4, 3], [2, 1]],
  [4, [4, 3, 2], [7, 1]],
];

const latest: Layout[] = [
  [4, [7, 3, 2], [6, 5]],
  [4, [4, 3, 2], [6, 5]],
  [5, [5, 4, 3], [8, 1]],
  [4, [4, 3, 2], [7, 1]],
];
const twenty: Layout = [6, [4, 5, 3], [6, 1]];
const fifteen: Layout = [4, [7, 3, 2], [6, 5]];

describe('spec 0135: nova pontuação da Probabilidade de Alta ou Baixa', () => {
  it.each([
    ['alta imediatamente acima do azul mais alto, laranja do lado', 6, [4, 5, 3], [6, 1], 20, 0],
    ['alta imediatamente acima do azul mais alto, laranja acima', 6, [4, 5, 3], [8, 1], 20, 0],
    ['alta do lado do azul mais alto', 7, [6, 5, 7], [8, 1], 20, 0],
    ['baixa imediatamente abaixo do azul mais baixo, laranja do lado', 2, [4, 5, 3], [2, 8], 0, 20],
    ['baixa imediatamente abaixo do azul mais baixo, laranja abaixo', 2, [4, 5, 3], [1, 8], 0, 20],
    ['baixa do lado do azul mais baixo', 5, [6, 5, 7], [1, 8], 0, 20],
  ] as [string, number, number[], number[], number, number][])('%s: +20%% sem somar +15%%', (_name, w, blue, orange, up, down) => {
    expect(score([w, blue, orange])).toEqual([up, down]);
  });

  it.each([
    [6, [4, 5, 3], [1, 2]],
    [7, [6, 5, 7], [1, 2]],
    [2, [4, 5, 3], [7, 8]],
    [2, [3, 4, 5], [7, 8]],
    [5, [6, 5, 7], [7, 8]],
  ] as Layout[])('não pontua divergência: branco Z%s, azuis %j, laranjas %j', (w, blue, orange) => {
    expect(btcPanoramaColumnProbability(col([w, blue, orange]))).toEqual({
      up: 0, down: 0, rules: [], reason: 'divergence',
    });
  });

  it('não dá baixa somente porque há laranja acima do branco imediatamente abaixo dos 3 azuis', () => {
    const l: Layout = [2, [4, 5, 3], [7, 8]];
    expect(score(l)).toEqual([0, 0]);
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(snap([l, l, l, l])))).toContain(
      '15min: sem pontuação (divergência: nenhum círculo laranja confirma o sentido)',
    );
  });

  it('reproduz a captura mais recente: 70% de alta e 0% de baixa, desde a spec 0144', () => {
    const p = btcPanoramaProbability(snap(latest));
    expect(p.columns.map((c) => [c.label, c.up, c.down, c.reason])).toEqual([
      ['15min', 10, 0, 'up'],
      ['30min', 20, 0, 'up'],
      ['1h', 20, 0, 'up'],
      ['4h', 20, 0, 'up'],
    ]);
    expect(shown(snap(latest))).toBe('70% / 0%');
    expect(btcPanoramaProbabilityTooltip(p)).toBe([
      'Probabilidade de Alta ou Baixa',
      'Probabilidade de alta: 70% · Indecisão: 30% · Probabilidade de baixa: 0%',
      '15min: alta +10% (azul à frente)',
      '30min: alta +20%',
      '1h: alta +20%',
      '4h: alta +20%',
      'Cada tempo gráfico vale +15%, ou +10% quando há um círculo azul à frente no sentido indicado, ou +20% com 3 zonas mais ativas vizinhas e o preço atual na extremidade ou imediatamente fora delas. Máximo: 80%. Indecisão é o que falta para 100%: 100% − alta − baixa.',
      'Clique para abrir',
    ].join('\n'));
  });

  it('mostra +10% e +20% de baixa na dica, inclusive com dados desatualizados', () => {
    const s = snap([mirror(fifteen), mirror(twenty), mirror(twenty), mirror(fifteen)]);
    s.columns[1] = { ...s.columns[1], stale: true };
    const text = btcPanoramaProbabilityTooltip(btcPanoramaProbability(s));
    expect(text).toContain('15min: baixa +10% (azul à frente)');
    expect(text).toContain('30min: baixa +20% · desatualizado');
    expect(text).not.toContain('+25%');
  });

  it('dá +10% com somente dois azuis vizinhos e um azul à frente', () => {
    const cases: Layout[] = [
      fifteen,
      [4, [3, 2, 8], [4, 7]],
      [3, [3, 2, 8], [5, 7]],
    ];
    for (const l of cases) {
      expect(score(l)).toEqual([10, 0]);
      expect(score(mirror(l))).toEqual([0, 10]);
    }
    const free: Layout = [4, [4, 3, 1], [8, 7]];
    expect(score(free)).toEqual([15, 0]);
    expect(score(mirror(free))).toEqual([0, 15]);
  });

  it('não pontua com o branco afastado do grupo nem no meio dos 3 azuis (spec 0147)', () => {
    expect(score([7, [3, 4, 5], [8, 1]])).toEqual([0, 0]);
    expect(score([2, [4, 5, 6], [1, 8]])).toEqual([0, 0]);
    expect(score([4, [3, 4, 5], [7, 8]])).toEqual([0, 0]);
    expect(score([4, [3, 4, 5], [1, 2]])).toEqual([0, 0]);
    expect(score([8, [3, 4, 5], [8, 1]])).toEqual([0, 0]);
  });

  it('mantém o cenário de batalha sem pontuação (spec 0147)', () => {
    const conflict: Layout = [4, [3, 4, 5], [2, 7]];
    expect(btcPanoramaColumnProbability(col(conflict))).toEqual({
      up: 0, down: 0, rules: [], reason: 'battle',
    });
    expect(shown(snap([conflict, twenty, mirror(twenty), fifteen]))).toBe('30% / 20%');
  });

  it('não cria conflito com o branco nas extremidades e laranjas dos dois lados', () => {
    expect(score([5, [3, 4, 5], [8, 1]])).toEqual([20, 0]);
    expect(score([3, [3, 4, 5], [8, 1]])).toEqual([0, 20]);
  });

  it('soma quatro colunas de +20% até 80%, quatro de +15% até 60% e quatro de +10% até 40%', () => {
    expect(shown(snap([twenty, twenty, twenty, twenty]))).toBe('80% / 0%');
    expect(shown(snap([twenty, twenty, twenty, twenty].map(mirror)))).toBe('0% / 80%');
    expect(shown(snap([fifteen, fifteen, fifteen, fifteen]))).toBe('40% / 0%');
    expect(shown(snap([fifteen, fifteen, fifteen, fifteen].map(mirror)))).toBe('0% / 40%');
    const free: Layout = [4, [4, 3, 1], [8, 7]];
    expect(shown(snap([free, free, free, free]))).toBe('60% / 0%');
    expect(shown(snap([free, free, free, free].map(mirror)))).toBe('0% / 60%');
  });

  it('soma alta e baixa independentemente', () => {
    expect(shown(snap([twenty, fifteen, mirror(twenty), mirror(fifteen)]))).toBe('30% / 30%');
  });

  it('mantém traços durante o carregamento e zero nas situações sem pontuação', () => {
    expect(shown(undefined)).toBe('— / —');
    const s = snap(latest);
    s.columns[3] = { ...BTC_PANORAMA_COLUMNS[3], status: 'loading' };
    expect(shown(s)).toBe('— / —');
    expect(btcPanoramaColumnProbability(col([-1, [3, 4, 5], [1, 8]])).reason).toBe('outside');
    expect(btcPanoramaColumnProbability(col([4, [1, 4, 7], [2, 8]])).reason).toBe('inconclusive');
  });

  it('preserva o sentido de todas as combinações e limita cada coluna', () => {
    const zs = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const a of zs) for (const b of zs) for (const c of zs) {
      if (!(a < b && b < c)) continue;
      for (const o1 of zs) for (const o2 of zs) {
        if (!(o1 < o2) || [a, b, c].includes(o1) || [a, b, c].includes(o2)) continue;
        for (const w of zs) {
          const l: Layout = [w, [a, b, c], [o1, o2]];
          const p = btcPanoramaColumnProbability(col(l));
          expect([0, 10, 15, 20]).toContain(p.up);
          expect([0, 10, 15, 20]).toContain(p.down);
          expect(p.up * p.down).toBe(0);
          expect(score(mirror(l))).toEqual([p.down, p.up]);
          const three = b === a + 1 && c === b + 1;
          if (p.up === 20) expect(three && (w === c || w === c + 1) && [o1, o2].some((o) => o >= w)).toBe(true);
          if (p.down === 20) expect(three && (w === a || w === a - 1) && [o1, o2].some((o) => o <= w)).toBe(true);
        }
      }
    }
  });
});
