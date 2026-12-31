import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { accumulationShare, accumulationShareTooltip } from '../app/shared/accumulation-share';
import { accumulationReservoirEntries } from '../app/shared/accumulation-reservoir';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0049: percentual de paridades em Zona de Acumulação ao lado do botão de mola.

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

  it('conta as paridades ok em Zona de Acumulação sobre as paridades ok (100%)', () => {
    expect(accumulationShare(rows)).toEqual({ accumulationCount: 2, total: 4, accumulationPct: 50 });
  });

  it('linhas não ok ficam fora da base e do numerador', () => {
    expect(accumulationShare(rows).total).toBe(4);
    expect(accumulationShare([other('L', 'loading', [3, 4, 5])])).toEqual({
      accumulationCount: 0,
      total: 0,
      accumulationPct: undefined,
    });
  });

  it('sem linhas devolve undefined', () => {
    expect(accumulationShare([])).toEqual({ accumulationCount: 0, total: 0, accumulationPct: undefined });
  });

  // Spec 0058: o botão abre o reservatório; o numerador é igual à quantidade de círculos do reservatório.
  it('o numerador é igual à quantidade de círculos da Acumulação em 3 Zonas mais Ativas', () => {
    expect(accumulationShare(rows).accumulationCount).toBe(accumulationReservoirEntries(rows).length);
    expect(accumulationShare(rows).accumulationCount).toBe(2);
  });

  it('o texto do percentual é inteiro arredondado, ou "—" sem base', () => {
    const three = [ok('A', [3, 4, 5]), ok('B', [1, 3, 5]), ok('C', [1, 3, 5])];
    expect(formatSignalSharePct(accumulationShare(three).accumulationPct)).toBe('33%');
    expect(formatSignalSharePct(accumulationShare([]).accumulationPct)).toBe('—');
  });
});

describe('spec 0049: tooltip dinâmico', () => {
  it('mostra a regra, a contagem X/Y e o percentual arredondado', () => {
    const rows = [ok('A', [3, 4, 5]), ok('B', [1, 3, 5]), ok('C', [1, 3, 5])];
    expect(accumulationShareTooltip(accumulationShare(rows))).toBe(
      // Spec 0059: a dica diz que são criptos ainda sem sinal.
      'Zona de Acumulação: 3 zonas mais ativas vizinhas imediatas, em qualquer ordem, ainda sem sinal: 1/3 (33%) · clique para abrir a Acumulação em 3 Zonas mais Ativas',
    );
  });

  it('sem linhas ok mostra "Calculando…"', () => {
    expect(accumulationShareTooltip(accumulationShare([]))).toBe('Calculando…');
  });
});

describe('spec 0049: percentual na tela', () => {
  it('o botão de mola tem o percentual logo à direita do ícone e começa com "Calculando…"', () => {
    expect(status).toContain(
      '<span id="market-accumulation-icon" class="signal-share-icon"></span><span id="market-accumulation-pct" class="signal-share-pct">—</span></button>',
    );
    expect(status).toMatch(/<button type="button" id="market-accumulation"[^>]*title="Calculando…" aria-label="Calculando…"/);
  });

  it('o espaçamento do botão mantém 6 px (igual ao da Lateralização antes da spec 0051)', () => {
    const rule = (sel: string) => css.match(new RegExp('\\' + sel + '\\s*\\{([^}]*)\\}'))?.[1] ?? '';
    expect(rule('.accumulation-toggle')).toMatch(/padding:\s*2px 6px/);
    expect(rule('.accumulation-toggle')).toMatch(/margin:\s*-2px -6px/);
    // Spec 0051: a Lateralização perdeu o percentual; a Zona de Acumulação mantém o espaçamento de 6 px.
    expect(rule('.accumulation-toggle')).toMatch(/padding:\s*2px 6px/);
  });

  it('renderer atualiza o percentual, a classe neutral e o tooltip com todas as linhas', () => {
    expect(renderer).toMatch(/from '\.\.\/shared\/accumulation-share\.js'/);
    expect(renderer).toContain('function renderAccumulation(rows: readonly MonitorRow[]): void {');
    expect(renderer).toContain('setShareText(accumulationPctEl, formatSignalSharePct(share.accumulationPct));');
    expect(renderer).toContain("accumulationBtn.classList.toggle('neutral', share.total === 0);");
    expect(renderer).toContain('setTip(accumulationBtn, accumulationShareTooltip(share));');
    expect(renderer).toContain('renderAccumulation(snap.rows);');
  });

  // Spec 0058: o botão não filtra mais a tabela; o clique abre a Acumulação em 3 Zonas mais Ativas.
  it('o botão não filtra mais a tabela e abre a Acumulação em 3 Zonas mais Ativas', () => {
    expect(renderer).not.toContain('adjacentZonesOnly');
    expect(renderer).not.toContain('filterAdjacentTopZones');
    expect(renderer).toContain("accumulationBtn.addEventListener('click', () => openAccumulationReservoir());");
  });
});
