import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  SEQUENTIAL_OCCURRENCES_MIN,
  countSequentialOccurrences,
  filterSequentialOccurrences,
  matchesOverboughtTwice,
  matchesOversoldTwice,
} from '../app/shared/sequential-occurrences';
import {
  filterSequentialDirection,
  hasSequentialZonesInDirection,
  matchesOverbought,
  matchesOversold,
} from '../app/shared/repeated-zones';
import {
  zoneHighlights,
  rowHighlightClass,
  findSequentialZoneRuns,
  limitSequentialRuns,
} from '../app/shared/zone-highlights';
import { collapseConsecutive } from '../app/shared/repeated-zones';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0047: termo "2x" e filtro de pelo menos 2 ocorrências nos botões de Sobrecompra e Sobrevenda.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (symbol: string, st: RowStatus, p: number[]): MonitorRow => ({ symbol, status: st, path: p });
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

const examples: Array<[number[], number, number]> = [
  [[1, 2, 3, 4, 5], 1, 0],
  [[1, 2, 3, 4, 5, 6, 7, 8], 1, 0],
  [[1, 2, 3, 4, 5, 4, 3, 2, 1], 1, 1],
  [[1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5], 2, 1],
  [[1, 2, 3, 4, 5, 6, 4, 3, 2, 1, 5, 6, 7, 8], 2, 1],
  [[1, 5, 1, 5], 2, 1],
  [[5, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1], 1, 2],
  [[1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6], 2, 1],
  [[1, 2, 3, 4, 3, 2, 1], 0, 0],
  [[8, 6, 4, 5, 7, 8], 1, 1],
  [[1, 2, 3, 4, 5, 5, 5, 6], 1, 0],
  [[2, 4, 6], 1, 0],
  [[1, 3, 2, 4, 3, 5], 0, 0],
];

describe('spec 0047: contagem de ocorrências como no Detalhe', () => {
  it('conta os exemplos da spec', () => {
    for (const [p, up, down] of examples) {
      expect(countSequentialOccurrences(p), p.join(',')).toEqual({ up, down });
    }
  });

  it('Z1..Z8 é 1 sobrecompra, e trechos com menos de 5 zonas contam 0', () => {
    expect(countSequentialOccurrences([1, 2, 3, 4, 5, 6, 7, 8])).toEqual({ up: 1, down: 0 });
    expect(countSequentialOccurrences([8, 7, 6, 5, 4, 3, 2, 1])).toEqual({ up: 0, down: 1 });
    expect(countSequentialOccurrences([1, 2, 3, 4])).toEqual({ up: 0, down: 0 });
  });

  it('repetições consecutivas são juntadas', () => {
    expect(countSequentialOccurrences([1, 1, 3, 3, 5, 5, 1, 1, 5, 5])).toEqual({ up: 2, down: 1 });
  });

  it('a interseção Z5 conta 1 sobrecompra e 1 sobrevenda', () => {
    expect(countSequentialOccurrences([1, 2, 3, 4, 5, 4, 3, 2, 1])).toEqual({ up: 1, down: 1 });
  });

  it('caminho vazio ou ausente conta 0', () => {
    expect(countSequentialOccurrences([])).toEqual({ up: 0, down: 0 });
    expect(countSequentialOccurrences(undefined)).toEqual({ up: 0, down: 0 });
  });

  it('a contagem bate com os trechos contornados do Detalhe (mesma regra de zoneHighlights)', () => {
    // No Detalhe, cada trecho de limitSequentialRuns(findSequentialZoneRuns(...)) vira um grupo de selos com contorno.
    // Grupos vizinhos podem se tocar pela zona de interseção, por isso a comparação usa os trechos, não posições contíguas.
    for (const [p] of examples) {
      const seq = collapseConsecutive(p);
      const runs = limitSequentialRuns(findSequentialZoneRuns(p), seq);
      const up = runs.filter(([st, k]) => seq[k] > seq[st]).length;
      const down = runs.filter(([st, k]) => seq[k] < seq[st]).length;
      expect(countSequentialOccurrences(p), p.join(',')).toEqual({ up, down });
      const h = zoneHighlights(p);
      expect(h.sequentialUp.length > 0, 'up realçado ' + p.join(',')).toBe(up > 0);
      expect(h.sequentialDown.length > 0, 'down realçado ' + p.join(',')).toBe(down > 0);
    }
  });

  it('grupos separados por posições sem contorno também batem com a contagem', () => {
    const groups = (positions: readonly number[]) =>
      positions.filter((v, i) => i === 0 || v !== positions[i - 1] + 1).length;
    for (const p of [[1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6], [5, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1]]) {
      const h = zoneHighlights(p);
      expect(countSequentialOccurrences(p).up).toBe(groups(h.sequentialUp));
      expect(countSequentialOccurrences(p).down).toBe(groups(h.sequentialDown));
    }
  });
});

