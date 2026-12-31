import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LAYERS_ICON } from '../app/shared/layers-icon';
import { ZONE_CHART_ZONES, zoneChartPoints, zoneChartPointTooltip, zoneChartXRatio } from '../app/shared/zone-chart';
import { stackChartGroupRows, stackChartGroupKey, stackChartYRatio, stackChartEmptyMessage } from '../app/shared/stack-chart';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0082: botão de camadas e modal "Plano cartesiano de Zonas e Acumulação".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const status = (() => {
  const start = html.indexOf('id="status-levels"');
  return html.slice(start, html.indexOf('</div>', start));
})();

const row = (r: Partial<MonitorRow> & { symbol: string }): MonitorRow => ({ status: 'ok', ...r }) as MonitorRow;

const rule = (selector: string): string => {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('spec 0082: botão de camadas', () => {
  it('fica entre o botão Zona de Acumulação e o botão Zona de Acumulação dos 2 Níveis Mais Ativos, sem percentual', () => {
    expect(html).toContain('<button type="button" id="market-layers" class="signal-share layers-toggle" title="Plano cartesiano de zonas e acumulação · clique para abrir" aria-label="Plano cartesiano de zonas e acumulação · clique para abrir" aria-haspopup="dialog" aria-controls="zone-chart-modal"><span id="market-layers-icon" class="signal-share-icon"></span></button>');
    const ids = [...status.matchAll(/id="(market-[a-z]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold',
      'market-overbought', 'market-accumulation', 'market-layers', 'market-expectation', 'market-weather',
    ]);
    expect(ids).toHaveLength(10);
    const btn = html.slice(html.indexOf('id="market-layers"'), html.indexOf('</button>', html.indexOf('id="market-layers"')));
    expect(btn).not.toContain('-pct');
  });

  it('usa o SVG da Opção 3: três losangos preenchidos vermelho, âmbar e verde', () => {
    expect(LAYERS_ICON).toMatch(/^<svg /);
    expect(LAYERS_ICON).toContain('width="24" height="24"');
    expect(LAYERS_ICON).toContain('viewBox="0 0 24 24"');
    expect(LAYERS_ICON).toContain('aria-hidden="true"');
    const polys = [...LAYERS_ICON.matchAll(/<polygon [^>]*fill="(#[0-9a-f]{6})"/g)].map((m) => m[1]);
    expect(polys).toEqual(['#26a69a', '#f59e0b', '#ef5350']);
    expect(LAYERS_ICON).not.toContain('stroke=');
    expect(renderer).toContain('layersIcon.innerHTML = LAYERS_ICON;');
  });

  it('CSS do botão igual ao da pilha: cursor pointer, hover e foco visível', () => {
    expect(rule('.layers-toggle')).toContain('cursor: pointer');
    expect(css).toContain('.layers-toggle:hover');
    expect(css).toContain('.layers-toggle:focus-visible');
  });

  it('clique no botão abre o modal', () => {
    expect(renderer).toContain("layersBtn.addEventListener('click', () => openZoneChart());");
  });
});

describe('spec 0082: modal', () => {
  it('estrutura no padrão do modal do plano cartesiano da Acumulação', () => {
    expect(html).toContain('<div id="zone-chart-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('<div id="zone-chart-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="zone-chart-title">');
    expect(html).toContain('<h2 id="zone-chart-title">Plano cartesiano de Zonas e Acumulação · Top 20 por Marketcap</h2>');
    expect(html).toContain('id="zone-chart-meta"');
    expect(html).toContain('id="zone-chart-close"');
    const body = html.slice(html.indexOf('id="zone-chart-body"'), html.indexOf('id="tooltip"'));
    expect(body).toContain('id="zone-chart-selection"');
    expect(body).toContain('Clique em um círculo para ver as zonas contabilizadas');
    expect(body.indexOf('id="zone-chart-selection"')).toBeLessThan(body.indexOf('id="zone-chart-groups"'));
    const table = body.slice(body.indexOf('id="zone-chart-groups"'));
    expect(table).toContain('class="stack-chart-groups"');
    expect(table.match(/<tr>/g)).toHaveLength(1);
    expect(table.match(/<td>/g)).toHaveLength(5);
    for (const g of ['20', '40', '60', '80', '100+']) expect(table).toContain('data-group="' + g + '"');
    expect(table).toContain('<button type="button" data-group="20" aria-pressed="true">20</button>');
  });

  it('ocupa toda a altura útil do modal', () => {
    const body = rule('#zone-chart-body');
    for (const d of ['flex: 1', 'min-height: 0', 'display: flex', 'flex-direction: column']) expect(body).toContain(d);
    expect(renderer).toContain("chart.className = 'stack-chart zone-chart';");
    const chart = rule('\n.stack-chart');
    expect(chart).toContain('flex: 1');
    expect(chart).toContain('min-height: 0');
  });

  it('fecha pelo ×, clique no fundo ou Escape', () => {
    expect(renderer).toContain("zoneCloseBtn.addEventListener('click', () => closeZoneChart());");
    expect(renderer).toContain('if (ev.target === zoneBackdrop) closeZoneChart();');
    expect(renderer).toContain("if (zoneChartOpen && ev.key === 'Escape') {");
  });
});

describe('spec 0082: eixos', () => {
  it('eixo X com Z1 a Z8, cada zona no centro de uma das 8 faixas iguais', () => {
    expect([...ZONE_CHART_ZONES]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    ZONE_CHART_ZONES.forEach((z, i) => expect(zoneChartXRatio(z)).toBeCloseTo((i + 0.5) / 8, 10));
    expect(zoneChartXRatio(1)).toBeCloseTo(0.0625, 10);
    expect(zoneChartXRatio(8)).toBeCloseTo(0.9375, 10);
  });

  it('desenha marcas Z1..Z8, separadores verticais e faixas sutis com a cor da zona', () => {
    const fn = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));
    expect(fn).toContain("stackEl('stack-chart-tick x', 'Z' + z)");
    expect(fn).toContain('tick.style.left = zoneChartXRatio(z) * 100');
    expect(fn).toContain("stackEl('stack-chart-grid v')");
    expect(fn).toContain('band.style.backgroundColor = zoneColor(z);');
    expect(rule('.zone-chart-band')).toContain('opacity: 0.08');
    expect(fn).toContain("'Zona atual'");
  });

  it('eixo Y com a Acumulação de 0% a 100%, marcas a cada 20%', () => {
    expect(stackChartYRatio(0)).toBeCloseTo(1, 10);
    expect(stackChartYRatio(100)).toBeCloseTo(0, 10);
    expect(stackChartYRatio(40)).toBeCloseTo(0.6, 10);
    const fn = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));
    expect(fn).toContain('for (const t of STACK_CHART_Y_TICKS)');
    expect(fn).toContain("stackEl('stack-chart-tick y', t + '%')");
    expect(fn).toContain("'Acumulação (%)'");
  });
});

