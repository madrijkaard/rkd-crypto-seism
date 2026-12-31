import { describe, it, expect } from 'vitest';
import { countedZones, stackChartYRatio, stackChartEmptyMessage, STACK_CHART_Y_TICKS } from '../app/shared/stack-chart';

// Spec 0073: plano cartesiano da Acumulação. Spec 0118: a tela foi removida; ficam os utilitários compartilhados com a tela "Criptos em Sobrecompra ou Sobrevenda".

describe('spec 0073: contagem de zonas percorridas', () => {
  const cases: Array<[number[], number]> = [
    [[3, 4, 3, 4, 3, 4], 6], // Spec 0077: todas as zonas
    [[3, 4, 3, 4, 5], 5],
    [[3, 4, 3], 3],
    [[3, 4, 3, 4, 3], 5],
    [[3, 4, 3, 4, 3, 5], 6],
    [[1, 2, 3, 4], 4],
    [[1, 2, 3, 4, 3, 4, 5], 7],
    [[3, 4, 3, 4, 5, 6, 5, 6], 8],
    [[5], 1],
    [[], 0],
  ];
  for (const [p, n] of cases) {
    it(JSON.stringify(p) + ' = ' + n, () => expect(countedZones(p).length).toBe(n));
  }

  it('ausente = 0', () => {
    expect(countedZones(undefined).length).toBe(0);
    expect(countedZones(null).length).toBe(0);
  });

  it('ignora repetições seguidas e zonas inválidas', () => {
    expect(countedZones([3, 3, 4, 4, 3, 4]).length).toBe(4);
    expect(countedZones([1, -1, 2, 3]).length).toBe(3);
  });

  it('dupla de zonas não vizinhas não é lateralização', () => {
    expect(countedZones([2, 4, 2, 4]).length).toBe(4);
  });

  it('lateralização longa continua contando 2', () => {
    expect(countedZones([6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7]).length).toBe(12);
  });
});


describe('spec 0073: escalas', () => {
  it('eixo Y de 0% a 100%, de 20 em 20, com 100% no topo', () => {
    expect(STACK_CHART_Y_TICKS).toEqual([0, 20, 40, 60, 80, 100]);
    expect(stackChartYRatio(100)).toBe(0);
    expect(stackChartYRatio(0)).toBe(1);
    expect(stackChartYRatio(25)).toBe(0.75);
  });


  it('mensagens de vazio', () => {
    expect(stackChartEmptyMessage(true)).toBe('Carregando…');
    expect(stackChartEmptyMessage(false)).toBe('Nenhuma cripto disponível');
  });
});
