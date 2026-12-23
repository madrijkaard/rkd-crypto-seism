import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  accumulationLevel,
  accumulationReservoirEntries,
  isNearSignalInAccumulationReservoir,
} from '../app/shared/accumulation-reservoir';
import { marketSignal } from '../app/shared/market-signal';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0060: no Reservatório de Zona de Acumulação, só nos níveis 5 e 1, o nome da cripto fica em azul escuro
// quando a zona atual é vizinha imediata de uma das 2 zonas menos ativas do mesmo lado das 3 mais ativas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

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

describe('spec 0060: nível 5 a 1 zona de sinal de compra', () => {
  it('vizinha imediata acima (3 mais ativas [3, 4, 5], zona 6, 2 menos ativas [7, 1])', () => {
    const r = row('AUSDT', 6, [3, 4, 5], [7, 1]);
    expect(accumulationLevel(r)).toBe(5);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
  });

  it('vizinha imediata abaixo (zona 7, 2 menos ativas [6, 1])', () => {
    const r = row('AUSDT', 7, [3, 4, 5], [6, 1]);
    expect(accumulationLevel(r)).toBe(5);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
  });

  it('vale para qualquer ordem das 3 mais ativas e das 2 menos ativas', () => {
    for (const top of permutations([3, 4, 5])) {
      for (const bottom of permutations([7, 1])) expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, top, bottom))).toBe(true);
    }
  });

  it('distância >= 2 de todas as 2 menos ativas: false', () => {
    const r = row('AUSDT', 6, [3, 4, 5], [8, 1]);
    expect(accumulationLevel(r)).toBe(5);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(false);
  });

  it('vizinha imediata que não fica acima das 3 mais ativas não conta (dados sintéticos)', () => {
    // Bloco [6, 7, 8], zona 5: nível 1 na prática; com zona 6 seria nível 2. Vizinha 5 de zona 6 está dentro do bloco.
    const r = row('AUSDT', 6, [6, 7, 8], [5, 1]);
    expect(accumulationLevel(r)).toBe(2);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(false);
  });
});

describe('spec 0060: nível 1 a 1 zona de sinal de venda', () => {
  it('vizinha imediata abaixo (3 mais ativas [4, 5, 6], zona 3, 2 menos ativas [2, 8])', () => {
    const r = row('AUSDT', 3, [4, 5, 6], [2, 8]);
    expect(accumulationLevel(r)).toBe(1);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
  });

  it('vizinha imediata acima (zona 2, 2 menos ativas [3, 8])', () => {
    const r = row('AUSDT', 2, [4, 5, 6], [3, 8]);
    expect(accumulationLevel(r)).toBe(1);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
  });

  it('distância >= 2 de todas as 2 menos ativas: false', () => {
    const r = row('AUSDT', 2, [4, 5, 6], [8, 7]);
    expect(accumulationLevel(r)).toBe(1);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(false);
    const r2 = row('AUSDT', 1, [5, 6, 7], [3, 8]);
    expect(accumulationLevel(r2)).toBe(1);
    expect(isNearSignalInAccumulationReservoir(r2)).toBe(false);
  });
});

describe('spec 0060: níveis 2, 3 e 4 nunca recebem o destaque', () => {
  it('mesmo com a zona atual vizinha de uma das 2 menos ativas', () => {
    const l4 = row('AUSDT', 6, [4, 6, 5], [7, 1]);
    const l3 = row('AUSDT', 5, [4, 6, 5], [6, 4]);
    const l2 = row('AUSDT', 4, [4, 6, 5], [3, 8]);
    expect(accumulationLevel(l4)).toBe(4);
    expect(accumulationLevel(l3)).toBe(3);
    expect(accumulationLevel(l2)).toBe(2);
    expect(isNearSignalInAccumulationReservoir(l4)).toBe(false);
    expect(isNearSignalInAccumulationReservoir(l3)).toBe(false);
    expect(isNearSignalInAccumulationReservoir(l2)).toBe(false);
  });
});

