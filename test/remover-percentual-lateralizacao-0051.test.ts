import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countRepeatedOccurrences } from '../app/shared/lateral-occurrences';
import { zoneHighlights } from '../app/shared/zone-highlights';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0051: o botão de Lateralização fica só com o ícone e o "2x", sem percentual.
// Spec 0092: o botão de Lateralização foi removido da linha de status.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

describe('spec 0051: botão de Lateralização (removido pela spec 0092)', () => {
  it('o botão, o ícone e o percentual não estão mais na linha de status', () => {
    expect(status).not.toContain('market-lateral');
    expect(html).not.toContain('lateral-toggle');
  });

  it('renderer não atualiza mais o percentual da Lateralização', () => {
    for (const s of ['lateralPctEl', 'renderLateralShare', 'lateralOccurrencesShare', 'market-lateral-pct', 'LATERAL_ICON']) {
      expect(renderer).not.toContain(s);
    }
  });

  it('lateral-share.ts foi removido com o botão', () => {
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-share.ts'))).toBe(false);
  });

  it('CSS: regras do botão removidas e botões de direção mantidos', () => {
    expect(css).not.toContain('.lateral-toggle');
    expect(css).toMatch(/\.direction-toggle\s*\{[^}]*padding:\s*2px 4px/);
  });
});

describe('spec 0051: o resto continua igual', () => {
  const alt = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
  const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });

  it('a regra da Lateralização continua marcando as ocorrências no Detalhe, sem filtro na tabela', () => {
    const one = ok('ONE', alt(3, 4, 10));
    const two = ok('TWO', [...alt(3, 4, 10), 6, ...alt(5, 6, 10)]);
    for (const r of [one, two]) {
      expect(countRepeatedOccurrences(r.path)).toBeGreaterThan(0);
      expect(zoneHighlights(r.path).repeated.length).toBeGreaterThan(0);
    }
    expect(renderer).not.toContain('filterLateralTwice');
    expect(renderer).not.toContain('lateralBtn');
    expect(renderer).not.toContain('repeatedZonesOnly');
  });

  it('a ordem dos 11 itens e o percentual da Zona de Acumulação continuam', () => {
    const ids = [
      'market-bull',
      'market-bear',
      'market-support',
      'market-resistance',
      'market-oversold',
      'market-overbought',
      'market-accumulation',
      'market-expectation',
      'market-layers',
      'market-panorama',
      'market-taker',
      'market-weather',
    ];
    const all = Array.from(status.matchAll(/id="(market-[a-z]+)"/g)).map((m) => m[1]);
    expect(all).toEqual(ids);
    expect(status).toContain('id="market-accumulation-pct"');
    // Spec 0065: o "2x" foi removido dos botões de Sobrecomprado e Sobrevendido.
    expect(status).not.toContain('id="market-overbought-2x"');
    expect(status).not.toContain('id="market-oversold-2x"');
    expect(status).not.toContain('id="market-lateral-2x"');
  });
});
