import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  zonesTraveled,
  stackChartPoints,
  stackChartXScale,
  stackChartXRatio,
  stackChartYRatio,
  stackChartPointTooltip,
  stackChartEmptyMessage,
  STACK_CHART_Y_TICKS,
} from '../app/shared/stack-chart';
import { accumulationStackIcon } from '../app/shared/accumulation-stack-icon';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0073: botão da pilha e modal do plano cartesiano da Acumulação.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const row = (symbol: string, pct: number | undefined, p: number[] | undefined, st: RowStatus = 'ok'): MonitorRow => ({
  symbol,
  status: st,
  sinceExtremePct: pct,
  path: p,
});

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
    it(JSON.stringify(p) + ' = ' + n, () => expect(zonesTraveled(p)).toBe(n));
  }

  it('ausente = 0', () => {
    expect(zonesTraveled(undefined)).toBe(0);
    expect(zonesTraveled(null)).toBe(0);
  });

  it('ignora repetições seguidas e zonas inválidas', () => {
    expect(zonesTraveled([3, 3, 4, 4, 3, 4])).toBe(4);
    expect(zonesTraveled([1, -1, 2, 3])).toBe(3);
  });

  it('dupla de zonas não vizinhas não é lateralização', () => {
    expect(zonesTraveled([2, 4, 2, 4])).toBe(4);
  });

  it('lateralização longa continua contando 2', () => {
    expect(zonesTraveled([6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7])).toBe(12);
  });
});

describe('spec 0073: pontos elegíveis', () => {
  it('mantém linhas ok com porcentagem e sequência válidas, com nome sem USDT', () => {
    const pts = stackChartPoints([row('BTCUSDT', 12.5, [3, 4])]);
    expect(pts).toEqual([{ symbol: 'BTCUSDT', label: 'BTC', pct: 12.5, zones: 2, countedZones: [3, 4] }]);
  });

  it('descarta linhas não ok, sem porcentagem ou sem sequência válida', () => {
    const pts = stackChartPoints([
      row('AUSDT', 10, [1, 2], 'loading'),
      row('BUSDT', 10, [1, 2], 'error'),
      row('CUSDT', undefined, [1, 2]),
      row('DUSDT', Number.NaN, [1, 2]),
      row('EUSDT', 10, undefined),
      row('FUSDT', 10, []),
      row('GUSDT', 10, [1, 2]),
    ]);
    expect(pts.map((p) => p.symbol)).toEqual(['GUSDT']);
  });

  it('limita a porcentagem a 0..100', () => {
    expect(stackChartPoints([row('AUSDT', 120, [1])])[0].pct).toBe(100);
  });

  it('dica do círculo', () => {
    expect(stackChartPointTooltip({ symbol: 'BTCUSDT', label: 'BTC', pct: 12.5, zones: 4, countedZones: [1, 2, 3, 4] })).toBe(
      'BTCUSDT · Acumulação 12,5% · 4 zonas percorridas',
    );
    expect(stackChartPointTooltip({ symbol: 'BTCUSDT', label: 'BTC', pct: 1, zones: 1, countedZones: [1] })).toContain('1 zona percorrida');
  });
});

describe('spec 0073: escalas', () => {
  it('eixo Y de 0% a 100%, de 20 em 20, com 100% no topo', () => {
    expect(STACK_CHART_Y_TICKS).toEqual([0, 20, 40, 60, 80, 100]);
    expect(stackChartYRatio(100)).toBe(0);
    expect(stackChartYRatio(0)).toBe(1);
    expect(stackChartYRatio(25)).toBe(0.75);
  });

  it('eixo X proporcional com marcas limpas', () => {
    const s = stackChartXScale([3, 5, 12, 17]);
    expect(s.start).toBeLessThanOrEqual(3);
    expect(s.end).toBeGreaterThanOrEqual(17);
    expect(s.start).toBeGreaterThanOrEqual(0);
    expect(s.ticks[0]).toBe(s.start);
    expect(s.ticks[s.ticks.length - 1]).toBe(s.end);
    for (let i = 1; i < s.ticks.length; i++) expect(s.ticks[i] - s.ticks[i - 1]).toBe(s.step);
    expect(stackChartXRatio(s.start, s)).toBe(0);
    expect(stackChartXRatio(s.end, s)).toBe(1);
  });

  it('min === max: eixo de min − 1 a max + 1, com a cripto no centro', () => {
    const s = stackChartXScale([4, 4, 4]);
    expect(s).toEqual({ start: 3, end: 5, step: 1, ticks: [3, 4, 5] });
    expect(stackChartXRatio(4, s)).toBe(0.5);
    expect(stackChartXScale([0]).start).toBe(0);
  });

  it('lista vazia: eixo de 0 a 1', () => {
    expect(stackChartXScale([])).toEqual({ start: 0, end: 1, step: 1, ticks: [0, 1] });
  });

  it('mensagens de vazio', () => {
    expect(stackChartEmptyMessage(true)).toBe('Carregando…');
    expect(stackChartEmptyMessage(false)).toBe('Nenhuma cripto disponível');
  });
});

