import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  EXPECTATION_LEVEL_COUNT,
  EXPECTATION_LEVEL_LABELS,
  adjacentPairInTopZones,
  expectationLevel,
  expectationReservoirEntries,
  expectationReservoirMeta,
  expectationReservoirEmptyMessage,
  expectationBubbleTooltip,
  expectationFloatTiming,
} from '../app/shared/expectation-reservoir';
import { EXPECTATION_RESERVOIR_ICON } from '../app/shared/expectation-reservoir-icon';
import { layoutReservoir } from '../app/shared/reservoir-layout';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0105: botão e modal do reservatório de 3 camadas "Expectativa de Mercado" (criptos com exatamente 2 das 3 zonas mais ativas vizinhas).

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, zone: number | undefined, mostActiveZones: number[] | undefined, status: MonitorRow['status'] = 'ok'): MonitorRow =>
  ({ symbol, status, zone, mostActiveZones }) as MonitorRow;

const rule = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('spec 0105: adjacentPairInTopZones', () => {
  it('encontra o par vizinho em qualquer ordem', () => {
    expect(adjacentPairInTopZones([5, 2, 3])).toEqual([2, 3]);
    expect(adjacentPairInTopZones([7, 6, 1])).toEqual([6, 7]);
    expect(adjacentPairInTopZones([4, 8, 5])).toEqual([4, 5]);
    expect(adjacentPairInTopZones([2, 3, 5])).toEqual([2, 3]);
    expect(adjacentPairInTopZones([3, 5, 2])).toEqual([2, 3]);
    expect(adjacentPairInTopZones([1, 8, 7])).toEqual([7, 8]);
    expect(adjacentPairInTopZones([8, 1, 2])).toEqual([1, 2]);
  });

  it('rejeita quando nenhuma das 3 zonas é vizinha imediata', () => {
    expect(adjacentPairInTopZones([1, 4, 7])).toBeUndefined();
    expect(adjacentPairInTopZones([2, 5, 8])).toBeUndefined();
    expect(adjacentPairInTopZones([6, 1, 4])).toBeUndefined();
  });

  it('rejeita quando as 3 zonas já são vizinhas imediatas (estágio da Zona de Acumulação)', () => {
    expect(adjacentPairInTopZones([3, 4, 5])).toBeUndefined();
    expect(adjacentPairInTopZones([5, 3, 4])).toBeUndefined();
    expect(adjacentPairInTopZones([8, 7, 6])).toBeUndefined();
  });

  it('rejeita dados ausentes, incompletos, repetidos ou fora de 1..8', () => {
    expect(adjacentPairInTopZones(undefined)).toBeUndefined();
    expect(adjacentPairInTopZones([])).toBeUndefined();
    expect(adjacentPairInTopZones([2, 3])).toBeUndefined();
    expect(adjacentPairInTopZones([2, 3, 6, 7])).toBeUndefined();
    expect(adjacentPairInTopZones([2, 2, 6])).toBeUndefined();
    expect(adjacentPairInTopZones([0, 1, 5])).toBeUndefined();
    expect(adjacentPairInTopZones([7, 8, 9])).toBeUndefined();
    expect(adjacentPairInTopZones([2.5, 3, 6])).toBeUndefined();
    expect(adjacentPairInTopZones([NaN, 3, 6])).toBeUndefined();
  });
});

