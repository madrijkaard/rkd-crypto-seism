import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0111: texto azul de proximidade de sinal em "Volatilidade por Acumulação".
// Spec 0118: a tela foi removida. Spec 0119: a regra foi removida; fica a preservação do plano de zonas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');

function body(name: string): string {
  const start = renderer.indexOf('function ' + name + '(): void {');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\nfunction ', start + 1);
  return renderer.slice(start, end === -1 ? undefined : end);
}

describe('spec 0111: preservação', () => {
  it('não altera renderZoneChart()', () => {
    const zone = body('renderZoneChart');
    expect(zone).not.toContain('isNearSignalInAccumulationReservoir');
    expect(zone).not.toContain('near-signal');
    expect(zone).not.toContain('nearSignal');
    expect(zone).toContain('const tip = zoneChartPointTooltip(p);');
  });
});
