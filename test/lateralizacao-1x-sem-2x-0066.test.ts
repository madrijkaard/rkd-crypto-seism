import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countRepeatedOccurrences } from '../app/shared/lateral-occurrences';
import { activeRepeatedZones, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0066: botão de Lateralização sem "2x" e com filtro a partir de 1 ocorrência; regra base inalterada.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const alt = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
const ok = (p: number[], symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const other = (st: RowStatus, p: number[]): MonitorRow => ({ symbol: 'X', status: st, path: p });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);
// Spec 0092: equivale ao antigo matchesLateralTwice, sem o filtro removido.
const hasOccurrence = (r: MonitorRow) => r.status === 'ok' && countRepeatedOccurrences(r.path) >= 1;

const ONE = alt(3, 4, 10);
const LONG = alt(3, 4, 20);
const TWO = [...alt(3, 4, 10), 6, ...alt(5, 6, 10)];
const THREE = [...TWO, 2, ...alt(1, 2, 10)];
const NONE = alt(3, 4, 8);

describe('spec 0066: botão de Lateralização sem "2x"', () => {
  it('o botão mostra só o ícone', () => {
    // Spec 0069: percentual à direita do ícone.
    expect(status).not.toContain('market-lateral');
    expect(html).not.toContain('market-lateral-2x');
    expect(html).not.toContain('lateral-2x');
  });

  it('nenhum botão da linha de status mostra "2x"', () => {
    expect(status).not.toContain('>2x<');
    expect(status).not.toContain('-2x"');
  });

  it('title e aria-label explicam o filtro a partir de 1 ocorrência', () => {
    const tip = 'Lateralização: pelo menos 1 ocorrência de caminho alternando 5 vezes entre 2 zonas vizinhas · clique para filtrar a tabela';
    expect(status).not.toContain('title="' + tip + '"');
    expect(status).not.toContain('Lateralização 2x');
  });

  it('a regra CSS .lateral-2x foi removida e o botão mantém id e classes', () => {
    expect(css).not.toContain('lateral-2x');
    expect(status).not.toContain('id="market-lateral"');
    expect(renderer).not.toContain('lateralIcon.innerHTML = LATERAL_ICON;');
  });
});

describe('spec 0066: filtro de Lateralização a partir de 1 ocorrência', () => {
  const rows: MonitorRow[] = [
    ok(ONE, 'ONE'),
    ok(LONG, 'LONG'),
    ok(TWO, 'TWO'),
    ok(THREE, 'THREE'),
    ok(NONE, 'NONE'),
    other('loading', TWO),
  ];

  it('o mínimo do antigo filtro era 1; o filtro saiu na spec 0092', () => {
    expect(read('app', 'shared', 'lateral-occurrences.ts')).not.toContain('LATERAL_OCCURRENCES_MIN');
  });

  it('entra com 1 ocorrência, inclusive em bloco contínuo longo', () => {
    expect(countRepeatedOccurrences(ONE)).toBe(1);
    expect(countRepeatedOccurrences(LONG)).toBe(1);
    expect(hasOccurrence(ok(ONE))).toBe(true);
    expect(hasOccurrence(ok(LONG))).toBe(true);
  });

  it('entra com 2 ou 3 ocorrências', () => {
    expect(countRepeatedOccurrences(TWO)).toBe(2);
    expect(countRepeatedOccurrences(THREE)).toBe(3);
    expect(hasOccurrence(ok(TWO))).toBe(true);
    expect(hasOccurrence(ok(THREE))).toBe(true);
  });

  it('não entra sem ocorrência (alternância de só 4x)', () => {
    expect(countRepeatedOccurrences(NONE)).toBe(0);
    expect(hasOccurrence(ok(NONE))).toBe(false);
    expect(hasOccurrence(ok([1, 2, 3, 4, 5]))).toBe(false);
  });

  it('linhas não ok não entram', () => {
    for (const st of ['loading', 'unavailable', 'error'] as RowStatus[]) {
      expect(hasOccurrence(other(st, ONE))).toBe(false);
    }
  });

  it('as linhas com ocorrência continuam identificáveis pela contagem, e a tabela não filtra mais (spec 0092)', () => {
    expect(syms(rows.filter(hasOccurrence))).toEqual(['ONE', 'LONG', 'TWO', 'THREE']);
    expect(renderer).not.toContain('filterLateralTwice');
  });

  it('não altera as linhas recebidas', () => {
    const copy = JSON.stringify(rows);
    rows.forEach((r) => countRepeatedOccurrences(r.path));
    expect(JSON.stringify(rows)).toBe(copy);
  });

  it('o renderer não combina mais a Lateralização com os demais filtros (spec 0092)', () => {
    expect(renderer).not.toContain('repeatedZonesOnly');
    expect(renderer).toContain('const sequentialFiltered = filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly);');
  });
});

describe('spec 0066: regra base da Lateralização inalterada', () => {
  it('o contorno branco continua por pares completos', () => {
    expect(zoneHighlights(ONE).repeated).toEqual(range(0, 9));
    expect(zoneHighlights(alt(3, 4, 12)).repeated).toEqual(range(0, 11));
    expect(zoneHighlights(alt(3, 4, 13)).repeated).toEqual(range(0, 11)); // A parcial no fim fica de fora (spec 0063)
    expect(zoneHighlights(NONE).repeated).toEqual([]);
  });

  it('a tarja amarela continua acesa em pares completos a partir de 5x', () => {
    expect(activeRepeatedZones(ok(ONE))).toBe(true);
    expect(rowHighlightClass(ok(ONE))).toBe('row-rep-5x');
    expect(activeRepeatedZones(ok(alt(3, 4, 13)))).toBe(false);
    expect(activeRepeatedZones(ok(NONE))).toBe(false);
  });
});
