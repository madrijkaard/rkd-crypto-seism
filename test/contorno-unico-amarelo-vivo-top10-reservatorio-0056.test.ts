import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0056: contorno único amarelo vivo nas bolhas do top 10 por marketcap.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

function rule(selector: string): string {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}');
  const m = css.match(re);
  expect(m, selector).not.toBeNull();
  return m![1];
}

describe('contorno único amarelo do top 10', () => {
  const top = () => rule('.reservoir-bubble.reservoir-bubble--top10');
  it('borda única amarela viva #ffe600 de 3px, com !important', () => {
    expect(top()).toMatch(/border-color:\s*#ffe600 !important;/);
    expect(top()).toMatch(/border-style:\s*solid;/);
    expect(top()).toMatch(/border-width:\s*3px;/);
  });
  it('sem outline, acabando com o duplo contorno', () => {
    expect(top()).not.toMatch(/outline/);
  });
  it('brilho amarelo suave externo junto à sombra externa atual, sem sombra interna', () => {
    expect(top()).toMatch(/box-shadow:\s*0 1px 3px rgba\(0, 0, 0, 0\.45\), 0 0 8px 1px rgba\(255, 230, 0, 0\.75\);/);
    expect(top()).not.toMatch(/inset/);
  });
  it('não altera fundo nem cor do texto', () => {
    expect(top()).not.toMatch(/background|(^|[^-])color:/);
  });
  it('bordas verde e vermelha das bolhas fora do top 10 mantidas', () => {
    expect(rule('.reservoir-bubble--up')).toMatch(/border-color:\s*#4ade80;/);
    expect(rule('.reservoir-bubble--down')).toMatch(/border-color:\s*#f87171;/);
    expect(rule('.reservoir-bubble--up')).toMatch(/background:\s*#15803d;/);
    expect(rule('.reservoir-bubble--down')).toMatch(/background:\s*#dc2626;/);
  });
  it('renderer continua aplicando a classe do top 10', () => {
    expect(renderer).toContain("el.classList.toggle('reservoir-bubble--top10', isTop)");
  });
});
