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
  activeSequentialDirection,
  findSequentialZoneRuns,
  limitSequentialRuns,
  rowHighlightClass,
  zoneHighlights,
} from '../app/shared/zone-highlights';
import { collapseConsecutive } from '../app/shared/repeated-zones';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0065: botões de Sobrecomprado e Sobrevendido sem "2x" e com filtro de pelo menos 1 ocorrência;
// contorno azul/laranja do Detalhe e tarja verde/vermelha da linha contínuos além de 5 zonas.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const ok = (p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p?.[p.length - 1], path: p });
const other = (st: RowStatus, p: number[]): MonitorRow => ({ symbol: 'X', status: st, path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

describe('spec 0065: botões de Sobrecomprado e Sobrevendido sem "2x"', () => {
  it('os dois botões mostram só a imagem do velocímetro', () => {
    // Spec 0068: percentual à direita do ícone.
    expect(status).toContain('<span id="market-overbought-icon" class="signal-share-icon"></span><span id="market-overbought-pct" class="signal-share-pct">—</span></button>');
    expect(status).toContain('<span id="market-oversold-icon" class="signal-share-icon"></span><span id="market-oversold-pct" class="signal-share-pct">—</span></button>');
    expect(status).not.toContain('market-overbought-2x');
    expect(status).not.toContain('market-oversold-2x');
    expect(status).not.toContain('direction-2x');
  });

  it('o "2x" do botão de Lateralização também foi removido (spec 0066)', () => {
    expect(status).not.toContain('market-lateral-2x');
    expect(css).not.toContain('lateral-2x');
  });

  it('title e aria-label explicam o filtro de pelo menos 1 ocorrência', () => {
    const up = 'Sobrecomprado: pelo menos 1 ocorrência de sobrecompra no Detalhe · clique para filtrar a tabela';
    const down = 'Sobrevendido: pelo menos 1 ocorrência de sobrevenda no Detalhe · clique para filtrar a tabela';
    expect(status).toContain('title="' + up + '" aria-label="' + up + '"');
    expect(status).toContain('title="' + down + '" aria-label="' + down + '"');
    expect(status).not.toContain('Sobrecomprado 2x');
    expect(status).not.toContain('Sobrevendido 2x');
  });

  it('a regra CSS .direction-2x foi removida e os botões mantêm ids e classes', () => {
    expect(css).not.toContain('direction-2x');
    expect(status).toContain('<button type="button" id="market-overbought" class="signal-share direction-toggle overbought-toggle" aria-pressed="false"');
    expect(status).toContain('<button type="button" id="market-oversold" class="signal-share direction-toggle oversold-toggle" aria-pressed="false"');
  });
});

describe('spec 0065: filtro de pelo menos 1 ocorrência', () => {
  const rows: MonitorRow[] = [
    ok([1, 2, 3, 4, 5], 'UP1'),
    ok([1, 2, 3, 4, 5, 6, 7, 8], 'UP1LONG'),
    ok([8, 7, 6, 5, 4], 'DOWN1'),
    ok([1, 2, 3, 4, 5, 4, 3, 2, 1], 'BOTH1'),
    ok([1, 2, 3, 4], 'NONE'),
    other('loading', [1, 2, 3, 4, 5]),
  ];

  it('o mínimo é 1', () => {
    expect(SEQUENTIAL_OCCURRENCES_MIN).toBe(1);
  });

  it('sobrecompra: entra com 1 ocorrência, inclusive em sequência longa; não entra com 0', () => {
    expect(matchesOverboughtTwice(ok([1, 2, 3, 4, 5]))).toBe(true);
    expect(matchesOverboughtTwice(ok([1, 2, 3, 4, 5, 6, 7, 8]))).toBe(true);
    expect(matchesOverboughtTwice(ok([1, 5, 6, 8]))).toBe(true);
    expect(matchesOverboughtTwice(ok([8, 7, 6, 5, 4]))).toBe(false);
    expect(matchesOverboughtTwice(ok([1, 2, 3, 4]))).toBe(false);
  });

  it('sobrevenda: entra com 1 ocorrência; não entra com 0', () => {
    expect(matchesOversoldTwice(ok([8, 7, 6, 5, 4]))).toBe(true);
    expect(matchesOversoldTwice(ok([8, 7, 6, 5, 4, 3, 2, 1]))).toBe(true);
    expect(matchesOversoldTwice(ok([1, 2, 3, 4, 5]))).toBe(false);
    expect(matchesOversoldTwice(ok([4, 3, 2, 1]))).toBe(false);
  });

  it('filtra a tabela: OU entre os dois botões; nenhum ligado devolve todas as linhas', () => {
    expect(syms(filterSequentialOccurrences(rows, true, false))).toEqual(['UP1', 'UP1LONG']); // Spec 0081: BOTH1 tem sobrevenda
    expect(syms(filterSequentialOccurrences(rows, false, true))).toEqual(['DOWN1']); // Spec 0081: BOTH1 tem sobrecompra
    expect(syms(filterSequentialOccurrences(rows, true, true))).toEqual(['UP1', 'UP1LONG', 'DOWN1']); // Spec 0081: BOTH1 tem as duas direções
    expect(syms(filterSequentialOccurrences(rows, false, false))).toEqual(syms(rows));
  });

  it('linhas não ok não entram', () => {
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(matchesOverboughtTwice(other(st, [1, 2, 3, 4, 5]))).toBe(false);
      expect(matchesOversoldTwice(other(st, [8, 7, 6, 5, 4]))).toBe(false);
    }
  });
});

describe('spec 0065: contorno contínuo de sobrecompra e sobrevenda no Detalhe', () => {
  it('sequência que para exatamente em 5 zonas mantém o contorno de antes', () => {
    expect(zoneHighlights([1, 2, 3, 4, 5]).sequentialUp).toEqual(range(0, 4));
    expect(zoneHighlights([8, 7, 6, 5, 4]).sequentialDown).toEqual(range(0, 4));
  });

  it('sobrecompra com 6, 7 ou 8 zonas: todas com contorno azul', () => {
    expect(zoneHighlights([1, 2, 3, 4, 5, 6]).sequentialUp).toEqual(range(0, 5));
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 7]).sequentialUp).toEqual(range(0, 6));
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 7, 8]).sequentialUp).toEqual(range(0, 7));
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 7, 8]).sequentialDown).toEqual([]);
  });

  it('sobrevenda com 6, 7 ou 8 zonas: todas com contorno laranja', () => {
    expect(zoneHighlights([8, 7, 6, 5, 4, 3]).sequentialDown).toEqual(range(0, 5));
    expect(zoneHighlights([8, 7, 6, 5, 4, 3, 2]).sequentialDown).toEqual(range(0, 6));
    expect(zoneHighlights([8, 7, 6, 5, 4, 3, 2, 1]).sequentialDown).toEqual(range(0, 7));
    expect(zoneHighlights([8, 7, 6, 5, 4, 3, 2, 1]).sequentialUp).toEqual([]);
  });

  it('saltos com zonas implícitas: a continuação também é contornada', () => {
    expect(zoneHighlights([1, 5, 6, 8]).sequentialUp).toEqual([0, 1, 2, 3]);
    expect(zoneHighlights([8, 4, 3, 1]).sequentialDown).toEqual([0, 1, 2, 3]);
    expect(zoneHighlights([7, 6, 4, 3, 2]).sequentialDown).toEqual(range(0, 4));
  });

  it('repetições consecutivas da continuação recebem o contorno', () => {
    expect(zoneHighlights([1, 2, 3, 4, 5, 6, 6, 7, 7]).sequentialUp).toEqual(range(0, 8));
  });

  it('trecho com menos de 5 zonas continua sem contorno', () => {
    expect(zoneHighlights([1, 2, 3, 4]).sequential).toEqual([]);
    expect(zoneHighlights([8, 7, 6, 5]).sequential).toEqual([]);
    expect(zoneHighlights([1, 4]).sequential).toEqual([]);
  });

  it('interseção: Z1..Z6 sobe, Z6 é branco e Z5..Z1 desce', () => {
    const h = zoneHighlights([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
    expect(h.sequentialUp).toEqual(range(0, 5));
    expect(h.sequentialDown).toEqual(range(5, 10));
    const pivot = h.sequentialUp.filter((i) => h.sequentialDown.includes(i));
    expect(pivot).toEqual([5]);
  });

  it('a contagem de ocorrências não muda com a extensão do contorno', () => {
    expect(countSequentialOccurrences([1, 2, 3, 4, 5, 6, 7, 8])).toEqual({ up: 1, down: 0 });
    expect(countSequentialOccurrences([1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 3, 5])).toEqual({ up: 2, down: 1 });
    let seed = 65;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 800; n++) {
      const len = Math.floor(rnd() * 24);
      const p = Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8));
      const seq = collapseConsecutive(p);
      const runs = findSequentialZoneRuns(p);
      expect(runs.length, p.join(',')).toBe(limitSequentialRuns(runs, seq).length);
      const c = countSequentialOccurrences(p);
      expect(c.up > 0, 'up ' + p.join(',')).toBe(zoneHighlights(p).sequentialUp.length > 0);
      expect(c.down > 0, 'down ' + p.join(',')).toBe(zoneHighlights(p).sequentialDown.length > 0);
    }
  });
});

