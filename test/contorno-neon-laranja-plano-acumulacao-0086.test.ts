import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0086: o contorno da região de 20 a 40 zonas, entre 0% e 40% de Acumulação, no Plano cartesiano da Acumulação passa de neon branco para neon laranja.
// Spec 0118: a tela foi removida; ficam os testes de preservação das outras telas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');

const rule = (selector: string): string => {
  const at = css.indexOf('\n' + selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

const NEON_WHITE = 'box-shadow: 0 0 0 1.5px #fff, 0 0 6px 2px rgba(255, 255, 255, 0.9), 0 0 12px 4px rgba(255, 255, 255, 0.45)';

describe('spec 0086: preservação', () => {
  it('o contorno laranja do plano de zonas (spec 0084) continua igual', () => {
    expect(rule('.zone-chart-highlight--down')).toContain('#ff9f1c');
  });

  it('os contornos brancos das zonas no "Detalhe" continuam brancos', () => {
    expect(rule('.tt-path .zone-badge.zone-aura')).toContain(NEON_WHITE);
  });
});
