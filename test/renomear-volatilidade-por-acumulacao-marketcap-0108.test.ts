import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartGroupTitle } from '../app/shared/stack-chart';

// Spec 0108: a tela "Plano cartesiano da Acumulação" passa a se chamar "Volatilidade por Acumulação"
// e o sufixo dinâmico do título usa "Marketcap" com "M" maiúsculo.
// Spec 0118: a tela "Volatilidade por Acumulação" foi removida; ficam os testes do sufixo e do plano de zonas.

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

describe('spec 0108: sufixo "Top N por Marketcap"', () => {
  it('stackChartGroupTitle devolve "Top N por Marketcap" para 20, 40, 60 e 80', () => {
    expect(stackChartGroupTitle(20)).toBe('Top 20 por Marketcap');
    expect(stackChartGroupTitle(40)).toBe('Top 40 por Marketcap');
    expect(stackChartGroupTitle(60)).toBe('Top 60 por Marketcap');
    expect(stackChartGroupTitle(80)).toBe('Top 80 por Marketcap');
  });

  it('stackChartGroupTitle(\'all\') devolve "Todas por Marketcap"', () => {
    expect(stackChartGroupTitle('all')).toBe('Todas por Marketcap');
  });

  it('não usa mais "marketcap" com "m" minúsculo no sufixo', () => {
    for (const g of [20, 40, 60, 80, 'all'] as const) {
      expect(stackChartGroupTitle(g)).not.toContain('por marketcap');
      expect(stackChartGroupTitle(g)).toContain('por Marketcap');
    }
  });
});

describe('spec 0108: título do Plano cartesiano de Zonas e Acumulação', () => {
  it('#zone-chart-title mantém o nome da tela e usa "Top 20 por Marketcap"', () => {
    expect(html).toContain('<h2 id="zone-chart-title">Plano cartesiano de Zonas e Acumulação · Top 20 por Marketcap</h2>');
    expect(html).not.toContain('Zonas e Acumulação · Top 20 por marketcap');
  });

  it("o renderer monta o título do plano de zonas com stackChartGroupTitle(zoneChartGroup)", () => {
    expect(renderer).toContain("'Plano cartesiano de Zonas e Acumulação · ' + stackChartGroupTitle(zoneChartGroup)");
    expect(renderer).not.toContain("'Plano cartesiano da Acumulação · '");
  });
});
