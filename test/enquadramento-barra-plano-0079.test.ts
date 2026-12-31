import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0079: enquadramento da barra superior do plano cartesiano. Spec 0118: verificado no Plano cartesiano de Zonas e Acumulação.

const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
const rule = (sel: string) => {
  const at = css.lastIndexOf(sel + ' {');
  expect(at, sel).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('spec 0079: tabela de grupos isolada dos estilos globais', () => {
  it('a regra global table { width: 100% } continua existindo para a tabela principal', () => {
    expect(css).toContain('table { width: 100%; border-collapse: collapse; }');
  });

  it('#zone-chart-groups define width: auto e flex: none', () => {
    const r = rule('#zone-chart-groups');
    expect(r).toContain('width: auto');
    expect(r).toContain('flex: none');
    expect(css.lastIndexOf('#zone-chart-groups {')).toBeGreaterThan(css.indexOf('table { width: 100%'));
  });

  it('as células da tabela de grupos têm padding próprio', () => {
    const r = rule('#zone-chart-groups td');
    expect(r).toContain('padding: 0');
    expect(r).toContain('white-space: nowrap');
  });

  it('a linha da tabela de grupos não recebe o hover global', () => {
    expect(css).toContain('#zone-chart-groups tr:hover, #zone-chart-groups tbody tr:hover { background: none; }');
  });
});

describe('spec 0079: enquadramento da barra e do gráfico', () => {
  it('a barra não quebra linha', () => {
    expect(css).toContain('.stack-chart-toolbar { flex-wrap: nowrap; }');
    expect(css).toContain('.stack-chart-toolbar { flex: none; display: flex; align-items: center; gap: 12px; }');
  });

  it('o detalhamento de zonas ocupa a largura restante, com espaço para os contornos', () => {
    expect(css).toContain('.stack-chart-toolbar #zone-chart-selection { flex: 1; min-width: 0; }');
    expect(css).toContain('.stack-chart-selection { min-height: 48px; padding: 10px 6px; }');
    expect(css).toContain('overflow-x: auto; white-space: nowrap; }');
  });

  it('o gráfico ocupa a altura útil restante', () => {
    const r = rule('\n.stack-chart');
    expect(r).toContain('flex: 1');
    expect(r).toContain('min-height: 0');
  });
});
