import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { accumulationLevel, isNearSignalInAccumulationReservoir } from '../app/shared/accumulation-reservoir';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0111: em "Volatilidade por Acumulação", o texto do círculo fica em azul claro vivo quando a cripto está
// a 1 zona de entrar em sinal de compra ou venda (mesma regra do Reservatório de Zona de Acumulação).
// Spec 0118: a tela foi removida; ficam os testes da regra de proximidade e a preservação do plano de zonas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');


const row = (symbol: string, zone: number, mostActiveZones: number[], leastActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone,
  mostActiveZones,
  leastActiveZones,
});

function body(name: string): string {
  const start = renderer.indexOf('function ' + name + '(): void {');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\nfunction ', start + 1);
  return renderer.slice(start, end === -1 ? undefined : end);
}

describe('spec 0111: regra de proximidade de sinal reaproveitada', () => {
  it('nível 5 a 1 zona de sinal de compra', () => {
    const r = row('AUSDT', 6, [3, 4, 5], [7, 1]);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
    expect(accumulationLevel(r)).toBe(5);
  });

  it('nível 1 a 1 zona de sinal de venda', () => {
    const r = row('AUSDT', 3, [4, 5, 6], [2, 8]);
    expect(isNearSignalInAccumulationReservoir(r)).toBe(true);
    expect(accumulationLevel(r)).toBe(1);
  });

  it('longe das 2 menos ativas: false', () => {
    expect(isNearSignalInAccumulationReservoir(row('AUSDT', 6, [3, 4, 5], [8, 1]))).toBe(false);
  });
});

describe('spec 0111: preservação', () => {
  it('não altera renderZoneChart()', () => {
    const zone = body('renderZoneChart');
    expect(zone).not.toContain('isNearSignalInAccumulationReservoir');
    expect(zone).not.toContain('near-signal');
    expect(zone).not.toContain('nearSignal');
    expect(zone).toContain('const tip = zoneChartPointTooltip(p);');
  });
});
