import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { expectationReservoirShare, expectationReservoirShareTooltip } from '../app/shared/expectation-reservoir-share';
import { expectationLevel, expectationReservoirEntries } from '../app/shared/expectation-reservoir';
import { zoneChartPoints } from '../app/shared/zone-chart';
import { formatSignalSharePct } from '../app/shared/market-signal-share';
import { accumulationShareTooltip } from '../app/shared/accumulation-share';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0125: novos nomes, nova posição e percentual do botão da tela "Acumulação em 2 Zonas mais Ativas".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

const THREE = 'Acumulação em 3 Zonas mais Ativas';
const TWO = 'Acumulação em 2 Zonas mais Ativas';

let seq = 0;
const row = (r: Partial<MonitorRow> = {}): MonitorRow => ({
  symbol: 'C' + String(++seq) + 'USDT',
  status: 'ok',
  zone: 3,
  sinceExtremePct: 20,
  mostActiveZones: [5, 2, 3],
  ...r,
}) as MonitorRow;
const many = (n: number, r: Partial<MonitorRow> = {}): MonitorRow[] => Array.from({ length: n }, () => row(r));

const example = (): MonitorRow[] => [
  ...many(10, { zone: 7, mostActiveZones: [5, 2, 3], leastActiveZones: [1, 8] }),
  ...many(10, { zone: 8, mostActiveZones: [5, 2, 3], leastActiveZones: [6, 7] }),
  ...many(12, { zone: 2, mostActiveZones: [5, 2, 3] }),
  ...many(8, { zone: 1, mostActiveZones: [7, 6, 4] }),
  ...many(48, { zone: 4, mostActiveZones: [3, 4, 5] }),
  ...many(48, { zone: 4, mostActiveZones: [1, 4, 7] }),
];

const shown = (rows: MonitorRow[]) => formatSignalSharePct(expectationReservoirShare(rows).pct);

const fn = (name: string): string => {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  return renderer.slice(start, renderer.indexOf('\n}\n', start));
};

const button = (id: string): string => {
  const at = html.indexOf('id="' + id + '"');
  expect(at, id).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<button', at), html.indexOf('</button>', at) + '</button>'.length);
};

function walk(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.(ts|js|html|css|json|md)$/.test(e.name) ? [p] : [];
  });
}

describe('spec 0125: novos nomes', () => {
  it('usa os novos nomes, com a capitalização exata, nos títulos e nos botões', () => {
    expect(html).toContain('<h2 id="accumulation-reservoir-title">' + THREE + '</h2>');
    expect(html).toContain('<h2 id="expectation-reservoir-title">' + TWO + '</h2>');

    const tip = accumulationShareTooltip({ accumulationCount: 16, total: 136, accumulationPct: (16 / 136) * 100 });
    expect(tip).toBe(
      'Zona de Acumulação: 3 zonas mais ativas vizinhas imediatas, em qualquer ordem, ainda sem sinal: 16/136 (12%) · clique para abrir a ' + THREE,
    );

    const initial = TWO + ' · Calculando… · clique para abrir a ' + TWO;
    const b = button('market-expectation');
    expect(b).toContain('title="' + initial + '"');
    expect(b).toContain('aria-label="' + initial + '"');
    expect(button('market-accumulation')).toContain('aria-controls="accumulation-reservoir-modal"');
    expect(b).toContain('aria-controls="expectation-reservoir-modal"');
  });

  it('não deixa os nomes antigos no código, na interface, no README nem nos comentários', () => {
    for (const f of [...walk('app'), 'static/index.html', 'static/styles.css', 'README.md']) {
      expect(read(f), f).not.toContain('Zona de Acumulação em 5 Níveis');
      expect(read(f), f).not.toContain('Zona de Acumulação dos 2 Níveis Mais Ativos');
    }
  });

  it('mantém os identificadores internos', () => {
    for (const token of [
      'id="market-accumulation"', 'id="accumulation-reservoir-title"', 'id="accumulation-reservoir-modal"',
      'id="market-expectation"', 'id="market-expectation-icon"', 'id="expectation-reservoir-title"',
      'id="expectation-reservoir-modal"',
    ]) expect(html, token).toContain(token);
    expect(fs.existsSync(path.join(root, 'app/shared/expectation-reservoir.ts'))).toBe(true);
    expect(renderer).toContain("expectationBtn.addEventListener('click', () => openExpectationReservoir());");
  });
});

describe('spec 0125: ordem da barra de status', () => {
  it('coloca os dois botões de acumulação lado a lado e mantém a Previsão do Tempo por último', () => {
    const start = html.indexOf('<div id="status-levels"');
    const levels = html.slice(start, html.indexOf('</div>', start));
    const ids = [...levels.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold',
      'market-overbought', 'market-accumulation', 'market-expectation', 'market-layers', 'market-panorama', 'market-weather',
    ]);
  });
});

