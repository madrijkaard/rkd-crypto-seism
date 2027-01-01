import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0043: ícone clicável de Lateralização com percentual na linha de status,
// no lugar do check-box "Lateralização".
// Spec 0092: o botão de Lateralização e o seu filtro foram removidos; o check-box antigo continua fora.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));

describe('spec 0043: ícone de Lateralização (removido pela spec 0092)', () => {
  it('o módulo do ícone do botão não existe mais', () => {
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-share.ts'))).toBe(false);
  });
});

describe('spec 0043: botão na linha de status (removido pela spec 0092)', () => {
  it('o botão não está mais na linha de status, e Acumulação em 3 Zonas fica logo depois de Resistência', () => {
    expect(html).not.toContain('market-lateral');
    expect(html).not.toContain('lateral-toggle');
    const statusIds = [...status.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(statusIds.indexOf('market-resistance')).toBeGreaterThan(-1);
    expect(statusIds.indexOf('market-accumulation')).toBe(statusIds.indexOf('market-resistance') + 1);
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
  });

  it('o check-box "Lateralização" continua fora da linha de filtros e os outros continuam', () => {
    expect(html).not.toContain('repeated-zones-filter');
    expect(filter).not.toContain('Lateralização');
    expect(filter).not.toContain('id="sequential-zones-filter"');
    // Spec 0048: o check-box "Zona de Acumulação" virou o botão de mola na linha de status.
    expect(filter).not.toContain('id="adjacent-zones-filter"');
  });

  it('renderer não liga mais clique nem filtro da Lateralização', () => {
    expect(renderer).not.toContain('repeated-zones-filter');
    expect(renderer).not.toContain("'#market-lateral'");
    expect(renderer).not.toContain('lateralBtn');
    expect(renderer).not.toContain('repeatedZonesOnly');
    expect(renderer).not.toContain('renderLateralShare');
    expect(renderer).not.toContain('filterLateralTwice');
    expect(renderer).not.toMatch(/from '\.\/shared\/lateral-share\.js'/);
  });

  it('CSS: regras do botão removidas', () => {
    expect(css).not.toContain('.lateral-toggle');
  });
});
