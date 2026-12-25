import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  matchesOverboughtTwice,
  matchesOversoldTwice,
  filterSequentialOccurrences,
} from '../app/shared/sequential-occurrences';
import { sequentialOccurrencesShare, overboughtShareTooltip, oversoldShareTooltip } from '../app/shared/sequential-share';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0081: exclusão mútua entre sobrevenda e sobrecompra nos filtros e percentuais.

const root = path.resolve(__dirname, '..');
const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

const UP = ok('UP', [1, 2, 3, 4, 5, 6]);
const DOWN = ok('DOWN', [8, 7, 6, 5, 4, 3]);
const BOTH = ok('BOTH', [1, 2, 3, 4, 5, 4, 3, 2, 1]);
// Lateralização Z4, Z5 repetida (contorno branco) depois de uma subida ou de uma descida.
const UP_LAT = ok('UPLAT', [1, 2, 3, 4, 5, 4, 5, 4, 5, 4, 5, 4, 5, 4, 5]);
const DOWN_LAT = ok('DOWNLAT', [8, 7, 6, 5, 4, 5, 4, 5, 4, 5, 4, 5, 4, 5, 4]);
const NONE = ok('NONE', [3, 4, 3]);

describe('spec 0081: Sobrevendido', () => {
  it('entra com sobrevenda e sem sobrecompra', () => {
    expect(matchesOversoldTwice(DOWN)).toBe(true);
  });

  it('continua entrando com sobrevenda e lateralização, sem sobrecompra', () => {
    expect(matchesOversoldTwice(DOWN_LAT)).toBe(true);
  });

  it('sai quando tem sobrecompra', () => {
    expect(matchesOversoldTwice(BOTH)).toBe(false);
    expect(matchesOversoldTwice(UP)).toBe(false);
  });

  it('o filtro mostra só as sobrevendidas sem sobrecompra', () => {
    expect(syms(filterSequentialOccurrences([UP, DOWN, BOTH, DOWN_LAT, UP_LAT, NONE], false, true))).toEqual(['DOWN', 'DOWNLAT']);
  });
});

describe('spec 0081: Sobrecomprado', () => {
  it('entra com sobrecompra e sem sobrevenda', () => {
    expect(matchesOverboughtTwice(UP)).toBe(true);
  });

  it('continua entrando com sobrecompra e lateralização, sem sobrevenda', () => {
    expect(matchesOverboughtTwice(UP_LAT)).toBe(true);
  });

  it('sai quando tem sobrevenda', () => {
    expect(matchesOverboughtTwice(BOTH)).toBe(false);
    expect(matchesOverboughtTwice(DOWN)).toBe(false);
  });

  it('o filtro mostra só as sobrecompradas sem sobrevenda', () => {
    expect(syms(filterSequentialOccurrences([UP, DOWN, BOTH, DOWN_LAT, UP_LAT, NONE], true, false))).toEqual(['UP', 'UPLAT']);
  });

  it('os dois ligados: OU, sem criptos com as duas direções', () => {
    expect(syms(filterSequentialOccurrences([UP, DOWN, BOTH, DOWN_LAT, UP_LAT, NONE], true, true))).toEqual(['UP', 'DOWN', 'DOWNLAT', 'UPLAT']);
  });
});

describe('spec 0081: percentuais e dicas', () => {
  const rows = [UP, DOWN, BOTH, DOWN_LAT, UP_LAT, NONE];

  it('os percentuais contam exatamente as linhas de cada filtro', () => {
    const s = sequentialOccurrencesShare(rows);
    expect(s.overboughtCount).toBe(filterSequentialOccurrences(rows, true, false).length);
    expect(s.oversoldCount).toBe(filterSequentialOccurrences(rows, false, true).length);
    expect(s).toEqual({ overboughtCount: 2, oversoldCount: 2, total: 6, overboughtPct: (2 / 6) * 100, oversoldPct: (2 / 6) * 100 });
  });

  it('as dicas refletem a nova regra', () => {
    const s = sequentialOccurrencesShare(rows);
    expect(overboughtShareTooltip(s)).toBe('Sobrecomprado: pelo menos 1 ocorrência de sobrecompra e nenhuma de sobrevenda no Detalhe: 2/6 (33%) · clique para filtrar a tabela');
    expect(oversoldShareTooltip(s)).toBe('Sobrevendido: pelo menos 1 ocorrência de sobrevenda e nenhuma de sobrecompra no Detalhe: 2/6 (33%) · clique para filtrar a tabela');
  });
});
