import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  filterSequentialDirection,
  filterSequentialZones,
  hasSequentialZonesInDirection,
  matchesOverbought,
  matchesOversold,
} from '../app/shared/repeated-zones';
import { OVERBOUGHT_ICON, OVERSOLD_ICON } from '../app/shared/overbought-oversold-icons';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0044: ícones clicáveis de Sobrecomprado (subida) e Sobrevendido (descida) na linha de status,
// no lugar do check-box "Sobrecompra/Sobrevenda".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));

const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (symbol: string, st: RowStatus, p: number[]): MonitorRow => ({ symbol, status: st, path: p });
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

describe('spec 0044: Sobrecomprado (subida) e Sobrevendido (descida)', () => {
  it('Sobrecomprado: trechos subindo, inclusive com saltos e zonas implícitas', () => {
    for (const p of [[1, 2, 3, 4, 5], [2, 4, 6], [1, 5], [1, 8], [3, 4, 5, 6, 7, 8]]) {
      expect(matchesOverbought(ok('U', p))).toBe(true);
      expect(matchesOversold(ok('U', p))).toBe(false);
    }
  });

  it('Sobrevendido: trechos descendo, inclusive com saltos e zonas implícitas', () => {
    for (const p of [[8, 7, 6, 5, 4], [8, 6, 4], [8, 4], [6, 5, 4, 3, 2, 1]]) {
      expect(matchesOversold(ok('D', p))).toBe(true);
      expect(matchesOverbought(ok('D', p))).toBe(false);
    }
  });

  it('caminho com um trecho de cada direção atende aos dois', () => {
    const row = ok('B', [8, 6, 4, 5, 7, 8]);
    expect(matchesOverbought(row)).toBe(true);
    expect(matchesOversold(row)).toBe(true);
  });

  it('só 4 zonas não conta, e a inversão de direção quebra o trecho', () => {
    expect(matchesOverbought(ok('A', [1, 2, 3, 4]))).toBe(false);
    expect(matchesOversold(ok('A', [4, 3, 2, 1]))).toBe(false);
    expect(hasSequentialZonesInDirection([1, 2, 3, 2, 3, 4], 'up')).toBe(false);
  });

  it('repetições consecutivas são juntadas', () => {
    expect(matchesOverbought(ok('A', [1, 1, 3, 3, 5]))).toBe(true);
    expect(matchesOversold(ok('A', [8, 8, 6, 4, 4]))).toBe(true);
  });

  it('linhas loading, unavailable e error não atendem', () => {
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(matchesOverbought(other('X', st, [1, 2, 3, 4, 5]))).toBe(false);
      expect(matchesOversold(other('X', st, [8, 7, 6, 5, 4]))).toBe(false);
    }
  });
});

describe('spec 0044: filtro combinável (OU entre os dois botões)', () => {
  const rows: MonitorRow[] = [
    ok('UP', [1, 2, 3, 4, 5]),
    ok('DOWN', [8, 7, 6, 5, 4]),
    ok('BOTH', [8, 6, 4, 5, 7, 8]),
    ok('NONE', [4, 5, 4]),
    other('LOAD', 'loading', [1, 2, 3, 4, 5]),
  ];

  it('nenhum ligado devolve todas as linhas', () => {
    expect(syms(filterSequentialDirection(rows, false, false))).toEqual(syms(rows));
  });

  it('só Sobrecomprado mostra as subidas', () => {
    expect(syms(filterSequentialDirection(rows, true, false))).toEqual(['UP', 'BOTH']);
  });

  it('só Sobrevendido mostra as descidas', () => {
    expect(syms(filterSequentialDirection(rows, false, true))).toEqual(['DOWN', 'BOTH']);
  });

  it('os dois ligados dão o mesmo resultado do filtro antigo "Sobrecompra/Sobrevenda"', () => {
    expect(syms(filterSequentialDirection(rows, true, true))).toEqual(syms(filterSequentialZones(rows, true)));
    expect(syms(filterSequentialDirection(rows, true, true))).toEqual(['UP', 'DOWN', 'BOTH']);
  });

  it('não altera as linhas recebidas', () => {
    const copy = JSON.stringify(rows);
    filterSequentialDirection(rows, true, true);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0044: ícones', () => {
  it('são SVG 24×24 com as três cores do arco e aria-hidden', () => {
    for (const icon of [OVERBOUGHT_ICON, OVERSOLD_ICON]) {
      expect(icon).toMatch(/^<svg /);
      expect(icon).toContain('width="24" height="24"');
      expect(icon).toContain('aria-hidden="true"');
      for (const c of ['#ef5350', '#ffffff', '#26a69a']) expect(icon).toContain(c);
    }
    expect(OVERBOUGHT_ICON).not.toBe(OVERSOLD_ICON);
  });
});

describe('spec 0044: botões na linha de status', () => {
  it('são botões com aria-pressed="false", entre a Lateralização e a previsão do tempo', () => {
    expect(status).toContain('<button type="button" id="market-overbought" class="signal-share direction-toggle overbought-toggle" aria-pressed="false"');
    expect(status).toContain('<button type="button" id="market-oversold" class="signal-share direction-toggle oversold-toggle" aria-pressed="false"');
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold', 'market-overbought', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
    // Spec 0068: os botões passaram a mostrar o percentual à direita do ícone.
    expect(status).toContain('id="market-overbought-pct"');
    expect(status).toContain('id="market-oversold-pct"');
  });

  it('o check-box "Sobrecompra/Sobrevenda" saiu e "Zona de Acumulação" continua', () => {
    expect(html).not.toContain('sequential-zones-filter');
    expect(filter).not.toContain('Sobrecompra/Sobrevenda');
    // Spec 0048: "Zona de Acumulação" continua, agora como botão de mola na linha de status.
    expect(filter).not.toContain('id="adjacent-zones-filter"');
    expect(status).toContain('id="market-accumulation"');
  });

  it('renderer usa os novos estados e o filtro por direção, sem o check-box antigo', () => {
    expect(renderer).not.toContain('sequential-zones-filter');
    expect(renderer).not.toContain('sequentialZonesOnly');
    // Spec 0047: os botões passaram a usar o filtro de pelo menos 2 ocorrências.
    expect(renderer).toContain('filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly)');
    expect(renderer).toContain('overboughtOnly = !overboughtOnly;');
    expect(renderer).toContain('oversoldOnly = !oversoldOnly;');
    expect(renderer).toContain("overboughtBtn.setAttribute('aria-pressed', String(overboughtOnly));");
    expect(renderer).toContain("oversoldBtn.setAttribute('aria-pressed', String(oversoldOnly));");
    // Spec 0058: a Zona de Acumulação saiu do filterActive; os filtros de direção continuam nele.
    expect(renderer).toContain('|| overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;');
    expect(renderer).toMatch(/from '\.\.\/shared\/overbought-oversold-icons\.js'/);
  });

  it('CSS: cursor pointer e estado ativo verde/vermelho', () => {
    expect(css).toMatch(/\.direction-toggle\s*\{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(/\.overbought-toggle\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--green\)/);
    expect(css).toMatch(/\.oversold-toggle\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--red\)/);
  });
});
