import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LATERAL_ICON } from '../app/shared/lateral-share';
// Spec 0050: o botão de Lateralização passou a usar o filtro de pelo menos 2 ocorrências.
import { filterLateralTwice } from '../app/shared/lateral-occurrences';

// Spec 0043: ícone clicável de Lateralização com percentual na linha de status,
// no lugar do check-box "Lateralização".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));


describe('spec 0043: ícone de Lateralização', () => {
  it('é um SVG 24×24 com o medidor de agulha central (spec 0070) e aria-hidden', () => {
    expect(LATERAL_ICON).toMatch(/^<svg /);
    expect(LATERAL_ICON).toContain('width="24" height="24"');
    // Spec 0070: a Lateralização passa a mostrar o medidor com agulha central branca.
    expect(LATERAL_ICON).toContain('#ef5350');
    expect(LATERAL_ICON).toContain('#26a69a');
    expect(LATERAL_ICON).toContain('#ffffff');
    expect(LATERAL_ICON).not.toContain('#38bdf8');
    expect(LATERAL_ICON).not.toContain('<rect ');
    expect(LATERAL_ICON.match(/<path /g)).toHaveLength(3);
    expect(LATERAL_ICON).toContain('<polygon points="11,18.6 12,10.8 13,18.6" fill="#ffffff"/>');
    expect(LATERAL_ICON).toContain('aria-hidden="true"');
  });
});

describe('spec 0043: botão na linha de status', () => {
  it('é um botão com aria-pressed="false", entre Resistência e a previsão do tempo', () => {
    expect(status).toContain('<button type="button" id="market-lateral" class="signal-share lateral-toggle" aria-pressed="false"');
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-overbought', 'market-oversold', 'market-lateral', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
    expect(html.match(/id="market-lateral"/g)).toHaveLength(1);
    expect(status).toContain('id="market-lateral-icon"');
    // Spec 0051: o percentual saiu do botão de Lateralização. Spec 0069: o percentual voltou.
    expect(status).toContain('market-lateral-pct');
  });

  it('o check-box "Lateralização" saiu da linha de filtros e os outros continuam', () => {
    expect(html).not.toContain('repeated-zones-filter');
    expect(filter).not.toContain('Lateralização');
    expect(filter).not.toContain('id="sequential-zones-filter"');
    // Spec 0048: o check-box "Zona de Acumulação" virou o botão de mola na linha de status.
    expect(filter).not.toContain('id="adjacent-zones-filter"');
  });

  it('renderer liga o clique ao filtro, sem referenciar o check-box antigo', () => {
    expect(renderer).not.toContain('repeated-zones-filter');
    expect(renderer).toContain("'#market-lateral'");
    expect(renderer).toContain("lateralBtn.addEventListener('click', () => {");
    expect(renderer).toContain('repeatedZonesOnly = !repeatedZonesOnly;');
    expect(renderer).toContain("lateralBtn.setAttribute('aria-pressed', String(repeatedZonesOnly));");
    expect(renderer).toContain('lateralIcon.innerHTML = LATERAL_ICON;');
    // Spec 0051: sem percentual, não havia mais renderLateral. Spec 0069: renderLateralShare atualiza o percentual.
    expect(renderer).toContain('renderLateralShare(snap.rows);');
    // Spec 0050: a etapa da Lateralização passou a usar o filtro de pelo menos 2 ocorrências.
    expect(renderer).toContain('const repeatedFiltered = filterLateralTwice(textFiltered, repeatedZonesOnly);');
    expect(renderer).toMatch(/from '\.\.\/shared\/lateral-share\.js'/);
    const mod = read('app', 'shared', 'lateral-share.ts');
    // Spec 0051: lateral-share.ts guarda só o ícone.
    expect(mod).toContain('export const LATERAL_ICON');
    expect(mod).not.toContain('lateralShare');
  });

  it('CSS: botão com cursor pointer e estado ativo em âmbar', () => {
    expect(css).toMatch(/\.lateral-toggle\s*\{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(/\.lateral-toggle\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--yellow\)/);
  });
});
