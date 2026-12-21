import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LATERAL_ICON, lateralShare, lateralShareTooltip } from '../app/shared/lateral-share';
// Spec 0050: o botão de Lateralização passou a usar o filtro de pelo menos 2 ocorrências.
import { filterLateralTwice } from '../app/shared/lateral-occurrences';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0043: ícone clicável de Lateralização com percentual na linha de status,
// no lugar do check-box "Lateralização".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));

const REP5 = [2, 3, 2, 3, 2, 3, 2, 3, 2, 3]; // alterna 5 vezes
const REP4 = [2, 3, 2, 3, 2, 3, 2, 3, 2]; // só 4 vezes
const TWICE = [...REP5, 6, ...REP5]; // duas ocorrências separadas por Z6 (spec 0050)

const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (symbol: string, st: RowStatus): MonitorRow => ({ symbol, status: st, path: TWICE });

describe('spec 0043: percentual de Lateralização (spec 0050: conta só 2+ ocorrências)', () => {
  it('conta as linhas ok em Lateralização sobre o total de linhas ok', () => {
    const rows = [ok('A', TWICE), ok('B', REP4), ok('C', TWICE), ok('D', [1, 2, 3, 4, 5])];
    const s = lateralShare(rows);
    expect(s.lateralCount).toBe(2);
    expect(s.total).toBe(4);
    expect(s.lateralPct).toBe(50);
    expect(formatSignalSharePct(s.lateralPct)).toBe('50%');
  });

  it('caminho com só 4 alternâncias não conta', () => {
    expect(lateralShare([ok('B', REP4)]).lateralCount).toBe(0);
    expect(formatSignalSharePct(lateralShare([ok('B', REP4)]).lateralPct)).toBe('0%');
  });

  it('linhas loading, unavailable e error ficam fora do total e do numerador', () => {
    const s = lateralShare([ok('A', TWICE), other('L', 'loading'), other('U', 'unavailable'), other('E', 'error')]);
    expect(s.total).toBe(1);
    expect(s.lateralCount).toBe(1);
  });

  it('sem base devolve undefined e a tela mostra "—"', () => {
    const s = lateralShare([]);
    expect(s.lateralPct).toBeUndefined();
    expect(formatSignalSharePct(s.lateralPct)).toBe('—');
    expect(lateralShareTooltip(s)).toBe('Calculando…');
  });

  it('o numerador é igual ao resultado do filtro "Lateralização"', () => {
    const rows = [ok('A', TWICE), ok('B', REP4), ok('C', [4, 5, 4, 5, 4, 5, 4, 5, 4, 5]), other('L', 'loading')];
    expect(lateralShare(rows).lateralCount).toBe(filterLateralTwice(rows, true).length);
  });

  it('arredonda o percentual e não altera as linhas recebidas', () => {
    const rows = [ok('A', TWICE), ok('B', REP4), ok('C', REP4)];
    const copy = JSON.stringify(rows);
    const s = lateralShare(rows);
    expect(formatSignalSharePct(s.lateralPct)).toBe('33%');
    expect(JSON.stringify(rows)).toBe(copy);
  });

  it('dica com contagem, total e percentual', () => {
    const s = lateralShare([ok('A', TWICE), ...Array.from({ length: 9 }, (_, i) => ok('N' + i, REP4))]);
    expect(lateralShareTooltip(s)).toBe(
      'Lateralização 2x: pelo menos 2 ocorrências de caminho alternando 5 vezes entre 2 zonas vizinhas: 1/10 (10%) · clique para filtrar a tabela',
    );
  });
});

describe('spec 0043: ícone de Lateralização', () => {
  it('é um SVG 24×24 com âmbar, claro e aria-hidden', () => {
    expect(LATERAL_ICON).toMatch(/^<svg /);
    expect(LATERAL_ICON).toContain('width="24" height="24"');
    expect(LATERAL_ICON).toContain('#f0b90b');
    expect(LATERAL_ICON).toContain('#d1d4dc');
    expect(LATERAL_ICON).toContain('aria-hidden="true"');
    expect(LATERAL_ICON).toContain('<polyline');
    expect((LATERAL_ICON.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(5);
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
    expect(status).toContain('id="market-lateral-pct"');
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
    expect(renderer).toContain('renderLateral(snap.rows);');
    // Spec 0050: a etapa da Lateralização passou a usar o filtro de pelo menos 2 ocorrências.
    expect(renderer).toContain('const repeatedFiltered = filterLateralTwice(textFiltered, repeatedZonesOnly);');
    expect(renderer).toMatch(/from '\.\.\/shared\/lateral-share\.js'/);
    const mod = read('app', 'shared', 'lateral-share.ts');
    expect(mod).toContain("import { matchesLateralTwice } from './lateral-occurrences.js'");
  });

  it('CSS: botão com cursor pointer e estado ativo em âmbar', () => {
    expect(css).toMatch(/\.lateral-toggle\s*\{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(/\.lateral-toggle\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--yellow\)/);
  });
});