describe('spec 0060: criptos com sinal, dados inválidos e não elegíveis', () => {
  it('Touro e Urso já têm sinal e ficam fora: false', () => {
    const bull = row('BULLUSDT', 6, [3, 4, 5], [6, 7]);
    const bear = row('BEARUSDT', 3, [4, 5, 6], [3, 2]);
    expect(marketSignal(bull)).toBe('bull');
    expect(marketSignal(bear)).toBe('bear');
    expect(isNearSignalInAccumulationReservoir(bull)).toBe(false);
    expect(isNearSignalInAccumulationReservoir(bear)).toBe(false);
  });

  it('leastActiveZones ausente, com quantidade diferente de 2 ou com zona inválida: false', () => {
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], undefined))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], []))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [7]))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [7, 1, 2]))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [7, 9]))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [7, 0]))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [7, 6.5]))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 3, [4, 5, 6], [2]))).toBe(false);
  });

  it('linhas não elegíveis: false', () => {
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 5, 7], [7, 1]))).toBe(false);
    for (const st of ['error', 'unavailable', 'loading'] as RowStatus[]) {
      expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [7, 1], st))).toBe(false);
    }
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', undefined, [3, 4, 5], [7, 1]))).toBe(false);
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 9, [3, 4, 5], [8, 1]))).toBe(false);
  });

  it('não altera a linha recebida nem a elegibilidade do reservatório', () => {
    const r = row('AUSDT', 6, [3, 4, 5], undefined);
    const copy = JSON.parse(JSON.stringify(r));
    expect(isNearSignalInAccumulationReservoir(r)).toBe(false);
    expect(r).toEqual(copy);
    // Sem dados das 2 menos ativas a cripto continua no reservatório, só sem o destaque.
    expect(accumulationReservoirEntries([r]).map((e) => e.zone)).toEqual([5]);
  });
});

describe('spec 0060: renderer e CSS', () => {
  const accStart = renderer.indexOf('function renderAccumulationReservoir');
  const accEnd = renderer.indexOf('function openAccumulationReservoir');
  const accBlock = renderer.slice(accStart, accEnd);

  it('renderAccumulationReservoir aplica a classe com base em isNearSignalInAccumulationReservoir', () => {
    expect(renderer).toContain('isNearSignalInAccumulationReservoir,');
    expect(accBlock).toContain('const rowOf = new Map(snap.rows.map((r) => [r.symbol, r]));');
    expect(accBlock).toContain('isNearSignalInAccumulationReservoir(row)');
    expect(accBlock).toContain("el.classList.toggle('reservoir-bubble--near-signal', isNearSignal);");
  });

  it('a dica ganha o complemento de compra (nível 5) ou venda (nível 1)', () => {
    expect(accBlock).toContain("(isNearSignal ? (level === 5 ? ' · A 1 zona de sinal de compra' : ' · A 1 zona de sinal de venda') : '')");
  });

  it('o reservatório de 8 zonas não usa a classe', () => {
    const zoneStart = renderer.indexOf('function renderReservoir(');
    const zoneEnd = renderer.indexOf('function openReservoir(');
    expect(zoneStart).toBeGreaterThan(-1);
    expect(renderer.slice(zoneStart, zoneEnd)).not.toContain('near-signal');
    expect((renderer.match(/reservoir-bubble--near-signal/g) ?? []).length).toBe(1);
  });

  it('o CSS define o azul claro vivo (spec 0061) depois de --up e --down, sem mexer em fundo e borda', () => {
    const rule = css.match(/\.reservoir-bubble\.reservoir-bubble--near-signal\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    const body = rule![1];
    expect(body).toMatch(/color:\s*#38bdf8/);
    expect(body).toMatch(/font-weight:\s*700/);
    expect(body).toMatch(/text-shadow:\s*0 1px 2px rgba\(0, 0, 0, 0\.85\)/);
    expect(body).not.toMatch(/background|border/);
    const at = css.indexOf('.reservoir-bubble.reservoir-bubble--near-signal');
    expect(at).toBeGreaterThan(css.indexOf('.reservoir-bubble--up {'));
    expect(at).toBeGreaterThan(css.indexOf('.reservoir-bubble--down {'));
  });
});