describe('spec 0047 (substituída pela spec 0065): filtro de pelo menos 1 ocorrência', () => {
  const rows: MonitorRow[] = [
    ok('UP1', [1, 2, 3, 4, 5, 6, 7, 8]),
    ok('UP2', [1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5]),
    ok('DOWN1', [8, 7, 6, 5, 4]),
    ok('DOWN2', [5, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1]),
    ok('BOTH2', [1, 5, 1, 5, 1]),
    ok('NONE', [1, 2, 3, 4, 3, 2, 1]),
    other('LOAD', 'loading', [1, 5, 1, 5]),
    other('UNAV', 'unavailable', [5, 1, 5, 1]),
  ];

  it('o mínimo é 1 (spec 0065)', () => {
    expect(SEQUENTIAL_OCCURRENCES_MIN).toBe(1);
  });

  it('botão de sobrecompra: entra com 1 ou mais sobrecompras, não entra com 0 (spec 0065)', () => {
    expect(matchesOverboughtTwice(ok('A', [1, 2, 3, 4, 5]))).toBe(true);
    expect(matchesOverboughtTwice(ok('A', [1, 2, 3, 4, 5, 6, 7, 8]))).toBe(true);
    // Spec 0081: tem sobrevenda, então não entra no Sobrecomprado.
    expect(matchesOverboughtTwice(ok('A', [1, 2, 3, 4, 5, 4, 3, 2, 1]))).toBe(false);
    expect(matchesOverboughtTwice(ok('A', [1, 2, 3, 4]))).toBe(false);
    expect(matchesOverboughtTwice(ok('A', [1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5]))).toBe(false); // Spec 0081: tem as duas direções
    expect(matchesOverboughtTwice(ok('A', [1, 5, 1, 5, 1, 5]))).toBe(false); // Spec 0081: tem as duas direções
    // Spec 0081: UP2, DOWN2 e BOTH2 têm as duas direções e ficam de fora.
    expect(syms(filterSequentialOccurrences(rows, true, false))).toEqual(['UP1']);
  });

  it('botão de sobrevenda: entra com 1 ou mais sobrevendas, não entra com 0 (spec 0065)', () => {
    expect(matchesOversoldTwice(ok('A', [8, 7, 6, 5, 4]))).toBe(true);
    // Spec 0081: tem sobrecompra, então não entra no Sobrevendido.
    expect(matchesOversoldTwice(ok('A', [1, 2, 3, 4, 5, 4, 3, 2, 1]))).toBe(false);
    expect(matchesOversoldTwice(ok('A', [4, 3, 2, 1]))).toBe(false);
    expect(matchesOversoldTwice(ok('A', [5, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1]))).toBe(false); // Spec 0081: tem as duas direções
    // Spec 0081: UP2, DOWN2 e BOTH2 têm as duas direções e ficam de fora.
    expect(syms(filterSequentialOccurrences(rows, false, true))).toEqual(['DOWN1']);
  });

  it('os dois ligados: OU entre eles; nenhum ligado: todas as linhas', () => {
    // Spec 0081: criptos com as duas direções não entram em nenhum dos dois botões.
    expect(syms(filterSequentialOccurrences(rows, true, true))).toEqual(['UP1', 'DOWN1']); // DOWN2 tem 1 sobrecompra e UP2 tem 1 sobrevenda
    expect(syms(filterSequentialOccurrences(rows, false, false))).toEqual(syms(rows));
  });

  it('linhas não ok não entram', () => {
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(matchesOverboughtTwice(other('X', st, [1, 5, 1, 5]))).toBe(false);
      expect(matchesOversoldTwice(other('X', st, [5, 1, 5, 1]))).toBe(false);
    }
  });

  it('não altera as linhas recebidas', () => {
    const copy = JSON.stringify(rows);
    filterSequentialOccurrences(rows, true, true);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0047: nada fora dos dois botões muda', () => {
  it('as funções da spec 0044 continuam com a regra de pelo menos 1 ocorrência', () => {
    expect(matchesOverbought(ok('A', [1, 2, 3, 4, 5]))).toBe(true);
    expect(matchesOversold(ok('A', [8, 7, 6, 5, 4]))).toBe(true);
    expect(hasSequentialZonesInDirection([1, 2, 3, 4, 5, 6, 7, 8], 'up')).toBe(true);
    const rows = [ok('UP', [1, 2, 3, 4, 5]), ok('DOWN', [8, 7, 6, 5, 4]), ok('NONE', [4, 5, 4])];
    expect(syms(filterSequentialDirection(rows, true, false))).toEqual(['UP']);
    expect(syms(filterSequentialDirection(rows, false, true))).toEqual(['DOWN']);
  });

  it('o Detalhe continua realçando o caminho inteiro, com a separação por direção', () => {
    const h = zoneHighlights([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(h.sequentialUp).toEqual([0, 1, 2, 3, 4]);
    expect(h.sequentialDown).toEqual([4, 5, 6, 7, 8]);
    expect(renderer).toContain('const highlights = zoneHighlights(row.path);');
    expect(renderer).toContain('row.path.forEach((z, i) => {');
  });

  it('o fundo das linhas continua igual', () => {
    expect(rowHighlightClass(ok('A', [1, 2, 3, 4, 5]))).toBe('row-seq-up');
    expect(rowHighlightClass(ok('A', [8, 7, 6, 5, 4]))).toBe('row-seq-down');
    expect(renderer).toContain("v.tr.className = 'row-' + row.status + (highlight ? ' ' + highlight : '');");
  });

  it('o renderer usa o filtro "2x" só na etapa dos dois botões', () => {
    expect(renderer).toContain('filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly)');
    expect(renderer).not.toContain('filterSequentialDirection(');
    // Spec 0050: a etapa da Lateralização passou a usar o filtro de pelo menos 2 ocorrências.
    // Spec 0092: o filtro da Lateralização foi removido junto com o botão.
    expect(renderer).not.toContain('filterLateralTwice');
    // Spec 0058: a Zona de Acumulação não filtra mais a tabela.
    // Spec 0072: Suporte e Resistência filtram depois dos botões de direção.
    expect(renderer).toContain('const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);');
    expect(renderer).toContain('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);');
  });
});

describe('spec 0047: termo "2x" nos botões (removido pela spec 0065)', () => {
  it('cada botão mostra só a imagem, sem o "2x" (spec 0065)', () => {
    // Spec 0068: percentual à direita do ícone.
    expect(status).toContain('<span id="market-overbought-icon" class="signal-share-icon"></span><span id="market-overbought-pct" class="signal-share-pct">—</span></button>');
    expect(status).toContain('<span id="market-oversold-icon" class="signal-share-icon"></span><span id="market-oversold-pct" class="signal-share-pct">—</span></button>');
    expect(status).not.toContain('market-overbought-2x');
    expect(status).not.toContain('market-oversold-2x');
  });

  it('mantém os botões, as classes e as imagens atuais', () => {
    expect(status).toContain('<button type="button" id="market-overbought" class="signal-share direction-toggle overbought-toggle" aria-pressed="false"');
    expect(status).toContain('<button type="button" id="market-oversold" class="signal-share direction-toggle oversold-toggle" aria-pressed="false"');
    expect(renderer).toContain("$<HTMLSpanElement>('#market-overbought-icon').innerHTML = OVERBOUGHT_ICON;");
    expect(renderer).toContain("$<HTMLSpanElement>('#market-oversold-icon').innerHTML = OVERSOLD_ICON;");
  });

  it('title e aria-label explicam o filtro de pelo menos 1 ocorrência (spec 0065)', () => {
    const up = 'Sobrecomprado: pelo menos 1 ocorrência de sobrecompra no Detalhe · clique para filtrar a tabela';
    const down = 'Sobrevendido: pelo menos 1 ocorrência de sobrevenda no Detalhe · clique para filtrar a tabela';
    expect(status).toContain('title="' + up + '" aria-label="' + up + '"');
    expect(status).toContain('title="' + down + '" aria-label="' + down + '"');
  });

  it('CSS do "2x" dos botões de direção removido (spec 0065)', () => {
    expect(css).not.toContain('direction-2x');
  });
});