describe('spec 0082: pontos', () => {
  it('inclui só linhas ok com Acumulação finita e zona inteira de 1 a 8', () => {
    const pts = zoneChartPoints([
      row({ symbol: 'BTCUSDT', zone: 5, sinceExtremePct: 12.5, lastExtreme: 'top', candlesSinceExtreme: 3, path: [6, 5] }),
      row({ symbol: 'ETHUSDT', zone: 1, sinceExtremePct: 0, lastExtreme: 'bottom' }),
      row({ symbol: 'XRPUSDT', zone: 8, sinceExtremePct: 100 }),
      row({ symbol: 'ADAUSDT', status: 'error', zone: 3, sinceExtremePct: 10 }),
      row({ symbol: 'SOLUSDT', zone: 3 }),
      row({ symbol: 'DOTUSDT', zone: 3, sinceExtremePct: Number.NaN }),
      row({ symbol: 'LTCUSDT', sinceExtremePct: 10 }),
      row({ symbol: 'BNBUSDT', zone: 0, sinceExtremePct: 10 }),
      row({ symbol: 'TRXUSDT', zone: 9, sinceExtremePct: 10 }),
      row({ symbol: 'LINKUSDT', zone: 2.5, sinceExtremePct: 10 }),
    ]);
    expect(pts.map((p) => p.symbol)).toEqual(['BTCUSDT', 'ETHUSDT', 'XRPUSDT']);
    expect(pts[0]).toMatchObject({ label: 'BTC', pct: 12.5, zone: 5, lastExtreme: 'top', candlesSinceExtreme: 3, countedZones: [6, 5] });
    expect(pts[1].label).toBe('ETH');
  });

  it('limita a Acumulação ao intervalo 0..100 e não exige path para posicionar', () => {
    const [a, b] = zoneChartPoints([
      row({ symbol: 'AUSDT', zone: 2, sinceExtremePct: 140 }),
      row({ symbol: 'BUSDT', zone: 2, sinceExtremePct: -5 }),
    ]);
    expect(a.pct).toBe(100);
    expect(b.pct).toBe(0);
    expect(a.countedZones).toEqual([]);
  });

  it('posiciona cada círculo em (zona atual, Acumulação) com o nome sem USDT', () => {
    const fn = renderer.slice(renderer.indexOf('function renderZoneChart('), renderer.indexOf('function renderZoneDetail('));
    expect(fn).toContain('const left = (zoneChartXRatio(p.zone) * 100).toFixed(2)');
    expect(fn).toContain('const top = (stackChartYRatio(p.pct) * 100).toFixed(2)');
    expect(fn).toContain('if (el.textContent !== p.label) el.textContent = p.label;');
  });

  it('hover traz o círculo para frente e a dica mostra par, zona, Acumulação e último extremo', () => {
    expect(rule('.zone-chart-circle:hover')).toContain('z-index: 10');
    const [top, bottom, none] = zoneChartPoints([
      row({ symbol: 'BTCUSDT', zone: 5, sinceExtremePct: 12.5, lastExtreme: 'top' }),
      row({ symbol: 'ETHUSDT', zone: 2, sinceExtremePct: 80, lastExtreme: 'bottom' }),
      row({ symbol: 'XRPUSDT', zone: 3, sinceExtremePct: 50 }),
    ]);
    expect(zoneChartPointTooltip(top)).toBe('BTCUSDT · Z5 · Acumulação 12,5% · último extremo: topo');
    expect(zoneChartPointTooltip(bottom)).toBe('ETHUSDT · Z2 · Acumulação 80,0% · último extremo: fundo');
    expect(zoneChartPointTooltip(none)).toBe('XRPUSDT · Z3 · Acumulação 50,0%');
  });

  it('sem pontos mostra "Carregando…" durante a carga, senão "Nenhuma cripto disponível"', () => {
    expect(stackChartEmptyMessage(true)).toBe('Carregando…');
    expect(stackChartEmptyMessage(false)).toBe('Nenhuma cripto disponível');
    expect(renderer).toContain("stackChartEmptyMessage(!snapshot || snapshot.loading)");
  });
});

