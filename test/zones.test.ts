import { describe, it, expect } from 'vitest';
import { analyzeZones, dedupePath, getZone, sinceExtremePercent, zoneLimits } from '../app/zones/zones';
import { ZONE_COLORS, zoneColor } from '../app/shared/zone-colors';
import type { Candle } from '../app/candles/candle';
import { candle } from './helpers';

/** Monta candles a partir de [high, low, close] em ordem cronológica (o último é o candle aberto). */
function bars(hlc: [number, number, number][]): Candle[] {
  return hlc.map(([high, low, close], i) => candle(i, { open: close, high, low, close, isClosed: i < hlc.length - 1 }));
}

describe('zoneLimits', () => {
  it('9 limites crescentes, extremos exatos e mesma razão (mesma distância percentual) entre zonas', () => {
    const l = zoneLimits(100, 400);
    expect(l).toHaveLength(9);
    expect(l[0]).toBe(100);
    expect(l[8]).toBe(400);
    const ratio = Math.pow(4, 1 / 8);
    for (let k = 0; k < 8; k++) expect(l[k + 1] / l[k]).toBeCloseTo(ratio, 12);
    // igual à fórmula de espaçamento uniforme no log
    for (let k = 0; k <= 8; k++) expect(l[k]).toBeCloseTo(Math.exp(Math.log(100) + (k * (Math.log(400) - Math.log(100))) / 8), 9);
    // meio logarítmico = média geométrica
    expect(l[4]).toBeCloseTo(200, 9);
  });
});

describe('getZone', () => {
  const l = zoneLimits(100, 400);
  it('mínima é Z1 e máxima é Z8', () => {
    expect(getZone(100, l)).toBe(1);
    expect(getZone(400, l)).toBe(8);
  });
  it('preço exatamente num limite interno fica na zona de baixo (primeira que satisfaz)', () => {
    for (let k = 1; k <= 7; k++) expect(getZone(l[k], l)).toBe(k);
  });
  it('preço logo acima de um limite fica na zona de cima', () => {
    expect(getZone(l[4] * 1.000001, l)).toBe(5);
    expect(getZone(200 * 0.999999, l)).toBe(4);
  });
  it('fora do intervalo devolve -1', () => {
    expect(getZone(99.99, l)).toBe(-1);
    expect(getZone(400.01, l)).toBe(-1);
  });
});

