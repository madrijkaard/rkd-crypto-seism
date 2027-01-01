import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { zoneHighlights, rowHighlightClass } from '../app/shared/zone-highlights';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0047: os botões e filtros de Sobrecompra e Sobrevenda foram removidos pela spec 0130.
// Os destaques do Detalhe e das linhas continuam.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });

describe('spec 0047: destaques preservados', () => {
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
});