describe('spec 0082: grupos e tamanho dos círculos', () => {
  it('usa o ranking global por marketcap do plano existente', () => {
    const rows = ['A', 'B', 'C'].map((s) => row({ symbol: s + 'USDT', zone: 1, sinceExtremePct: 1 }));
    const caps = { AUSDT: 1, BUSDT: 3, CUSDT: 2 };
    expect(stackChartGroupRows(rows, caps, 20).map((r) => r.symbol)).toEqual(['BUSDT', 'CUSDT', 'AUSDT']);
    expect(renderer).toContain('zoneChartPoints(stackChartGroupRows(snapshot.rows, marketCaps, zoneChartGroup))');
  });

  it('começa em 20 ao abrir e é independente do grupo do outro modal', () => {
    const open = renderer.slice(renderer.indexOf('function openZoneChart('), renderer.indexOf('function closeZoneChart('));
    expect(open).toContain('zoneChartGroup = STACK_CHART_DEFAULT_GROUP;');
    expect(renderer).toContain('let zoneChartGroup: StackChartGroup = STACK_CHART_DEFAULT_GROUP;');
    expect(renderer).not.toContain('zoneChartGroup = stackChartGroup');
    expect(renderer).not.toContain('stackChartGroup = zoneChartGroup');
    expect(renderer).toContain("const zoneGroupButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#zone-chart-groups button'));");
  });

  it('título mostra o grupo ativo e o contador mostra as paridades desenhadas', () => {
    expect(renderer).toContain("'Plano cartesiano de Zonas e Acumulação · ' + stackChartGroupTitle(zoneChartGroup)");
    expect(renderer).toContain('reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt)');
  });

  it('círculos diminuem progressivamente: 44, 38, 32, 28 e 24 px', () => {
    const sizes: Record<string, number> = { '20': 44, '40': 38, '60': 32, '80': 28, '100+': 24 };
    for (const [g, px] of Object.entries(sizes)) {
      expect(rule('.zone-chart[data-group="' + g + '"] .zone-chart-circle')).toContain('width: ' + px + 'px');
    }
    expect([20, 40, 60, 80].map((g) => stackChartGroupKey(g as 20))).toEqual(['20', '40', '60', '80']);
    expect(stackChartGroupKey('all')).toBe('100+');
  });

  it('a tabela de grupos não herda o width 100% nem o hover da tabela principal', () => {
    expect(rule('#zone-chart-groups')).toContain('width: auto');
    expect(css).toContain('#zone-chart-groups tr:hover, #zone-chart-groups tbody tr:hover { background: none; }');
    expect(rule('.stack-chart-toolbar #zone-chart-selection')).toContain('flex: 1');
  });
});