describe('spec 0105: expectationLevel', () => {
  it('nível 3 (cima) quando a zona atual está acima do par', () => {
    expect(expectationLevel(row('SOLUSDT', 7, [5, 2, 3]))).toBe(3);
    expect(expectationLevel(row('SOLUSDT', 4, [5, 2, 3]))).toBe(3);
    expect(expectationLevel(row('SOLUSDT', 8, [7, 6, 1]))).toBe(3);
  });

  it('nível 2 (meio) quando a zona atual está em uma das 2 zonas vizinhas', () => {
    expect(expectationLevel(row('SOLUSDT', 2, [5, 2, 3]))).toBe(2);
    expect(expectationLevel(row('SOLUSDT', 3, [5, 2, 3]))).toBe(2);
    expect(expectationLevel(row('SOLUSDT', 6, [7, 6, 1]))).toBe(2);
    expect(expectationLevel(row('SOLUSDT', 7, [7, 6, 1]))).toBe(2);
  });

  it('nível 1 (baixo) quando a zona atual está abaixo do par', () => {
    expect(expectationLevel(row('SOLUSDT', 1, [5, 2, 3]))).toBe(1);
    expect(expectationLevel(row('SOLUSDT', 3, [4, 8, 5]))).toBe(1);
    expect(expectationLevel(row('SOLUSDT', 5, [7, 6, 1]))).toBe(1);
  });

  it('exclui linhas não ok, zona inválida e 3 mais ativas sem exatamente um par vizinho', () => {
    expect(expectationLevel(row('A', 7, [5, 2, 3], 'loading'))).toBeUndefined();
    expect(expectationLevel(row('A', 7, [5, 2, 3], 'error'))).toBeUndefined();
    expect(expectationLevel(row('A', 7, [5, 2, 3], 'unavailable'))).toBeUndefined();
    expect(expectationLevel(row('A', undefined, [5, 2, 3]))).toBeUndefined();
    expect(expectationLevel(row('A', 0, [5, 2, 3]))).toBeUndefined();
    expect(expectationLevel(row('A', 9, [5, 2, 3]))).toBeUndefined();
    expect(expectationLevel(row('A', 4.5, [5, 2, 3]))).toBeUndefined();
    expect(expectationLevel(row('A', 7, [3, 4, 5]))).toBeUndefined();
    expect(expectationLevel(row('A', 7, [1, 4, 7]))).toBeUndefined();
    expect(expectationLevel(row('A', 7, undefined))).toBeUndefined();
  });

  it('constantes e rótulos dos 3 repartimentos', () => {
    expect(EXPECTATION_LEVEL_COUNT).toBe(3);
    expect(EXPECTATION_LEVEL_LABELS[3].name).toBe('Acima');
    expect(EXPECTATION_LEVEL_LABELS[2].short).toBe('Dentro');
    expect(EXPECTATION_LEVEL_LABELS[1].name).toBe('Abaixo');
  });
});

