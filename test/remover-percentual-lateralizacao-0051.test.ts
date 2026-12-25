import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LATERAL_ICON } from '../app/shared/lateral-share';
import { filterLateralTwice } from '../app/shared/lateral-occurrences';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0051: o botão de Lateralização fica só com o ícone e o "2x", sem percentual.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const share = read('app', 'shared', 'lateral-share.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
const TIP =
  'Lateralização: pelo menos 1 ocorrência de caminho alternando 5 vezes entre 2 zonas vizinhas · clique para filtrar a tabela';
const rule = (sel: string) => css.match(new RegExp(sel.replace(/\./g, '\\.') + '\\s*\\{([^}]*)\\}'))?.[1] ?? '';

describe('spec 0051: botão de Lateralização sem percentual', () => {
  it('o botão tem o ícone (spec 0066: sem o "2x") e, desde a spec 0069, o percentual', () => {
    expect(status).toContain(
      '<button type="button" id="market-lateral" class="signal-share lateral-toggle" aria-pressed="false" title="' +
        TIP +
        '" aria-label="' +
        TIP +
        '"><span id="market-lateral-icon" class="signal-share-icon"></span><span id="market-lateral-pct" class="signal-share-pct">—</span></button>',
    );
    expect(html).toContain('market-lateral-pct');
    expect(TIP).not.toContain('%');
  });

  it('renderer volta a atualizar o percentual da Lateralização (spec 0069)', () => {
    for (const s of ['lateralPctEl', 'renderLateralShare', 'lateralOccurrencesShare', 'market-lateral-pct']) {
      expect(renderer).toContain(s);
    }
    expect(renderer).toContain("import { LATERAL_ICON } from '../shared/lateral-share.js';");
    expect(renderer).toContain('lateralIcon.innerHTML = LATERAL_ICON;');
  });

  it('lateral-share.ts guarda só o ícone', () => {
    expect(LATERAL_ICON).toContain('<svg');
    expect(share).toContain('export const LATERAL_ICON');
    expect(share).not.toContain('lateralShare');
    expect(share).not.toContain('LateralShare');
    expect(share).not.toContain('matchesLateralTwice');
  });

  it('CSS: sem regra de percentual e com o espaçamento dos botões "2x" de direção', () => {
    expect(css).not.toContain('.lateral-toggle .signal-share-pct');
    const pad = (sel: string) => (rule(sel).match(/padding:\s*[^;]+;/) ?? [''])[0] + (rule(sel).match(/margin:\s*[^;]+;/) ?? [''])[0];
    expect(pad('.lateral-toggle')).toBe(pad('.direction-toggle'));
    expect(rule('.lateral-toggle')).toMatch(/padding:\s*2px 4px/);
  });
});

describe('spec 0051: o resto continua igual', () => {
  const alt = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
  const ok = (symbol: string, p: number[]): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });

  it('o filtro de Lateralização (a partir de 1 ocorrência, spec 0066), o clique e o estado ativo continuam', () => {
    const one = ok('ONE', alt(3, 4, 10));
    const two = ok('TWO', [...alt(3, 4, 10), 6, ...alt(5, 6, 10)]);
    expect(filterLateralTwice([one, two], true).map((r) => r.symbol)).toEqual(['ONE', 'TWO']);
    expect(renderer).toContain('const repeatedFiltered = filterLateralTwice(textFiltered, repeatedZonesOnly);');
    expect(renderer).toContain("lateralBtn.addEventListener('click', () => {");
    expect(renderer).toContain("lateralBtn.classList.toggle('active', repeatedZonesOnly);");
    expect(css).toMatch(/\.lateral-toggle\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--yellow\)/);
  });

  it('a ordem dos 10 itens e o percentual da Zona de Acumulação continuam', () => {
    const ids = [
      'market-bull',
      'market-bear',
      'market-support',
      'market-resistance',
      'market-oversold',
      'market-lateral',
      'market-overbought',
      'market-accumulation',
      'market-stack',
      'market-layers',
      'market-weather',
    ];
    const all = Array.from(status.matchAll(/id="(market-[a-z]+)"/g)).map((m) => m[1]);
    expect(all).toEqual(ids);
    expect(status).toContain('id="market-accumulation-pct"');
    // Spec 0065: o "2x" foi removido dos botões de Sobrecomprado e Sobrevendido.
    expect(status).not.toContain('id="market-overbought-2x"');
    expect(status).not.toContain('id="market-oversold-2x"');
    // Spec 0066: o "2x" foi removido do botão de Lateralização.
    expect(status).not.toContain('id="market-lateral-2x"');
  });
});
