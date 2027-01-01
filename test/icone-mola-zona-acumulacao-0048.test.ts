import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ACCUMULATION_ICON } from '../app/shared/accumulation-icon';
import { hasAdjacentTopZones, matchesAdjacentTopZones } from '../app/shared/zone-activity';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0048: o check-box "Zona de Acumulação" vira o botão de mola na linha de status, com a mesma função.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));
const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));
const ok = (symbol: string, mostActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone: 4,
  path: [4],
  mostActiveZones,
});

describe('spec 0048: remoção do check-box "Zona de Acumulação"', () => {
  it('o check-box saiu do HTML e do renderer', () => {
    expect(html).not.toContain('adjacent-zones-filter');
    expect(html).not.toContain('class="check"');
    expect(renderer).not.toContain('adjacent-zones-filter');
    expect(renderer).not.toContain('adjacentZonesFilter');
  });

  it('a linha de filtros mantém a busca, "Ordem por marketcap" e a barra de carregamento', () => {
    expect(filter).toContain('id="symbol-filter"');
    expect(filter).toContain('id="marketcap-sort"');
    expect(filter).toContain('<div class="progress">');
    expect(filter.indexOf('id="marketcap-sort"')).toBeGreaterThan(filter.indexOf('id="symbol-filter"'));
    expect(filter.indexOf('<div class="progress">')).toBeGreaterThan(filter.indexOf('id="marketcap-sort"'));
  });

  it('as regras CSS do check-box foram removidas', () => {
    expect(css).not.toMatch(/\.filter \.check/);
  });
});

describe('spec 0048: botão de mola na linha de status', () => {
  it('é um botão desligado no início, com percentual (spec 0049) e tooltip inicial "Calculando…"', () => {
    expect(status).toContain(
      // Spec 0058: sem aria-pressed; o botão abre o modal do reservatório.
      '<button type="button" id="market-accumulation" class="signal-share accumulation-toggle" title="Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas" aria-label="Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas" aria-haspopup="dialog" aria-controls="accumulation-reservoir-modal">' +
        '<span id="market-accumulation-icon" class="signal-share-icon"></span><span id="market-accumulation-pct" class="signal-share-pct"><span class="accumulation-count-top">—</span><span class="accumulation-count-separator"> / </span><span class="accumulation-count-bottom">—</span></span></button>',
    );
    expect(status).toContain('market-accumulation-pct');
    expect(html.match(/id="market-accumulation"/g)).toHaveLength(1);
  });

  it('fica na ordem: Touro, Urso, Suporte, Resistência, Sobrevendido, Lateralização, Sobrecomprado, Zona de Acumulação, tempo (spec 0071)', () => {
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
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
    const all = Array.from(status.matchAll(/id="(market-[a-z]+)"/g)).map((m) => m[1]);
    expect(all).toEqual(ids);
  });

  it('o ícone é um SVG 24×24 com duas placas brancas e espiral em branco e azul-ciano #38bdf8', () => {
    expect(ACCUMULATION_ICON).toMatch(/^<svg /);
    expect(ACCUMULATION_ICON).toContain('width="24" height="24"');
    expect(ACCUMULATION_ICON).toContain('aria-hidden="true"');
    // Spec 0057: a Zona de Acumulação passa a mostrar a seta em ziguezague dentro do canal.
    expect(ACCUMULATION_ICON).toContain('#f0b90b');
    expect(ACCUMULATION_ICON).toContain('#d1d4dc');
    expect(ACCUMULATION_ICON).toContain('<polyline');
    expect((ACCUMULATION_ICON.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(5);
  });

  // Spec 0058: o estado ativo (filtro ligado) saiu; cursor e hover continuam.
  it('CSS: cursor pointer e hover azul-ciano, sem estado ativo', () => {
    expect(css).toMatch(/\.accumulation-toggle\s*\{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(/\.accumulation-toggle:hover\s*\{[^}]*rgba\(56, 189, 248, 0\.12\)/);
    expect(css).not.toMatch(/\.accumulation-toggle\.active/);
    expect(css).not.toMatch(/\.accumulation-toggle\[aria-pressed="true"\]/);
  });

  // Spec 0058: o clique abre o reservatório, sem alternar filtro.
  it('renderer coloca o ícone e abre o reservatório no clique', () => {
    expect(renderer).toMatch(/from '\.\.\/shared\/accumulation-icon\.js'/);
    expect(renderer).toContain("$<HTMLSpanElement>('#market-accumulation-icon').innerHTML = ACCUMULATION_ICON;");
    expect(renderer).toContain("accumulationBtn.addEventListener('click', () => openAccumulationReservoir());");
    expect(renderer).not.toContain('adjacentZonesOnly');
    expect(renderer).not.toContain('syncAccumulationButton');
  });
});

describe('spec 0048: função da Zona de Acumulação intacta', () => {
  const rows = [ok('ADJ', [5, 3, 4]), ok('GAP', [5, 3, 2]), ok('TOP', [8, 6, 7])];

  it('não filtra mais a tabela pela Zona de Acumulação; os outros filtros continuam', () => {
    // Spec 0072: Suporte e Resistência filtram depois dos botões de direção.
    expect(renderer).toContain('const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);');
    expect(renderer).toContain('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);');
    expect(renderer).toContain("const filterActive = parseFilterTerms(filterQuery).length > 0 || overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;");
    expect(renderer).toContain('filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly)');
  });

  it('a regra das 3 mais ativas vizinhas continua igual', () => {
    expect(hasAdjacentTopZones([5, 3, 4])).toBe(true);
    expect(hasAdjacentTopZones([5, 3, 2])).toBe(false);
    expect(rows.filter(matchesAdjacentTopZones).map((r) => r.symbol)).toEqual(['ADJ', 'TOP']);
    expect(rows.map((r) => r.symbol)).toEqual(['ADJ', 'GAP', 'TOP']);
  });
});