describe('spec 0105: entries, meta, vazio e tooltip', () => {
  const rows: MonitorRow[] = [
    row('SOLUSDT', 7, [5, 2, 3]),
    row('ETHUSDT', 3, [5, 2, 3]),
    row('ADAUSDT', 1, [5, 2, 3]),
    row('XRPUSDT', 7, [7, 6, 1]),
    row('ACCUSDT', 4, [3, 4, 5]),
    row('GAPUSDT', 4, [1, 4, 7]),
    row('ERRUSDT', 4, [5, 2, 3], 'error'),
    row('BNBUSDT', 5, [4, 8, 5]),
  ];

  it('monta as entradas de todas as linhas elegíveis com nível, zona atual e par', () => {
    const entries = expectationReservoirEntries(rows);
    expect(entries.map((e) => e.symbol)).toEqual(['SOLUSDT', 'ETHUSDT', 'ADAUSDT', 'XRPUSDT', 'BNBUSDT']);
    expect(entries[0]).toEqual({ symbol: 'SOLUSDT', label: 'SOL', zone: 3, actualZone: 7, adjacentPair: [2, 3] });
    expect(entries[1]).toEqual({ symbol: 'ETHUSDT', label: 'ETH', zone: 2, actualZone: 3, adjacentPair: [2, 3] });
    expect(entries[2]).toEqual({ symbol: 'ADAUSDT', label: 'ADA', zone: 1, actualZone: 1, adjacentPair: [2, 3] });
    expect(entries[3]).toEqual({ symbol: 'XRPUSDT', label: 'XRP', zone: 2, actualZone: 7, adjacentPair: [6, 7] });
    expect(entries[4]).toEqual({ symbol: 'BNBUSDT', label: 'BNB', zone: 2, actualZone: 5, adjacentPair: [4, 5] });
  });

  it('layoutReservoir com 3 faixas coloca nível 3 no topo e nível 1 na base', () => {
    const entries = expectationReservoirEntries(rows);
    const size = { width: 1000, height: 600 };
    const layout = layoutReservoir(entries, size, EXPECTATION_LEVEL_COUNT, 84);
    expect(layout.counts).toEqual([1, 3, 1]);
    const band = size.height / 3;
    const top = layout.bubbles.find((b) => b.symbol === 'SOLUSDT')!;
    const bottom = layout.bubbles.find((b) => b.symbol === 'ADAUSDT')!;
    expect(top.y + top.d / 2).toBeLessThan(band);
    expect(bottom.y + bottom.d / 2).toBeGreaterThan(2 * band);
  });

  it('subtítulo com tempo gráfico, total e contagem por repartimento', () => {
    expect(expectationReservoirMeta('15m', [6, 5, 7], 18)).toBe('15m · 18 criptos (7 acima · 5 no meio · 6 abaixo)');
    expect(expectationReservoirMeta('1h', [0, 0, 1], 1)).toBe('1h · 1 cripto (1 acima · 0 no meio · 0 abaixo)');
    const at = new Date(2026, 11, 20, 22, 0, 10).getTime();
    expect(expectationReservoirMeta('15m', [6, 5, 7], 18, at)).toBe(
      '15m · 18 criptos (7 acima · 5 no meio · 6 abaixo) · último ciclo ' + new Date(at).toLocaleTimeString(),
    );
  });

  it('mensagem de estado vazio', () => {
    expect(expectationReservoirEmptyMessage(true)).toBe('Carregando…');
    expect(expectationReservoirEmptyMessage(false)).toBe('Nenhuma cripto com exatamente 2 zonas mais ativas vizinhas no momento');
  });

  it('tooltip da bolha', () => {
    const [sol, eth, ada] = expectationReservoirEntries(rows);
    expect(expectationBubbleTooltip(sol)).toBe('SOLUSDT · Zona Z7 · Acima do par Z2–Z3');
    expect(expectationBubbleTooltip(eth)).toBe('ETHUSDT · Zona Z3 · Dentro do par Z2–Z3');
    expect(expectationBubbleTooltip(ada)).toBe('ADAUSDT · Zona Z1 · Abaixo do par Z2–Z3');
  });

  it('flutuação determinística por símbolo dentro das faixas previstas', () => {
    for (const s of ['BTCUSDT', 'SOLUSDT', 'ETHUSDT', 'DOGEUSDT', 'RENDERUSDT']) {
      const t1 = expectationFloatTiming(s);
      expect(expectationFloatTiming(s)).toEqual(t1);
      const d = parseFloat(t1.duration);
      expect(d).toBeGreaterThanOrEqual(3.2);
      expect(d).toBeLessThanOrEqual(4.8);
      expect(t1.delay === '0s' || /^-[0-9.]+s$/.test(t1.delay)).toBe(true);
      expect(Math.abs(parseFloat(t1.delay))).toBeLessThanOrEqual(4.5);
    }
    const all = new Set(Array.from({ length: 30 }, (_, i) => expectationFloatTiming('C' + i + 'USDT').duration));
    expect(all.size).toBeGreaterThan(5);
  });
});

