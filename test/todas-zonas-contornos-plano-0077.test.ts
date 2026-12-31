import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countedZones } from '../app/shared/stack-chart';
import { zoneChartPoints } from '../app/shared/zone-chart';
import { zoneHighlights } from '../app/shared/zone-highlights';

// Spec 0077: todas as zonas percorridas e contornos do "Detalhe" no plano cartesiano. Spec 0118: a tela "Volatilidade por Acumulação" foi removida; os testes usam a tela "Criptos em Sobrecompra ou Sobrevenda".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

describe('spec 0077: todas as zonas percorridas', () => {
  const cases: Array<[number[], number[], number]> = [
    [[8, 7, 6, 7, 6, 7], [8, 7, 6, 7, 6, 7], 6],
    [[8, 7, 6, 7, 6, 7, 6], [8, 7, 6, 7, 6, 7, 6], 7],
    [[3, 4, 3, 4, 3, 4], [3, 4, 3, 4, 3, 4], 6],
    [[3, 4, 3, 4, 5], [3, 4, 3, 4, 5], 5],
    [[3, 4, 3], [3, 4, 3], 3],
    [[1, 2, 3, 4], [1, 2, 3, 4], 4],
    [[5], [5], 1],
    [[], [], 0],
  ];
  for (const [p, z, n] of cases) {
    it(JSON.stringify(p) + ' = ' + n, () => {
      expect(countedZones(p)).toEqual(z);
      expect(countedZones(p).length).toBe(n);
    });
  }

  it('remove só repetições seguidas e zonas inválidas, como o "Detalhe"', () => {
    expect(countedZones([3, 3, 4, 5])).toEqual([3, 4, 5]);
    expect(countedZones([3, -1, 4])).toEqual([3, 4]);
    expect(countedZones(undefined)).toEqual([]);
  });

  it('zoneChartPoints usa a sequência completa', () => {
    const [p] = zoneChartPoints([{ symbol: 'HYPEUSDT', status: 'ok', zone: 1, sinceExtremePct: 7.5, path: [8, 7, 6, 7, 6, 7] }]);
    expect(p.countedZones).toEqual([8, 7, 6, 7, 6, 7]);
    expect(p.countedZones.length).toBe(6);
  });
});

describe('spec 0077: contornos do "Detalhe" no label', () => {
  it('o label calcula zoneHighlights da sequência e aplica o mesmo auxiliar do "Detalhe"', () => {
    const fn = renderer.slice(renderer.indexOf('function renderZoneDetail('), renderer.indexOf('function openZoneChart'));
    expect(fn).toContain('const highlights = zoneHighlights(p.countedZones);');
    expect(fn).toContain('applyZoneAura(badge, i, highlights);');
    const tip = renderer.slice(renderer.indexOf('zoneHighlights(row.path)'), renderer.indexOf('tooltip.replaceChildren(title, path)'));
    expect(tip).toContain('applyZoneAura(badge, i, highlights);');
  });

  it('o auxiliar aplica branco, azul na sobrecompra e laranja na sobrevenda', () => {
    const helper = renderer.slice(renderer.indexOf('function applyZoneAura('));
    expect(helper).toContain("badge.classList.add('zone-aura');");
    expect(helper).toContain("if (up && !down) badge.classList.add('zone-aura-up');");
    expect(helper).toContain("else if (down && !up) badge.classList.add('zone-aura-down');");
  });

  it('zoneHighlights marca sobrecompra, sobrevenda e lateralização na sequência completa', () => {
    expect(zoneHighlights([1, 2, 3, 4, 5, 6]).sequentialUp.length).toBeGreaterThan(0);
    expect(zoneHighlights([8, 7, 6, 5, 4, 3]).sequentialDown.length).toBeGreaterThan(0);
    expect(zoneHighlights([3, 4, 3, 4, 3, 4, 3, 4, 3, 4]).repeated.length).toBeGreaterThan(0);
  });

  it('CSS: mesmos contornos do "Detalhe" no label e espaço para o brilho', () => {
    const body = (sel: string) => {
      const at = css.indexOf(sel + ' {');
      expect(at).toBeGreaterThan(-1);
      return css.slice(at + sel.length + 2, css.indexOf('}', at)).replace(/\s+/g, ' ').trim();
    };
    for (const suffix of ['zone-aura', 'zone-aura.zone-aura-up', 'zone-aura.zone-aura-down']) {
      expect(body('.tt-path .zone-badge.' + suffix)).not.toBe('');
    }
    expect(css).toContain('.stack-chart-selection { min-height: 48px; padding: 10px 6px; }');
  });
});
