import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0074: preenchimento total do modal do plano cartesiano. Spec 0118: a tela "Volatilidade por Acumulação" foi removida; ficam os testes de preenchimento compartilhados.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');

describe('spec 0074: preenchimento total do modal', () => {
  it('.stack-chart ocupa o espaço disponível, sem height 100% nem trava de 320px', () => {
    const rule = css.match(/\n\.stack-chart \{[^}]*\}/)![0];
    expect(rule).toContain('flex: 1');
    expect(rule).toContain('min-height: 0');
    expect(rule).not.toContain('height: 100%');
    expect(rule).not.toContain('320px');
  });

  it('os corpos dos reservatórios continuam iguais', () => {
    expect(css).toContain('#reservoir-body,#accumulation-reservoir-body{flex:1;padding:14px 18px 18px;min-height:0}');
  });
});
