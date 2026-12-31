import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { countRepeatedOccurrences } from '../app/shared/lateral-occurrences';
import { hasRepeatedZones, REPEATED_ZONE_PAIRS } from '../app/shared/repeated-zones';
import { activeRepeatedZones, rowHighlightClass, zoneHighlights } from '../app/shared/zone-highlights';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0092: remoção do botão de Lateralização da linha de status e do seu filtro na tabela principal,
// preservando a regra e a visualização da lateralização.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));

const alt = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
const ok = (p: number[], symbol = 'AAAUSDT'): MonitorRow => ({ symbol, status: 'ok', zone: p[p.length - 1], path: p });
const ONE = alt(3, 4, 10);
const NONE = alt(3, 4, 8);

describe('spec 0092: botão de Lateralização removido da linha de status', () => {
  it('não há mais botão, ícone, percentual nem classe da Lateralização no HTML', () => {
    for (const s of ['market-lateral', 'market-lateral-icon', 'market-lateral-pct', 'lateral-toggle']) {
      expect(html).not.toContain(s);
    }
  });

  it('a linha de status tem 10 indicadores, com Sobrecomprado logo depois de Sobrevendido', () => {
    const ids = [...status.matchAll(/id="(market-[a-z]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull',
      'market-bear',
      'market-support',
      'market-resistance',
      'market-oversold',
      'market-overbought',
      'market-accumulation',
      'market-stack',
      'market-layers',
      'market-expectation',
      'market-weather',
    ]);
    expect(ids).toHaveLength(11);
  });

  it('o CSS não tem mais as regras do botão', () => {
    expect(css).not.toContain('.lateral-toggle');
  });

  it('os módulos exclusivos do botão e do percentual foram removidos', () => {
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-share.ts'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-occurrences-share.ts'))).toBe(false);
    const mod = read('app', 'shared', 'lateral-occurrences.ts');
    for (const s of ['filterLateralTwice', 'matchesLateralTwice', 'LATERAL_OCCURRENCES_MIN']) expect(mod).not.toContain(s);
    expect(mod).toContain('export function countRepeatedOccurrences');
  });

  it('o renderer não referencia mais o botão, o percentual nem o ícone', () => {
    for (const s of ['lateralBtn', 'lateralIcon', 'lateralPctEl', 'renderLateralShare', 'syncLateralButton', 'lateralOccurrencesShare', 'LATERAL_ICON', '#market-lateral']) {
      expect(renderer).not.toContain(s);
    }
  });
});

describe('spec 0092: filtragem de Lateralização removida da tabela principal', () => {
  it('o renderer não tem mais o estado nem a etapa do filtro', () => {
    expect(renderer).not.toContain('repeatedZonesOnly');
    expect(renderer).not.toContain('filterLateralTwice');
    expect(renderer).not.toContain('repeatedFiltered');
  });

  it('os filtros restantes continuam encadeados a partir do filtro de texto', () => {
    expect(renderer).toContain('const textFiltered = filterRows(ordered, filterQuery);');
    expect(renderer).toContain('const sequentialFiltered = filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly);');
    expect(renderer).toContain('const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);');
    expect(renderer).toContain("const filterActive = parseFilterTerms(filterQuery).length > 0 || overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;");
  });
});

describe('spec 0092: regra e visualização da lateralização preservadas', () => {
  it('a regra de duplas alternando a partir de 5x continua igual', () => {
    expect(REPEATED_ZONE_PAIRS).toBe(5);
    expect(hasRepeatedZones(ONE)).toBe(true);
    expect(hasRepeatedZones(NONE)).toBe(false);
    expect(countRepeatedOccurrences(ONE)).toBe(1);
    expect(countRepeatedOccurrences(NONE)).toBe(0);
  });

  it('a coluna Detalhe continua realçando a lateralização com o contorno branco', () => {
    expect(zoneHighlights(ONE).repeated).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(zoneHighlights(NONE).repeated).toEqual([]);
    expect(renderer).toContain('const highlights = zoneHighlights(row.path);');
    expect(renderer).toContain("isRepeated ? 'Lateralização' : ''");
    expect(css).toMatch(/\.tt-path \.zone-badge\.zone-aura \{[^}]*#fff/);
  });

  it('o destaque branco da linha continua com a lateralização ativa', () => {
    expect(activeRepeatedZones(ok(ONE))).toBe(true);
    expect(rowHighlightClass(ok(ONE))).toBe('row-rep-5x');
    expect(rowHighlightClass(ok(NONE))).toBe('');
    expect(renderer).toContain('const highlight = rowHighlightClass(row);');
    expect(css).toMatch(/tbody tr\.row-rep-5x \{/);
  });

  it('os modais continuam mostrando os contornos da lateralização', () => {
    expect(renderer).toContain("detail.id = 'stack-chart-detail';");
    expect(renderer).toContain("detail.id = 'zone-chart-detail';");
    expect(renderer.match(/const highlights = zoneHighlights\(p\.countedZones\);/g)).toHaveLength(2);
    expect(renderer.match(/applyZoneAura\(badge, i, highlights\);/g)?.length).toBeGreaterThanOrEqual(3);
    expect(css).toMatch(/\.stack-chart-selection-zones \.zone-badge\.zone-aura \{/);
  });
});
