import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countRepeatedOccurrences } from '../app/shared/lateral-occurrences';
import { zoneHighlights } from '../app/shared/zone-highlights';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0069: percentual no botão de Lateralização da linha de status.
// Spec 0092: o botão de Lateralização, o seu percentual e o seu filtro foram removidos.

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

describe('spec 0069: percentual ao lado do ícone de Lateralização (removido pela spec 0092)', () => {
  it('o botão e o percentual não estão mais na linha de status', () => {
    expect(status).not.toContain('market-lateral');
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-occurrences-share.ts'))).toBe(false);
  });

  it('mantém a ordem dos itens restantes da linha de status', () => {
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold', 'market-overbought', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
  });
});

describe('spec 0069: contagem de ocorrências usada pelo antigo percentual', () => {
  it('conta ocorrências como o Detalhe realça a Lateralização', () => {
    const rows = [ok('A', ONE), ok('B', LONG), ok('C', NONE), ok('D', [1, 2, 3])];
    expect(rows.filter((r) => countRepeatedOccurrences(r.path) > 0).map((r) => r.symbol)).toEqual(['A', 'B']);
    for (const r of rows) expect(countRepeatedOccurrences(r.path) > 0).toBe(zoneHighlights(r.path).repeated.length > 0);
  });

  it('sem base, o texto de percentual continua "—"', () => {
    expect(other('L', 'loading', ONE).status).toBe('loading');
    expect(formatSignalSharePct(undefined)).toBe('—');
  });
});

describe('spec 0069: atualização no renderer', () => {
  it('não atualiza mais percentual, classe neutral nem dica da Lateralização', () => {
    for (const s of ['lateralPctEl', 'market-lateral-pct', 'renderLateralShare', 'lateralOccurrencesShare', 'lateralBtn']) {
      expect(renderer).not.toContain(s);
    }
  });

  it('o filtro e o clique da Lateralização foram removidos (spec 0092)', () => {
    expect(renderer).not.toContain('filterLateralTwice');
    expect(renderer).not.toContain('repeatedZonesOnly');
    expect(renderer).toContain('const sequentialFiltered = filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly);');
  });
});