describe('spec 0105: ícone, botão, modal, estilos e renderer', () => {
  it('ícone SVG 22×22 (bola de cristal de previsão desde a spec 0106)', () => {
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/^<svg [^>]*width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">/);
    expect(EXPECTATION_RESERVOIR_ICON.endsWith('</svg>')).toBe(true);
    for (const c of ['#c4b5fd', '#6366f1', '#1e1b4b']) expect(EXPECTATION_RESERVOIR_ICON).toContain(c);
    expect(EXPECTATION_RESERVOIR_ICON).not.toContain('#f4f6f8');
    expect((EXPECTATION_RESERVOIR_ICON.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(1);
    expect((EXPECTATION_RESERVOIR_ICON.match(/<svg/g) ?? []).length).toBe(1);
  });

  it('#market-expectation fica imediatamente à direita de #market-vs-btc', () => {
    expect(html).toContain(
      '<button type="button" id="market-expectation" class="signal-share expectation-toggle" title="Expectativa de Mercado · clique para abrir" aria-label="Expectativa de Mercado · clique para abrir" aria-haspopup="dialog" aria-controls="expectation-reservoir-modal"><span id="market-expectation-icon" class="signal-share-icon"></span></button>',
    );
    const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));
    const ids = [...status.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct'));
    expect(ids[ids.indexOf('market-vs-btc') + 1]).toBe('market-expectation');
    // Spec 0107: a previsão do tempo fica na última posição, à direita do "Expectativa de Mercado".
    expect(ids[ids.indexOf('market-expectation') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
  });

  it('modal segue o padrão dos demais modais', () => {
    expect(html).toContain('<div id="expectation-reservoir-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('<div id="expectation-reservoir-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="expectation-reservoir-title">');
    expect(html).toContain('<h2 id="expectation-reservoir-title">Expectativa de Mercado</h2>');
    expect(html).toContain('id="expectation-reservoir-meta"');
    expect(html).toMatch(/id="expectation-reservoir-close"[^>]*>×<\/button>/);
    expect(html).toContain('id="expectation-reservoir-body"');
  });

  it('CSS das cores dos repartimentos, contraste do meio, transição e flutuação', () => {
    expect(rule('.expectation-toggle')).toContain('cursor: pointer');
    expect(rule('.expectation-band--top')).toMatch(/#1b6e44|#155936|#1b5e3c/);
    expect(rule('.expectation-band--mid')).toContain('background: transparent');
    expect(rule('.expectation-band--bottom')).toMatch(/#9f2630|#7f1d24|#8f242c/);
    expect(rule('.expectation-name')).toContain('#f8fafc');
    expect(rule('.expectation-dot--mid .expectation-dot-inner')).toMatch(/#111827|#1e293b/);
    expect(rule('.expectation-dot')).toContain('transition: transform 0.65s ease, width 0.35s ease, height 0.35s ease');
    expect(rule('.expectation-dot-inner')).toContain('animation: expectation-float');
    expect(css).toContain('@keyframes expectation-float');
    const lastRm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(lastRm).toMatch(/\.expectation-dot \{ transition: none; \}/);
    expect(lastRm).toMatch(/\.expectation-dot-inner \{ animation: none;/);
  });

  it('renderer injeta o ícone, abre, fecha e atualiza em tempo real reaproveitando as bolhas', () => {
    expect(renderer).toContain('expectationIcon.innerHTML = EXPECTATION_RESERVOIR_ICON;');
    expect(renderer).toContain("expectationBtn.addEventListener('click', () => openExpectationReservoir());");
    expect(renderer).toContain("expectationCloseBtn.addEventListener('click', () => closeExpectationReservoir());");
    expect(renderer).toContain('ev.target === expectationBackdrop');
    expect(renderer).toContain("if (expectationReservoirOpen && ev.key === 'Escape')");
    expect(renderer).toContain('function buildExpectationReservoir()');
    expect(renderer).toContain('function renderExpectationReservoir()');
    expect(renderer).toContain('layoutReservoir(entries, { width, height }, EXPECTATION_LEVEL_COUNT, EXPECTATION_LABEL_WIDTH)');
    expect(renderer).toContain('bubbleFontSize(b.label, b.d)');
    expect(renderer).toContain('expectationDotEls.get(b.symbol)');
    expect(renderer).toContain("'--float-duration'");
    expect(renderer).toContain("'--float-delay'");
    expect(renderer).toContain('if (expectationReservoirOpen) renderExpectationReservoir();');
    const unsafe = renderer.slice(renderer.indexOf('function renderUnsafe()'), renderer.indexOf('function renderUnsafe()') + 6000);
    expect(unsafe).toContain('if (expectationReservoirOpen) renderExpectationReservoir();');
  });
});