describe('spec 0125: percentual da tela de 2 zonas', () => {
  it('calcula 40/136 contando os três compartimentos', () => {
    const rows = example();
    expect(rows).toHaveLength(136);
    const levels = rows.map(expectationLevel);
    expect(levels.filter((l) => l === 3)).toHaveLength(20);
    expect(levels.filter((l) => l === 2)).toHaveLength(12);
    expect(levels.filter((l) => l === 1)).toHaveLength(8);

    const s = expectationReservoirShare(rows);
    expect(s.count).toBe(40);
    expect(s.total).toBe(136);
    expect(s.pct).toBeCloseTo((40 / 136) * 100, 10);
    expect(shown(rows)).toBe('29%');
    expect(s.count).toBe(expectationReservoirEntries(rows).length);
    expect(s.total).toBe(zoneChartPoints(rows).length);
    expect(expectationReservoirShareTooltip(s, false)).toBe(
      'Acumulação em 2 Zonas mais Ativas: 40/136 (29%) · clique para abrir a Acumulação em 2 Zonas mais Ativas',
    );
  });

  it('conta criptos com divergência e com confluência', () => {
    const divergence = row({ zone: 7, mostActiveZones: [2, 3, 5], leastActiveZones: [1, 4] });
    const divergence2 = row({ zone: 8, mostActiveZones: [2, 3, 5], leastActiveZones: [1, 4] });
    const confluence = row({ zone: 8, mostActiveZones: [2, 3, 5], leastActiveZones: [6, 7] });
    const lowerDivergence = row({ zone: 1, mostActiveZones: [3, 4, 8], leastActiveZones: [6, 7] });
    expect(expectationReservoirShare([divergence, divergence2, confluence, lowerDivergence]).count).toBe(4);
  });

  it('exclui do numerador as criptos que não entram na tela', () => {
    const rows = [
      row({ mostActiveZones: [3, 4, 5] }),
      row({ mostActiveZones: [1, 4, 7] }),
      row({ mostActiveZones: undefined }),
      row({ mostActiveZones: [2, 2, 3] }),
      row({ mostActiveZones: [7, 6, 1] }),
    ];
    expect(expectationReservoirShare(rows)).toEqual({ count: 1, total: 5, pct: 20 });
  });

  it('exclui linhas inválidas do numerador e do denominador e acompanha o tamanho do snapshot', () => {
    const invalid = [
      row({ status: 'loading' }),
      row({ status: 'error' }),
      row({ status: 'unavailable' }),
      row({ zone: undefined }),
      row({ zone: 9 }),
    ];
    const base = example();
    expect(expectationReservoirShare([...base, ...invalid])).toEqual(expectationReservoirShare(base));

    const smaller = [...many(2), ...many(2, { mostActiveZones: [1, 4, 7] })];
    expect(expectationReservoirShare(smaller)).toEqual({ count: 2, total: 4, pct: 50 });
  });

  it('mostra traço sem dados, 0% sem criptos na tela e usa as criptos disponíveis na carga parcial', () => {
    for (const rows of [[], [row({ status: 'loading' })]]) {
      const s = expectationReservoirShare(rows);
      expect(s).toEqual({ count: 0, total: 0, pct: undefined });
      expect(shown(rows)).toBe('—');
      expect(expectationReservoirShareTooltip(s, true)).toBe(TWO + ' · Calculando… · clique para abrir a ' + TWO);
      expect(expectationReservoirShareTooltip(s, false)).toBe(TWO + ' · Nenhuma cripto disponível · clique para abrir a ' + TWO);
    }

    const none = many(136, { mostActiveZones: [3, 4, 5] });
    expect(shown(none)).toBe('0%');
    expect(expectationReservoirShareTooltip(expectationReservoirShare(none), false)).toContain('0/136 (0%)');

    const partial = [row(), row({ mostActiveZones: [1, 4, 7] }), ...many(10, { status: 'loading' })];
    expect(expectationReservoirShareTooltip(expectationReservoirShare(partial), true)).toContain('1/2 (50%)');
  });

  it('reutiliza o visual dos outros percentuais, à direita do ícone', () => {
    const b = button('market-expectation');
    expect(b).toContain(
      '<span id="market-expectation-icon" class="signal-share-icon"></span><span id="market-expectation-pct" class="signal-share-pct">—</span></button>',
    );
    expect(b).toContain('class="signal-share expectation-toggle neutral"');
    expect(css).toContain('.status-levels .signal-share-pct { font-size: 13px; }');
    expect(css).toContain('.signal-share-pct { min-width: 34px; text-align: left; }');
    expect(css).toContain('.signal-share.neutral .signal-share-pct { color: var(--muted); }');
  });

  it('atualiza a cada ciclo com o snapshot completo, com a tela aberta ou fechada', () => {
    expect(fn('renderUnsafe')).toContain('\n  renderExpectationReservoirShare(snap);');
    const s = fn('renderExpectationReservoirShare');
    expect(s).toContain('const share = expectationReservoirShare(snap.rows);');
    expect(s).toContain('setShareText(expectationPctEl, formatSignalSharePct(share.pct));');
    expect(s).toContain("expectationBtn.classList.toggle('neutral', share.total === 0);");
    expect(s).toContain('setTip(expectationBtn, expectationReservoirShareTooltip(share, snap.loading));');
    expect(s).not.toMatch(/expectationReservoirOpen|filterMarketSignals|\bvisible\b|filterQuery/);
  });

  it('o README documenta os novos nomes e o percentual', () => {
    expect(readme).toContain('| "' + THREE + '" modal |');
    const line = readme.split('\n').find((l) => l.startsWith('| "' + TWO + '" modal |')) ?? '';
    expect(line).toContain('Since spec 0125');
    expect(line).toContain('40/136 (29%)');
  });
});