describe('spec 0073: botão e modal', () => {
  it('botão da pilha entre Zona de Acumulação e Previsão do tempo, sem percentual', () => {
    expect(status).toContain(
      '<button type="button" id="market-stack" class="signal-share stack-toggle" title="Volatilidade por Acumulação · clique para abrir" aria-label="Volatilidade por Acumulação · clique para abrir" aria-haspopup="dialog" aria-controls="stack-chart-modal"><span id="market-stack-icon" class="signal-share-icon"></span></button>',
    );
    const ids = [...status.matchAll(/id="(market-[a-z]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold',
      'market-overbought', 'market-accumulation', 'market-stack', 'market-layers', 'market-expectation', 'market-weather',
    ]);
    expect(renderer).toContain('stackIcon.innerHTML = accumulationStackIcon(5);');
    expect(accumulationStackIcon(5)).not.toContain('data-level="5" fill="#374151"');
  });

  it('CSS do botão: cursor pointer, hover e foco', () => {
    expect(css).toMatch(/\.stack-toggle \{[^}]*cursor: pointer/);
    expect(css).toContain('.stack-toggle:hover');
    expect(css).toContain('.stack-toggle:focus-visible');
  });

  it('modal com título, metadados, botão fechar e diálogo acessível', () => {
    expect(html).toContain('<div id="stack-chart-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('<div id="stack-chart-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="stack-chart-title">');
    expect(html).toContain('<h2 id="stack-chart-title">Volatilidade por Acumulação · Top 20 por Marketcap</h2>');
    expect(html).toContain('id="stack-chart-close"');
    expect(html).toContain('id="stack-chart-body"');
  });

  it('abre pelo botão e fecha pelo ×, backdrop ou Escape', () => {
    expect(renderer).toContain("stackBtn.addEventListener('click', () => openStackChart());");
    expect(renderer).toContain("stackCloseBtn.addEventListener('click', () => closeStackChart());");
    expect(renderer).toContain('if (ev.target === stackBackdrop) closeStackChart();');
    expect(renderer).toContain("if (stackChartOpen && ev.key === 'Escape')");
  });

  it('desenha eixos, círculos com dica e hover para frente', () => {
    // Spec 0074: apenas as top 30 paridades por marketcap.
    expect(renderer).toContain('const points = snapshot ? stackChartPoints(stackChartGroupRows(snapshot.rows, marketCaps, stackChartGroup)) : [];');
    expect(renderer).toContain('stackChartXScale(points.map((p) => p.zones))');
    expect(renderer).toContain("'Zonas percorridas desde o último extremo'");
    expect(renderer).toContain("'Acumulação (%)'");
    expect(renderer).toContain('stackChartPointTooltip(p, movement, nearSignal)');
    expect(css).toMatch(/\.stack-chart-circle:hover \{[^}]*z-index: 10/);
  });

  it('atualiza a cada snapshot e ao redimensionar enquanto aberto', () => {
    expect(renderer.match(/if \(stackChartOpen\) renderStackChart\(\);/g)!.length).toBeGreaterThanOrEqual(3);
    expect(renderer).toContain("window.addEventListener('resize', () => {\n  if (stackChartOpen) renderStackChart();");
  });
});