describe('spec 0065: tarja verde/vermelha contínua da linha', () => {
  it('acende no ponto que completa 5 zonas', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4]))).toBeNull();
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5]))).toBe('up');
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5]))).toBe('row-seq-up');
    expect(activeSequentialDirection(ok([8, 7, 6, 5, 4]))).toBe('down');
    expect(rowHighlightClass(ok([8, 7, 6, 5, 4]))).toBe('row-seq-down');
  });

  it('continua acesa depois de 5 zonas enquanto a sequência avança', () => {
    for (const p of [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7, 8], [1, 5, 6], [1, 6, 7]]) {
      expect(activeSequentialDirection(ok(p)), p.join(',')).toBe('up');
      expect(rowHighlightClass(ok(p)), p.join(',')).toBe('row-seq-up');
    }
    for (const p of [[8, 7, 6, 5, 4, 3], [8, 7, 6, 5, 4, 3, 2, 1], [8, 4, 3], [7, 6, 4, 3, 2]]) {
      expect(activeSequentialDirection(ok(p)), p.join(',')).toBe('down');
      expect(rowHighlightClass(ok(p)), p.join(',')).toBe('row-seq-down');
    }
  });

  it('permanecer na mesma zona da sequência mantém a tarja', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6, 6]))).toBe('up');
    expect(activeSequentialDirection(ok([8, 7, 6, 5, 4, 3, 3]))).toBe('down');
  });

  it('apaga quando a sequência inverte e a nova ainda não cobriu 5 zonas', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6, 5]))).toBeNull();
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5, 6, 5]))).toBe('');
    expect(activeSequentialDirection(ok([8, 7, 6, 5, 4, 3, 4]))).toBeNull();
  });

  it('a direção oposta vale quando a nova sequência já cobriu 5 zonas e termina na zona atual', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]))).toBe('down');
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]))).toBe('row-seq-down');
    expect(activeSequentialDirection(ok([8, 7, 6, 5, 4, 3, 4, 5, 6, 7, 8]))).toBe('up');
  });

  it('sequências com menos de 5 zonas e linhas não ok não acendem', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4]))).toBeNull();
    expect(activeSequentialDirection(ok([4, 3, 2, 1]))).toBeNull();
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(activeSequentialDirection(other(st, [1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull();
    }
  });

  it('a tarja amarela da Lateralização continua tendo prioridade', () => {
    const alt = [3, 4, 3, 4, 3, 4, 3, 4, 3, 4];
    expect(rowHighlightClass(ok(alt))).toBe('row-rep-5x');
  });

  it('coerência: a tarja fica acesa se e somente se o último selo do Detalhe tem contorno da sequência', () => {
    let seed = 650;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 1000; n++) {
      const len = Math.floor(rnd() * 24);
      const p = Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8));
      const last = p.length - 1;
      const h = zoneHighlights(p);
      const dir = activeSequentialDirection(ok(p));
      expect(dir !== null, 'sync ' + p.join(',')).toBe(p.length > 0 && h.sequential.includes(last));
      if (dir === 'up') expect(h.sequentialUp.includes(last) || h.sequentialDown.includes(last)).toBe(true);
      if (dir === 'down') expect(h.sequentialDown.includes(last) || h.sequentialUp.includes(last)).toBe(true);
    }
  });
});
