import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0109: o cabeçalho de "Volatilidade por Acumulação" mostra só "último ciclo HH:MM:SS"
// e o botão "×" fica no extremo direito superior do modal.
// Spec 0118: a tela foi removida; fica o teste de que os demais modais continuam usando reservoirMeta.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

describe('spec 0109: renderer', () => {
  it('os demais modais continuam usando reservoirMeta', () => {
    expect(renderer).toContain('reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt)');
  });
});
