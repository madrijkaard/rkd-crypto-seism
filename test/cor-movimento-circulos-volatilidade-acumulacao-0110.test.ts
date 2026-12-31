import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0110: círculos de "Volatilidade por Acumulação" coloridos conforme o último movimento
// entre zonas (verde subiu, vermelho caiu, neutro sem movimento observado).
// Spec 0118: a tela foi removida; ficam os testes de que o plano de zonas não usa cores de movimento
// e de atualização e reinício do movementTracker.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

function body(name: string): string {
  const start = renderer.indexOf('function ' + name + '(): void {');
  expect(start, name).toBeGreaterThan(-1);
  const end = renderer.indexOf('\nfunction ', start + 1);
  return renderer.slice(start, end === -1 ? undefined : end);
}

describe('spec 0110: preservação', () => {
  it('não altera renderZoneChart()', () => {
    const zone = body('renderZoneChart');
    expect(zone).not.toContain('movementTracker');
    expect(zone).not.toContain('stack-chart-circle--up');
    expect(zone).not.toContain('stack-chart-circle--down');
    expect(zone).toContain('const tip = zoneChartPointTooltip(p);');
  });

  it('o movementTracker é atualizado a cada snapshot e reiniciado ao trocar o tempo gráfico', () => {
    expect(renderer).toContain('movementTracker.setTimeframe(snap.timeframe);');
    expect(renderer).toContain('movementTracker.update(snap.rows);');
  });
});
