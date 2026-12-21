import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0054: bolhas verdes e vermelhas do reservatório com cor sólida e viva, sem o efeito metálico.

const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');

function rule(selector: string): string {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}');
  const m = css.match(re);
  expect(m, selector).not.toBeNull();
  return m![1];
}

describe('bolhas verdes e vermelhas vivas', () => {
  it('verde sólido #15803d com borda #4ade80 de 2px', () => {
    const r = rule('.reservoir-bubble--up');
    expect(r).toMatch(/background:\s*#15803d;/);
    expect(r).toMatch(/border-color:\s*#4ade80;/);
    expect(r).toMatch(/border-width:\s*2px;/);
    expect(r).toMatch(/color:\s*#ffffff;/);
  });
  it('vermelho sólido #dc2626 com borda #f87171 de 2px', () => {
    const r = rule('.reservoir-bubble--down');
    expect(r).toMatch(/background:\s*#dc2626;/);
    expect(r).toMatch(/border-color:\s*#f87171;/);
    expect(r).toMatch(/border-width:\s*2px;/);
    expect(r).toMatch(/color:\s*#ffffff;/);
  });
  it('sem efeito metálico: sem gradiente, transparência no fundo ou sombra interna', () => {
    for (const s of ['.reservoir-bubble--up', '.reservoir-bubble--down']) {
      const r = rule(s);
      expect(r).not.toMatch(/gradient/);
      expect(r).not.toMatch(/background[^;]*rgba\(/);
      expect(r).not.toMatch(/inset/);
      expect(r).toMatch(/box-shadow:\s*0 1px 3px rgba\(0, 0, 0, 0\.45\);/);
    }
  });
  it('bolha neutra mantém o visual translúcido da spec 0052', () => {
    const base = rule('.reservoir-bubble');
    expect(base).toMatch(/radial-gradient/);
    expect(base).toMatch(/inset/);
    expect(css).not.toMatch(/\.reservoir-bubble--neutral\s*\{/);
  });
  it('transição de cor de 400 ms mantida', () => {
    expect(css).toContain('transition: transform 900ms cubic-bezier(0.22, 1, 0.36, 1), background 400ms ease, border-color 400ms ease;');
  });
});
