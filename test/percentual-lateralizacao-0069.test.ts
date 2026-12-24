import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { lateralOccurrencesShare, lateralOccurrencesShareTooltip } from '../app/shared/lateral-occurrences-share';
import { filterLateralTwice } from '../app/shared/lateral-occurrences';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0069: percentual no botão de Lateralização da linha de status.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const alt = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (symbol: string, st: RowStatus, p: number[]): MonitorRow => ({ symbol, status: st, path: p });

const ONE = alt(3, 4, 10);
const LONG = alt(3, 4, 20);
const NONE = alt(3, 4, 8);

describe('spec 0069: percentual ao lado do ícone de Lateralização', () => {
  it('o botão tem o percentual à direita do ícone, começando com "—"', () => {
    expect(status).toContain('<span id="market-lateral-icon" class="signal-share-icon"></span><span id="market-lateral-pct" class="signal-share-pct">—</span></button>');
  });

  it('mantém a ordem dos 10 itens da linha de status', () => {
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold', 'market-lateral', 'market-overbought', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
  });
});

describe('spec 0069: cálculo do percentual', () => {
  it('conta as paridades ok com pelo menos 1 ocorrência sobre o total de linhas ok', () => {
    const rows = [ok('A', ONE), ok('B', LONG), ok('C', NONE), ok('D', [1, 2, 3])];
    expect(lateralOccurrencesShare(rows)).toEqual({ lateralCount: 2, total: 4, lateralPct: 50 });
  });

  it('linhas não ok ficam fora do total e da contagem', () => {
    const s = lateralOccurrencesShare([ok('A', ONE), other('L', 'loading', ONE), other('U', 'unavailable', ONE), other('E', 'error', ONE)]);
    expect(s).toEqual({ lateralCount: 1, total: 1, lateralPct: 100 });
  });

  it('sem linhas ok, o percentual é undefined e o texto é "—"', () => {
    expect(lateralOccurrencesShare([])).toEqual({ lateralCount: 0, total: 0, lateralPct: undefined });
    expect(lateralOccurrencesShare([other('L', 'loading', ONE)]).lateralPct).toBeUndefined();
    expect(formatSignalSharePct(undefined)).toBe('—');
  });

  it('o numerador é igual às linhas que o filtro da Lateralização mostraria', () => {
    const rows = [ok('A', ONE), ok('B', LONG), ok('C', NONE), ok('D', [...ONE, 6, ...alt(5, 6, 10)]), other('L', 'loading', ONE)];
    expect(lateralOccurrencesShare(rows).lateralCount).toBe(filterLateralTwice(rows, true).length);
  });

  it('não altera as linhas recebidas', () => {
    const rows = [ok('A', ONE), ok('B', NONE)];
    const copy = JSON.stringify(rows);
    lateralOccurrencesShare(rows);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0069: dica do botão', () => {
  it('mostra a regra, a contagem X/Y com percentual arredondado e a ação de clique', () => {
    const s = lateralOccurrencesShare([ok('A', ONE), ok('B', NONE), ok('C', NONE)]);
    expect(lateralOccurrencesShareTooltip(s)).toBe(
      'Lateralização: pelo menos 1 ocorrência de caminho alternando 5 vezes entre 2 zonas vizinhas: 1/3 (33%) · clique para filtrar a tabela',
    );
  });

  it('sem base, mostra "Calculando…"', () => {
    expect(lateralOccurrencesShareTooltip(lateralOccurrencesShare([]))).toBe('Calculando…');
  });
});

describe('spec 0069: atualização no renderer', () => {
  it('atualiza texto, classe neutral e dica a cada snapshot, sobre todas as linhas', () => {
    expect(renderer).toContain("const lateralPctEl = $<HTMLSpanElement>('#market-lateral-pct');");
    expect(renderer).toContain('renderLateralShare(snap.rows);');
    const fn = renderer.slice(renderer.indexOf('function renderLateralShare('), renderer.indexOf('function renderDirectionShare('));
    expect(fn).toContain('setShareText(lateralPctEl, formatSignalSharePct(share.lateralPct));');
    expect(fn).toContain("lateralBtn.classList.toggle('neutral', share.total === 0);");
    expect(fn).toContain('setTip(lateralBtn, lateralOccurrencesShareTooltip(share));');
  });

  it('o filtro e o clique da Lateralização continuam iguais', () => {
    expect(renderer).toContain('const repeatedFiltered = filterLateralTwice(textFiltered, repeatedZonesOnly);');
    expect(renderer).toContain('repeatedZonesOnly = !repeatedZonesOnly;');
    expect(renderer).toContain("lateralBtn.setAttribute('aria-pressed', String(repeatedZonesOnly));");
  });
});
