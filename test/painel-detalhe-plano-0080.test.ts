import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stackChartPoints } from '../app/shared/stack-chart';

// Spec 0080: painel de zonas semelhante ao "Detalhe" no plano cartesiano da Acumulação.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

describe('spec 0080: barra superior', () => {
  it('mantém a instrução e a tabela de grupos', () => {
    expect(html).toContain('Clique em um círculo para ver as zonas contabilizadas</div>');
    expect(html).toContain('id="stack-chart-groups"');
  });

  it('não monta mais o detalhamento de zonas na barra', () => {
    const fn = renderer.slice(renderer.indexOf('function renderStackSelection('), renderer.indexOf('function renderStackDetail('));
    expect(fn).toContain('box.textContent = STACK_SELECTION_HINT;');
    expect(fn).not.toContain('zoneBadge');
    expect(fn).not.toContain('stack-chart-selection-zones');
  });
});

describe('spec 0080: painel', () => {
  it('é criado dentro de .stack-chart com as classes do "Detalhe"', () => {
    expect(renderer).toContain("detail.id = 'stack-chart-detail';");
    expect(renderer).toContain("detail.className = 'tooltip stack-chart-detail';");
    expect(renderer).toContain('chart.append(detail);');
  });

  it('CSS: sobreposto na região superior central, acima dos círculos e recebendo cliques', () => {
    const at = css.indexOf('#stack-chart-detail.stack-chart-detail {');
    expect(at).toBeGreaterThan(-1);
    const rule = css.slice(at, css.indexOf('}', at));
    for (const d of ['position: absolute', 'left: 50%', 'top: 12px', 'translateX(-50%)', 'z-index: 20', 'pointer-events: auto']) {
      expect(rule).toContain(d);
    }
  });

  it('mostra par, tempo gráfico, extremo, candles e quadrados com os contornos do "Detalhe"', () => {
    const fn = renderer.slice(renderer.indexOf('function renderStackDetail('), renderer.indexOf('function openStackChart'));
    expect(fn).toContain("title.className = 'tt-title';");
    expect(fn).toContain("strong.textContent = p.symbol + ' · ' + timeframe;");
    expect(fn).toContain("' ▲ desde o topo'");
    expect(fn).toContain("' ▼ desde o fundo'");
    expect(fn).toContain("(p.candlesSinceExtreme ?? 0) + 1");
    expect(fn).toContain("path.className = 'tt-path';");
    expect(fn).toContain('const highlights = zoneHighlights(p.countedZones);');
    expect(fn).toContain('applyZoneAura(badge, i, highlights);');
  });

  it('os pontos guardam o último extremo e os candles desde ele', () => {
    const [p] = stackChartPoints([{ symbol: 'DOGEUSDT', status: 'ok', sinceExtremePct: 50, path: [3, 4], lastExtreme: 'top', candlesSinceExtreme: 9 }]);
    expect(p.lastExtreme).toBe('top');
    expect(p.candlesSinceExtreme).toBe(9);
  });
});

describe('spec 0080: abertura, troca e fechamento', () => {
  it('clique no círculo abre ou troca, e clicar de novo na mesma mantém aberto', () => {
    expect(renderer).toContain('stackSelectedSymbol = symbol;');
    expect(renderer).not.toContain('stackSelectedSymbol = stackSelectedSymbol === symbol ? undefined : symbol;');
  });

  it('clique dentro do painel não o fecha', () => {
    expect(renderer).toContain("detail.addEventListener('click', (ev) => ev.stopPropagation());");
  });

  it('clique fora do painel e fora dos círculos fecha o painel', () => {
    expect(renderer).toContain("$<HTMLDivElement>('#stack-chart-modal').addEventListener('click', (ev) => {");
    expect(renderer).toContain("if (target.closest('#stack-chart-detail') || target.closest('.stack-chart-circle')) return;");
  });

  it('com o painel aberto, Escape fecha só o painel', () => {
    expect(renderer).toContain("if (stackChartOpen && ev.key === 'Escape' && stackSelectedSymbol !== undefined) {");
  });

  it('abrir e fechar o modal deixam o painel fechado', () => {
    expect(renderer.match(/stackSelectedSymbol = undefined;/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('a cada redesenho, fecha o painel se a cripto saiu dos pontos desenhados', () => {
    expect(renderer).toContain('if (stackSelectedSymbol !== undefined && !seen.has(stackSelectedSymbol)) stackSelectedSymbol = undefined;');
    expect(renderer).toContain('renderStackSelection(points);');
  });
});
