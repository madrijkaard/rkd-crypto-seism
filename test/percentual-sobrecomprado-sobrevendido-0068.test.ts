import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  overboughtShareTooltip,
  oversoldShareTooltip,
  sequentialOccurrencesShare,
} from '../app/shared/sequential-share';
import { filterSequentialOccurrences } from '../app/shared/sequential-occurrences';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0068: percentual nos botões de Sobrecomprado e Sobrevendido da linha de status.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (symbol: string, st: RowStatus, p: number[]): MonitorRow => ({ symbol, status: st, path: p });

const UP = [1, 2, 3, 4, 5];
const DOWN = [8, 7, 6, 5, 4];
const BOTH = [1, 2, 3, 4, 5, 4, 3, 2, 1];
const NONE = [1, 2, 3, 4];

describe('spec 0068: percentual ao lado dos ícones', () => {
  it('os dois botões têm o percentual à direita do ícone, começando com "—"', () => {
    expect(status).toContain('<span id="market-overbought-icon" class="signal-share-icon"></span><span id="market-overbought-pct" class="signal-share-pct">—</span></button>');
    expect(status).toContain('<span id="market-oversold-icon" class="signal-share-icon"></span><span id="market-oversold-pct" class="signal-share-pct">—</span></button>');
  });

  it('mantém a ordem dos 10 itens da linha de status', () => {
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold', 'market-lateral', 'market-overbought', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
  });
});

describe('spec 0068: cálculo do percentual', () => {
  it('conta as paridades ok que atendem a cada botão sobre o total de linhas ok', () => {
    const rows = [ok('A', UP), ok('B', DOWN), ok('C', BOTH), ok('D', NONE)];
    expect(sequentialOccurrencesShare(rows)).toEqual({
      // Spec 0081: BOTH tem as duas direções e não conta em nenhum dos dois.
      overboughtCount: 1,
      oversoldCount: 1,
      total: 4,
      overboughtPct: 25,
      oversoldPct: 25,
    });
  });

  it('linhas não ok ficam fora do total e das contagens', () => {
    const rows = [ok('A', UP), other('L', 'loading', UP), other('U', 'unavailable', DOWN), other('E', 'error', DOWN)];
    const s = sequentialOccurrencesShare(rows);
    expect(s.total).toBe(1);
    expect(s.overboughtCount).toBe(1);
    expect(s.oversoldCount).toBe(0);
    expect(s.overboughtPct).toBe(100);
    expect(s.oversoldPct).toBe(0);
  });

  it('sem linhas ok, os percentuais são undefined', () => {
    expect(sequentialOccurrencesShare([])).toEqual({ overboughtCount: 0, oversoldCount: 0, total: 0, overboughtPct: undefined, oversoldPct: undefined });
    expect(sequentialOccurrencesShare([other('L', 'loading', UP)]).overboughtPct).toBeUndefined();
    expect(formatSignalSharePct(undefined)).toBe('—');
    expect(formatSignalSharePct(100 / 3)).toBe('33%');
  });

  it('o numerador é igual às linhas que o filtro do botão mostraria sozinho', () => {
    const rows = [ok('A', UP), ok('B', DOWN), ok('C', BOTH), ok('D', NONE), ok('E', [1, 2, 3, 4, 5, 6, 7, 8]), other('L', 'loading', UP)];
    const s = sequentialOccurrencesShare(rows);
    expect(s.overboughtCount).toBe(filterSequentialOccurrences(rows, true, false).length);
    expect(s.oversoldCount).toBe(filterSequentialOccurrences(rows, false, true).length);
  });

  it('não altera as linhas recebidas', () => {
    const rows = [ok('A', UP), ok('B', DOWN)];
    const copy = JSON.stringify(rows);
    sequentialOccurrencesShare(rows);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0068: dicas dos botões', () => {
  it('mostram a regra, a contagem X/Y com percentual arredondado e a ação de clique', () => {
    const s = sequentialOccurrencesShare([ok('A', UP), ok('B', DOWN), ok('C', NONE)]);
    expect(overboughtShareTooltip(s)).toBe('Sobrecomprado: pelo menos 1 ocorrência de sobrecompra e nenhuma de sobrevenda no Detalhe: 1/3 (33%) · clique para filtrar a tabela');
    expect(oversoldShareTooltip(s)).toBe('Sobrevendido: pelo menos 1 ocorrência de sobrevenda e nenhuma de sobrecompra no Detalhe: 1/3 (33%) · clique para filtrar a tabela');
  });

  it('sem base, mostram "Calculando…"', () => {
    const s = sequentialOccurrencesShare([]);
    expect(overboughtShareTooltip(s)).toBe('Calculando…');
    expect(oversoldShareTooltip(s)).toBe('Calculando…');
  });
});

describe('spec 0068: atualização no renderer', () => {
  it('atualiza texto, classe neutral e dica a cada snapshot, sobre todas as linhas', () => {
    expect(renderer).toContain("const overboughtPctEl = $<HTMLSpanElement>('#market-overbought-pct');");
    expect(renderer).toContain("const oversoldPctEl = $<HTMLSpanElement>('#market-oversold-pct');");
    expect(renderer).toContain('renderDirectionShare(snap.rows);');
    const fn = renderer.slice(renderer.indexOf('function renderDirectionShare('), renderer.indexOf('function renderAccumulation('));
    expect(fn).toContain('setShareText(overboughtPctEl, formatSignalSharePct(share.overboughtPct));');
    expect(fn).toContain('setShareText(oversoldPctEl, formatSignalSharePct(share.oversoldPct));');
    expect(fn).toContain("overboughtBtn.classList.toggle('neutral', share.total === 0);");
    expect(fn).toContain("oversoldBtn.classList.toggle('neutral', share.total === 0);");
    expect(fn).toContain('setTip(overboughtBtn, overboughtShareTooltip(share));');
    expect(fn).toContain('setTip(oversoldBtn, oversoldShareTooltip(share));');
  });

  it('os filtros dos dois botões continuam iguais', () => {
    expect(renderer).toContain('const sequentialFiltered = filterSequentialOccurrences(repeatedFiltered, overboughtOnly, oversoldOnly);');
    expect(renderer).toContain('overboughtOnly = !overboughtOnly;');
    expect(renderer).toContain('oversoldOnly = !oversoldOnly;');
    expect(renderer).toContain("overboughtBtn.setAttribute('aria-pressed', String(overboughtOnly));");
  });
});
