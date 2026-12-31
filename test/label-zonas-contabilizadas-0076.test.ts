import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countedZones } from '../app/shared/stack-chart';
import { zoneChartPoints } from '../app/shared/zone-chart';

// Spec 0076: label das zonas contabilizadas no plano cartesiano. Spec 0118: a tela "Volatilidade por Acumulação" foi removida; os testes usam a tela "Criptos em Sobrecompra ou Sobrevenda".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

describe('spec 0076: countedZones', () => {
  const cases: Array<[number[], number[]]> = [
    [[8, 7, 6, 7, 6, 7], [8, 7, 6, 7, 6, 7]], // Spec 0077
    [[8, 7, 6, 7, 6, 7, 6], [8, 7, 6, 7, 6, 7, 6]],
    [[8, 7, 6, 7, 6, 7, 8], [8, 7, 6, 7, 6, 7, 8]],
    [[3, 4, 3, 4, 3], [3, 4, 3, 4, 3]],
    [[3, 4, 3, 4, 3, 4], [3, 4, 3, 4, 3, 4]],
    [[3, 4, 3, 4, 5], [3, 4, 3, 4, 5]],
    [[1, 2, 3, 4], [1, 2, 3, 4]],
    [[5], [5]],
    [[], []],
  ];
  for (const [p, z] of cases) {
    it(JSON.stringify(p) + ' = ' + JSON.stringify(z), () => {
      expect(countedZones(p)).toEqual(z);
    });
  }

  it('ausente = []', () => {
    expect(countedZones(undefined)).toEqual([]);
    expect(countedZones(null)).toEqual([]);
  });

  it('zoneChartPoints traz countedZones', () => {
    const [p] = zoneChartPoints([{ symbol: 'HYPEUSDT', status: 'ok', zone: 1, sinceExtremePct: 7.5, path: [8, 7, 6, 7, 6, 7] }]);
    expect(p.countedZones).toEqual([8, 7, 6, 7, 6, 7]);
    expect(p.countedZones.length).toBe(6);
  });
});

describe('spec 0076: faixa do label', () => {
  it('fica dentro do corpo do modal, antes do gráfico', () => {
    const body = html.slice(html.indexOf('id="zone-chart-body"'), html.indexOf('id="tooltip"'));
    expect(body).toContain('<div id="zone-chart-selection" class="stack-chart-selection" aria-live="polite">Clique em um círculo para ver as zonas contabilizadas</div>');
    expect(renderer).toContain('zoneBody.append(chart);');
  });

  it('CSS: faixa fixa de altura pequena; o gráfico continua flexível', () => {
    expect(css).toMatch(/\.stack-chart-selection \{[^}]*flex: none;[^}]*min-height: 36px/);
    expect(css).toMatch(/\n\.stack-chart \{[^}]*flex: 1;[^}]*min-height: 0/);
  });
});