describe('spec 0082: contorno pelo último extremo', () => {
  it('azul para topo, laranja para fundo e cinza sem extremo', () => {
    expect(rule('.zone-chart-circle--top')).toContain('border-color: #4dabff');
    expect(rule('.zone-chart-circle--bottom')).toContain('border-color: #ff9f1c');
    expect(rule('.zone-chart-circle')).toContain('border: 2px solid #9ca3af');
    expect(renderer).toContain("el.classList.toggle('zone-chart-circle--top', p.lastExtreme === 'top');");
    expect(renderer).toContain("el.classList.toggle('zone-chart-circle--bottom', p.lastExtreme === 'bottom');");
  });

  it('o hover não troca a cor do contorno do extremo', () => {
    expect(rule('.zone-chart-circle:hover')).not.toContain('border-color');
  });

  it('o círculo selecionado recebe um anel externo sem trocar a cor do extremo', () => {
    const sel = rule('.zone-chart-circle--selected');
    expect(sel).toContain('#38bdf8');
    expect(sel).toContain('box-shadow');
    expect(sel).not.toContain('border');
    expect(renderer).toContain("el.classList.toggle('zone-chart-circle--selected', symbol === zoneSelectedSymbol);");
  });
});

describe('spec 0082: painel de percurso de zonas', () => {
  it('é criado dentro do gráfico, no padrão do painel da spec 0080', () => {
    expect(renderer).toContain("detail.id = 'zone-chart-detail';");
    expect(renderer).toContain("detail.className = 'tooltip stack-chart-detail';");
    const r = rule('#zone-chart-detail.stack-chart-detail');
    for (const d of ['position: absolute', 'left: 50%', 'top: 12px', 'translateX(-50%)', 'z-index: 20', 'pointer-events: auto']) expect(r).toContain(d);
  });

  it('mostra par, tempo gráfico, extremo, candles e quadrados com os contornos do "Detalhe"', () => {
    const fn = renderer.slice(renderer.indexOf('function renderZoneDetail('), renderer.indexOf('function openZoneChart('));
    expect(fn).toContain("title.className = 'tt-title';");
    expect(fn).toContain("strong.textContent = p.symbol + ' · ' + timeframe;");
    expect(fn).toContain("' ▲ desde o topo'");
    expect(fn).toContain("' ▼ desde o fundo'");
    expect(fn).toContain('(p.candlesSinceExtreme ?? 0) + 1');
    expect(fn).toContain("path.className = 'tt-path';");
    expect(fn).toContain('const highlights = zoneHighlights(p.countedZones);');
    expect(fn).toContain('applyZoneAura(badge, i, highlights);');
  });

  it('clique no círculo abre ou troca, e clicar de novo na mesma mantém aberto', () => {
    expect(renderer).toContain('zoneSelectedSymbol = el!.dataset.symbol;');
    expect(renderer).not.toContain('zoneSelectedSymbol = zoneSelectedSymbol === ');
  });

  it('clique dentro do painel não o fecha', () => {
    const build = renderer.slice(renderer.indexOf('function buildZoneChart('), renderer.indexOf('function renderZoneChart('));
    expect(build).toContain("detail.addEventListener('click', (ev) => ev.stopPropagation());");
  });

  it('clique fora do painel e fora dos círculos fecha o painel', () => {
    expect(renderer).toContain("$<HTMLDivElement>('#zone-chart-modal').addEventListener('click', (ev) => {");
    expect(renderer).toContain("if (target.closest('#zone-chart-detail') || target.closest('.zone-chart-circle')) return;");
  });

  it('com o painel aberto, o primeiro Escape fecha só o painel', () => {
    const panel = renderer.indexOf("if (zoneChartOpen && ev.key === 'Escape' && zoneSelectedSymbol !== undefined) {");
    const modal = renderer.indexOf("if (zoneChartOpen && ev.key === 'Escape') {");
    expect(panel).toBeGreaterThan(-1);
    expect(modal).toBeGreaterThan(panel);
  });

  it('abrir e fechar o modal deixam o painel fechado', () => {
    const open = renderer.slice(renderer.indexOf('function openZoneChart('), renderer.indexOf('function closeZoneChart('));
    const close = renderer.slice(renderer.indexOf('function closeZoneChart('), renderer.indexOf('function syncZoneGroupButtons('));
    expect(open).toContain('zoneSelectedSymbol = undefined;');
    expect(close).toContain('zoneSelectedSymbol = undefined;');
  });
});

describe('spec 0082: atualização dinâmica', () => {
  it('redesenha o modal aberto a cada snapshot, chegada do marketcap e redimensionamento', () => {
    expect(renderer.match(/if \(zoneChartOpen\) renderZoneChart\(\);/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('fecha o painel se a cripto saiu dos pontos desenhados', () => {
    expect(renderer).toContain('if (zoneSelectedSymbol !== undefined && !seen.has(zoneSelectedSymbol)) zoneSelectedSymbol = undefined;');
    expect(renderer).toContain('renderZoneDetail(points);');
  });
});