describe('analyzeZones', () => {
  it('extremos, índices no estilo Pine (0 = candle atual), zona atual e caminho', () => {
    // cronológico: i=4 (mais antigo) … i=0 (atual)
    const c = bars([
      [150, 120, 140], // i=4
      [400, 300, 350], // i=3 topo
      [300, 100, 120], // i=2 fundo
      [180, 110, 170], // i=1
      [210, 160, 205], // i=0 atual
    ]);
    const a = analyzeZones(c, 5)!;
    expect(a.priceMax).toBe(400);
    expect(a.priceMin).toBe(100);
    expect(a.idxMax).toBe(3);
    expect(a.idxMin).toBe(2);
    expect(a.lastWasTop).toBe(false);
    expect(a.candlesSinceLastLimit).toBe(2);
    expect(a.currentClose).toBe(205);
    expect(a.currentZone).toBe(getZone(205, a.limits));
    expect(a.currentZone).toBe(5);
    // caminho do fundo (i=2) até o atual: 120, 170, 205
    expect(a.path).toEqual([120, 170, 205].map((p) => getZone(p, a.limits)));
  });

  it('empate na máxima: vale a ocorrência mais antiga (atribuição sobrescreve no loop do Pine)', () => {
    const c = bars([
      [500, 200, 300], // i=3 topo antigo
      [300, 100, 150], // i=2 fundo
      [500, 250, 400], // i=1 topo empatado (mais recente)
      [450, 300, 420], // i=0
    ]);
    const a = analyzeZones(c, 4)!;
    expect(a.idxMax).toBe(3);
    expect(a.idxMin).toBe(2);
    expect(a.lastWasTop).toBe(false); // o topo "novo" só empatou, não rompeu
  });

  it('empate na mínima: vale a ocorrência mais antiga', () => {
    const c = bars([
      [300, 100, 150], // i=3
      [500, 200, 450], // i=2 topo
      [300, 100, 120], // i=1 fundo empatado
      [250, 150, 200], // i=0
    ]);
    const a = analyzeZones(c, 4)!;
    expect(a.idxMin).toBe(3);
    expect(a.idxMax).toBe(2);
    expect(a.lastWasTop).toBe(true);
    expect(a.candlesSinceLastLimit).toBe(2);
  });

  it('idxMax == idxMin (mesmo candle com máxima e mínima) conta como fundo', () => {
    const c = bars([
      [200, 150, 180],
      [500, 100, 300], // i=1: topo e fundo no mesmo candle
      [320, 280, 300],
    ]);
    const a = analyzeZones(c, 3)!;
    expect(a.idxMax).toBe(1);
    expect(a.idxMin).toBe(1);
    expect(a.lastWasTop).toBe(false);
    expect(a.candlesSinceLastLimit).toBe(1);
  });

  it('extremo no candle atual: caminho com uma zona só (Z8 em topo novo, Z1 em fundo novo)', () => {
    const top = analyzeZones(bars([[200, 100, 150], [180, 120, 160], [300, 150, 300]]), 3)!;
    expect(top.lastWasTop).toBe(true);
    expect(top.candlesSinceLastLimit).toBe(0);
    expect(top.path).toEqual([8]);
    const bottom = analyzeZones(bars([[200, 100, 150], [180, 120, 160], [170, 50, 50]]), 3)!;
    expect(bottom.lastWasTop).toBe(false);
    expect(bottom.path).toEqual([1]);
  });

  it('usa só os últimos lookback candles', () => {
    const c = bars([[1000, 1, 500], [200, 100, 150], [180, 120, 160]]);
    const a = analyzeZones(c, 2)!;
    expect(a.priceMax).toBe(200);
    expect(a.priceMin).toBe(100);
    expect(a.lookback).toBe(2);
  });

  it('janela vazia ou preços inválidos devolvem undefined', () => {
    expect(analyzeZones([], 200)).toBeUndefined();
    expect(analyzeZones(bars([[0, 0, 0]]), 1)).toBeUndefined();
  });

  it('confere com uma implementação independente em 200 candles aleatórios', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    let p = 100;
    const hlc: [number, number, number][] = [];
    for (let i = 0; i < 200; i++) {
      const o = p;
      p = Math.max(1, p * (1 + (rnd() - 0.5) * 0.04));
      const hi = Math.max(o, p) * (1 + rnd() * 0.01);
      const lo = Math.min(o, p) * (1 - rnd() * 0.01);
      hlc.push([hi, lo, p]);
    }
    const c = bars(hlc);
    const a = analyzeZones(c, 200)!;
    // independente: cronológico, ocorrência mais antiga = menor índice cronológico
    const highs = hlc.map((x) => x[0]);
    const lows = hlc.map((x) => x[1]);
    const max = Math.max(...highs);
    const min = Math.min(...lows);
    const chronMax = highs.indexOf(max);
    const chronMin = lows.indexOf(min);
    const isTop = chronMax > chronMin; // topo mais recente que o fundo
    const extremeChron = isTop ? chronMax : chronMin;
    const lim = Array.from({ length: 9 }, (_, k) => Math.exp(Math.log(min) + (k * (Math.log(max) - Math.log(min))) / 8));
    const zoneOf = (x: number) => Math.min(8, Math.max(1, 1 + Math.floor((Math.log(x) - Math.log(min)) / ((Math.log(max) - Math.log(min)) / 8))));
    expect(a.lastWasTop).toBe(isTop);
    expect(a.candlesSinceLastLimit).toBe(199 - extremeChron);
    a.limits.forEach((v, k) => expect(v).toBeCloseTo(lim[k], 9));
    expect(a.currentZone).toBe(zoneOf(hlc[199][2]));
    const path: number[] = [];
    for (let i = extremeChron; i < 200; i++) {
      const z = zoneOf(hlc[i][2]);
      if (path[path.length - 1] !== z) path.push(z);
    }
    expect(a.path).toEqual(path);
  });
});

describe('percentual desde o extremo e caminho', () => {
  it('(candlesSinceLastLimit + 1) / candleCount * 100', () => {
    expect(sinceExtremePercent(0, 200)).toBe(0.5);
    expect(sinceExtremePercent(36, 200)).toBe(18.5);
    expect(sinceExtremePercent(199, 200)).toBe(100);
  });
  it('remove repetições seguidas e -1, mantendo idas e voltas', () => {
    expect(dedupePath([1, 1, 2, 2, 1, -1, 1, 2, 3, 4, 5, 5, 4, 3, 4])).toEqual([1, 2, 1, 2, 3, 4, 5, 4, 3, 4]);
    expect(dedupePath([])).toEqual([]);
  });
  it('cores das zonas iguais às do Pine Script', () => {
    expect(ZONE_COLORS[1]).toBe('rgb(180, 0, 0)');
    expect(ZONE_COLORS[2]).toBe('rgb(200, 80, 0)');
    expect(ZONE_COLORS[3]).toBe('rgb(180, 150, 0)');
    expect(ZONE_COLORS[4]).toBe('rgb(120, 160, 0)');
    expect(ZONE_COLORS[5]).toBe('rgb(60, 160, 60)');
    expect(ZONE_COLORS[6]).toBe('rgb(0, 180, 100)');
    expect(ZONE_COLORS[7]).toBe('rgb(0, 160, 180)');
    expect(ZONE_COLORS[8]).toBe('rgb(0, 100, 200)');
    expect(zoneColor(-1)).toMatch(/^rgb/);
  });
});
