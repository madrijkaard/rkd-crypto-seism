import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { countedZones, zonesTraveled, stackChartPoints } from '../app/shared/stack-chart';

// Spec 0076: label das zonas contabilizadas no plano cartesiano da Acumulação.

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
      expect(zonesTraveled(p)).toBe(countedZones(p).length);
    });
  }

  it('ausente = []', () => {
    expect(countedZones(undefined)).toEqual([]);
    expect(countedZones(null)).toEqual([]);
  });

  it('stackChartPoints traz countedZones coerente com zones', () => {
    const [p] = stackChartPoints([{ symbol: 'HYPEUSDT', status: 'ok', sinceExtremePct: 7.5, path: [8, 7, 6, 7, 6, 7] }]);
    expect(p.countedZones).toEqual([8, 7, 6, 7, 6, 7]);
    expect(p.zones).toBe(6);
  });
});

describe('spec 0076: faixa do label', () => {
  it('fica dentro do corpo do modal, antes do gráfico', () => {
    const body = html.slice(html.indexOf('id="stack-chart-body"'), html.indexOf('id="tooltip"'));
    expect(body).toContain('<div id="stack-chart-selection" class="stack-chart-selection" aria-live="polite">Clique em um círculo para ver as zonas contabilizadas</div>');
    expect(renderer).toContain("stackBody.append(chart);");
  });

  it('CSS: faixa fixa de altura pequena; o gráfico continua flexível', () => {
    expect(css).toMatch(/\.stack-chart-selection \{[^}]*flex: none;[^}]*min-height: 36px/);
    expect(css).toMatch(/\n\.stack-chart \{[^}]*flex: 1;[^}]*min-height: 0/);
  });

  it('sem seleção mostra a dica; com seleção mostra paridade, contagem e quadrados de zoneBadge', () => {
    expect(renderer).toContain("const STACK_SELECTION_HINT = 'Clique em um círculo para ver as zonas contabilizadas';");
    const fn = renderer.slice(renderer.indexOf('function renderStackSelection('), renderer.indexOf('function openStackChart'));
    // Spec 0080: a barra mostra só a instrução; o detalhamento vai para o painel #stack-chart-detail.
    const detail = renderer.slice(renderer.indexOf('function renderStackDetail('), renderer.indexOf('function openStackChart'));
    expect(detail).toContain('strong.textContent = p.symbol + \' · \' + timeframe;');
    // Spec 0077: todos os quadrados, com os contornos do "Detalhe".
    expect(fn).toContain('p.countedZones.forEach((z, i) => {');
    expect(fn).toContain('applyZoneAura(badge, i, highlights);');
  });
});

describe('spec 0076: clique e seleção', () => {
  it('círculos clicáveis com cursor pointer e destaque do selecionado', () => {
    expect(css).toMatch(/\.stack-chart-circle \{ cursor: pointer; \}/);
    expect(css).toMatch(/\.stack-chart-circle--selected \{[^}]*#38bdf8/);
    expect(renderer).toContain("el.classList.toggle('stack-chart-circle--selected', symbol === stackSelectedSymbol);");
  });

  it('clique no círculo abre ou troca o painel; não chega ao clique fora', () => {
    // Spec 0080: clicar de novo na mesma cripto mantém o painel aberto.
    expect(renderer).toContain('stackSelectedSymbol = symbol;');
    expect(renderer).toContain('ev.stopPropagation();');
  });

  it('clique fora do painel limpa a seleção', () => {
    // Spec 0080: o clique fora é tratado no modal.
    expect(renderer).toContain("if (target.closest('#stack-chart-detail') || target.closest('.stack-chart-circle')) return;");
  });

  it('abrir e fechar o modal limpam a seleção', () => {
    expect(renderer.match(/stackSelectedSymbol = undefined;/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('a cada redesenho, limpa a seleção se a cripto saiu dos pontos desenhados e atualiza o label', () => {
    expect(renderer).toContain('if (stackSelectedSymbol !== undefined && !seen.has(stackSelectedSymbol)) stackSelectedSymbol = undefined;');
    expect(renderer).toContain('renderStackSelection(points);');
    expect(renderer).toContain('if (stackChartOpen) renderStackChart();');
  });

  it('mantém a dica de hover', () => {
    expect(renderer).toContain('const tip = stackChartPointTooltip(p, movement, nearSignal);');
  });
});
