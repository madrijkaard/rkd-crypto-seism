import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { accumulationCounts, accumulationCountsTooltip, accumulationCountTexts } from '../app/shared/accumulation-counts';
import { accumulationReservoirEntries } from '../app/shared/accumulation-reservoir';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0049 e 0128: indicador de Zona de Acumulação ao lado do botão de mola.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const ok = (symbol: string, mostActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone: 4,
  path: [4],
  mostActiveZones,
});
const other = (symbol: string, st: RowStatus, mostActiveZones: number[]): MonitorRow => ({
  symbol,
  status: st,
  mostActiveZones,
});

describe('spec 0049: cálculo do percentual', () => {
  const rows: MonitorRow[] = [
    ok('A', [5, 3, 4]),
    ok('B', [8, 6, 7]),
    ok('C', [5, 3, 2]),
    ok('D', [1, 8, 2]),
    other('L', 'loading', [3, 4, 5]),
    other('U', 'unavailable', [3, 4, 5]),
    other('E', 'error', [3, 4, 5]),
  ];

  it('conta as paridades ok nos níveis extremos do reservatório', () => {
    expect(accumulationCounts(rows)).toEqual({ top: 0, bottom: 1, available: true });
  });

  it('linhas não ok ficam fora da contagem', () => {
    expect(accumulationCounts([other('L', 'loading', [3, 4, 5])])).toEqual({
      top: 0,
      bottom: 0,
      available: false,
    });
  });

  it('sem linhas fica indisponível', () => {
    expect(accumulationCounts([])).toEqual({ top: 0, bottom: 0, available: false });
  });

  it('as contagens são iguais às quantidades de círculos dos níveis 5 e 1', () => {
    const entries = accumulationReservoirEntries([{ ...ok('A', [3, 4, 5]), zone: 7 }, ...rows]);
    const c = accumulationCounts([{ ...ok('A', [3, 4, 5]), zone: 7 }, ...rows]);
    expect(c.top).toBe(entries.filter((x) => x.zone === 5).length);
    expect(c.bottom).toBe(entries.filter((x) => x.zone === 1).length);
    expect([c.top, c.bottom]).toEqual([1, 1]);
  });

  it('o texto é inteiro, ou "—" sem dados', () => {
    const three = [{ ...ok('A', [3, 4, 5]), zone: 8 }, ok('B', [1, 3, 5]), ok('C', [1, 3, 5])];
    expect(accumulationCountTexts(accumulationCounts(three))).toEqual(['1', '0']);
    expect(accumulationCountTexts(accumulationCounts([]))).toEqual(['—', '—']);
  });
});

describe('spec 0049: tooltip dinâmico', () => {
  it('mostra as duas contagens e a ação de abrir a tela', () => {
    const rows = [{ ...ok('A', [3, 4, 5]), zone: 1 }, ok('B', [1, 3, 5]), ok('C', [1, 3, 5])];
    expect(accumulationCountsTooltip(accumulationCounts(rows), false)).toBe(
      'Acumulação em 3 Zonas mais Ativas · Nível 5: 0 · Nível 1: 1 · clique para abrir a Acumulação em 3 Zonas mais Ativas',
    );
  });

  it('sem linhas ok mostra "Calculando…"', () => {
    expect(accumulationCountsTooltip(accumulationCounts([]), true)).toBe('Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas');
  });
});

describe('spec 0049: percentual na tela', () => {
  it('o botão de mola tem as contagens logo à direita do ícone e começa com "Calculando…"', () => {
    expect(status).toContain(
      '<span id="market-accumulation-icon" class="signal-share-icon"></span><span id="market-accumulation-pct" class="signal-share-pct"><span class="accumulation-count-top">—</span><span class="accumulation-count-separator"> / </span><span class="accumulation-count-bottom">—</span></span></button>',
    );
    expect(status).toMatch(/<button type="button" id="market-accumulation"[^>]*title="Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas" aria-label="Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas"/);
  });

  it('o espaçamento do botão mantém 6 px (igual ao da Lateralização antes da spec 0051)', () => {
    const rule = (sel: string) => css.match(new RegExp('\\' + sel + '\\s*\\{([^}]*)\\}'))?.[1] ?? '';
    expect(rule('.accumulation-toggle')).toMatch(/padding:\s*2px 6px/);
    expect(rule('.accumulation-toggle')).toMatch(/margin:\s*-2px -6px/);
    // Spec 0051: a Lateralização perdeu o percentual; a Zona de Acumulação mantém o espaçamento de 6 px.
    expect(rule('.accumulation-toggle')).toMatch(/padding:\s*2px 6px/);
  });

  it('renderer atualiza as contagens e o tooltip com todas as linhas', () => {
    expect(renderer).toMatch(/from '\.\.\/shared\/accumulation-counts\.js'/);
    expect(renderer).toContain('function renderAccumulation(rows: readonly MonitorRow[], loading: boolean): void {');
    expect(renderer).toContain('setAccumulationCounts(accumulationPctEl, counts);');
    expect(renderer).toContain('setTip(accumulationBtn, accumulationCountsTooltip(counts, loading));');
    expect(renderer).toContain('renderAccumulation(snap.rows, snap.loading);');
  });

  // Spec 0058: o botão não filtra mais a tabela; o clique abre a Acumulação em 3 Zonas mais Ativas.
  it('o botão não filtra mais a tabela e abre a Acumulação em 3 Zonas mais Ativas', () => {
    expect(renderer).not.toContain('adjacentZonesOnly');
    expect(renderer).not.toContain('filterAdjacentTopZones');
    expect(renderer).toContain("accumulationBtn.addEventListener('click', () => openAccumulationReservoir());");
  });
});
