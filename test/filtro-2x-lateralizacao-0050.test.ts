import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  LATERAL_OCCURRENCES_MIN,
  countRepeatedOccurrences,
  filterLateralTwice,
  matchesLateralTwice,
} from '../app/shared/lateral-occurrences';
import { filterRepeatedZones, hasRepeatedZones } from '../app/shared/repeated-zones';
import { lateralShare } from '../app/shared/lateral-share';
import { zoneHighlights, rowHighlightClass } from '../app/shared/zone-highlights';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0050: termo "2x" e filtro de pelo menos 2 ocorrências no botão de Lateralização.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const alt = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (symbol: string, st: RowStatus, p: number[]): MonitorRow => ({ symbol, status: st, path: p });
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

const ONE = alt(3, 4, 10);
const TWO_DIFF = [...alt(3, 4, 10), 6, ...alt(5, 6, 10)];
const TWO_SAME = [...alt(3, 4, 10), 6, ...alt(3, 4, 10)];
const THREE = [...TWO_DIFF, 2, ...alt(1, 2, 10)];

describe('spec 0050: contagem de ocorrências de Lateralização como no Detalhe', () => {
  it('bloco do mesmo par, mesmo longo, conta 1 ocorrência', () => {
    expect(countRepeatedOccurrences(ONE)).toBe(1);
    expect(countRepeatedOccurrences(alt(3, 4, 12))).toBe(1);
    expect(countRepeatedOccurrences(alt(3, 4, 20))).toBe(1);
    expect(countRepeatedOccurrences([...ONE, 3])).toBe(1);
  });

  it('blocos separados por outras zonas contam separadamente', () => {
    expect(countRepeatedOccurrences(TWO_DIFF)).toBe(2);
    expect(countRepeatedOccurrences(TWO_SAME)).toBe(2);
    expect(countRepeatedOccurrences(THREE)).toBe(3);
  });

  it('blocos encostados de pares diferentes viram um trecho contínuo e contam 1', () => {
    expect(countRepeatedOccurrences([...alt(3, 4, 10), ...alt(4, 5, 10)])).toBe(1);
  });

  it('menos de 5 alternâncias não conta; repetições consecutivas são juntadas', () => {
    expect(countRepeatedOccurrences(alt(3, 4, 8))).toBe(0);
    expect(countRepeatedOccurrences([3, 3, 4, 4, 3, 4, 3, 4, 3, 4, 3, 4])).toBe(1);
    expect(countRepeatedOccurrences([])).toBe(0);
    expect(countRepeatedOccurrences(undefined)).toBe(0);
  });

  it('uma ocorrência existe exatamente quando o Detalhe realça Lateralização', () => {
    for (const p of [ONE, TWO_DIFF, TWO_SAME, THREE, alt(3, 4, 8), alt(3, 4, 20)]) {
      expect(countRepeatedOccurrences(p) > 0, p.join(',')).toBe(zoneHighlights(p).repeated.length > 0);
    }
  });
});

describe('spec 0050: filtro de pelo menos 2 ocorrências', () => {
  const rows: MonitorRow[] = [
    ok('ONE', ONE),
    ok('LONG', alt(3, 4, 20)),
    ok('TWO', TWO_DIFF),
    ok('THREE', THREE),
    ok('NONE', alt(3, 4, 8)),
    other('LOAD', 'loading', TWO_DIFF),
  ];

  it('o mínimo é 2', () => {
    expect(LATERAL_OCCURRENCES_MIN).toBe(2);
  });

  it('botão ligado: entra com 2 ou mais ocorrências, não entra com 0 ou 1', () => {
    expect(matchesLateralTwice(ok('A', ONE))).toBe(false);
    expect(matchesLateralTwice(ok('A', alt(3, 4, 20)))).toBe(false);
    expect(matchesLateralTwice(ok('A', TWO_DIFF))).toBe(true);
    expect(matchesLateralTwice(ok('A', THREE))).toBe(true);
    expect(syms(filterLateralTwice(rows, true))).toEqual(['TWO', 'THREE']);
  });

  it('botão desligado devolve todas as linhas', () => {
    expect(syms(filterLateralTwice(rows, false))).toEqual(syms(rows));
  });

  it('linhas não ok não entram', () => {
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(matchesLateralTwice(other('X', st, TWO_DIFF))).toBe(false);
    }
  });

  it('não altera as linhas recebidas', () => {
    const copy = JSON.stringify(rows);
    filterLateralTwice(rows, true);
    expect(JSON.stringify(rows)).toBe(copy);
  });

  it('o percentual do botão conta só 2 ou mais ocorrências', () => {
    expect(lateralShare(rows)).toEqual({ lateralCount: 2, total: 5, lateralPct: 40 });
  });
});

describe('spec 0050: nada fora do botão de Lateralização muda', () => {
  it('as funções antigas continuam com a regra de pelo menos 1 ocorrência', () => {
    expect(hasRepeatedZones(ONE)).toBe(true);
    expect(syms(filterRepeatedZones([ok('ONE', ONE), ok('NONE', alt(3, 4, 8))], true))).toEqual(['ONE']);
  });

  it('o Detalhe continua realçando a Lateralização como antes', () => {
    expect(zoneHighlights(ONE).repeated).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(zoneHighlights(alt(3, 4, 20)).repeated).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(renderer).toContain('const highlights = zoneHighlights(row.path);');
    expect(renderer).toContain('row.path.forEach((z, i) => {');
  });

  it('o fundo amarelo da linha continua com a regra antiga', () => {
    expect(rowHighlightClass(ok('A', ONE))).toBe('row-rep-5x');
  });

  it('renderer usa o filtro "2x" só na etapa da Lateralização', () => {
    expect(renderer).toContain('const repeatedFiltered = filterLateralTwice(textFiltered, repeatedZonesOnly);');
    expect(renderer).not.toContain('filterRepeatedZones(');
    expect(renderer).toContain('const sequentialFiltered = filterSequentialOccurrences(repeatedFiltered, overboughtOnly, oversoldOnly);');
  });
});

describe('spec 0050: termo "2x" no botão de Lateralização', () => {
  it('o "2x" fica entre o ícone e o percentual', () => {
    expect(status).toContain(
      '<span id="market-lateral-icon" class="signal-share-icon"></span><span id="market-lateral-2x" class="lateral-2x" aria-hidden="true">2x</span><span id="market-lateral-pct" class="signal-share-pct">—</span>',
    );
  });

  it('CSS do "2x" igual ao dos botões de direção', () => {
    const rule = (sel: string) => css.match(new RegExp(sel.replace(/\./g, '\\.') + '\\s*\\{([^}]*)\\}'))?.[1].trim() ?? '';
    expect(rule('.lateral-toggle .lateral-2x')).toBe(rule('.direction-toggle .direction-2x'));
    expect(rule('.lateral-toggle .lateral-2x')).toContain('font-size: 13px');
  });
});
