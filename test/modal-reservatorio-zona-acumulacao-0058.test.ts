import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ACCUMULATION_LEVEL_COUNT,
  ACCUMULATION_LEVEL_LABELS,
  AccumulationLevel,
  accumulationLevel,
  accumulationLevelLabel,
  accumulationReservoirEmptyMessage,
  accumulationReservoirEntries,
  accumulationReservoirRows,
  isAccumulationReservoirRow,
} from '../app/shared/accumulation-reservoir';
import { accumulationCounts, accumulationCountsTooltip } from '../app/shared/accumulation-counts';
import { layoutReservoir, reservoirEntries } from '../app/shared/reservoir-layout';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0058: o botão "Zona de Acumulação" abre o modal da Acumulação em 3 Zonas mais Ativas (5 níveis) e não filtra mais a tabela.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (
  symbol: string,
  zone: number | undefined,
  mostActiveZones: number[] | undefined,
  status: RowStatus = 'ok',
): MonitorRow => ({ symbol, status, zone, mostActiveZones });

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [[...a]];
  const out: number[][] = [];
  a.forEach((v, i) => {
    for (const p of permutations([...a.slice(0, i), ...a.slice(i + 1)])) out.push([v, ...p]);
  });
  return out;
}

describe('spec 0058: nível da Zona de Acumulação', () => {
  it('nível 5: zona atual acima das 3 mais ativas', () => {
    expect(accumulationLevel(row('AUSDT', 7, [4, 6, 5]))).toBe(5);
    expect(accumulationLevel(row('AUSDT', 8, [6, 7, 5]))).toBe(5);
  });

  it('nível 4: zona atual é a maior das 3 (exemplo Z4, Z6, Z5 → Z6)', () => {
    expect(accumulationLevel(row('AUSDT', 6, [4, 6, 5]))).toBe(4);
  });

  it('nível 3: zona atual é a do meio das 3 (exemplo Z8, Z6, Z7 → Z7)', () => {
    expect(accumulationLevel(row('AUSDT', 7, [8, 6, 7]))).toBe(3);
  });

  it('nível 2: zona atual é a menor das 3 (exemplo Z3, Z5, Z4 → Z3)', () => {
    expect(accumulationLevel(row('AUSDT', 3, [3, 5, 4]))).toBe(2);
  });

  it('nível 1: zona atual abaixo das 3 mais ativas', () => {
    expect(accumulationLevel(row('AUSDT', 2, [3, 5, 4]))).toBe(1);
    expect(accumulationLevel(row('AUSDT', 1, [8, 6, 7]))).toBe(1);
  });

  it('a ordem das 3 mais ativas não muda o nível (todas as permutações)', () => {
    const cases: [number, number[], AccumulationLevel][] = [
      [6, [4, 6, 5], 4],
      [7, [8, 6, 7], 3],
      [3, [3, 5, 4], 2],
      [8, [4, 6, 5], 5],
      [1, [3, 5, 4], 1],
    ];
    for (const [zone, top, level] of cases) {
      for (const p of permutations(top)) expect(accumulationLevel(row('AUSDT', zone, p))).toBe(level);
    }
  });

  it('limites Z1 e Z8: blocos nas pontas', () => {
    // Bloco Z1, Z2, Z3: nada abaixo de Z1.
    expect(accumulationLevel(row('AUSDT', 1, [1, 2, 3]))).toBe(2);
    expect(accumulationLevel(row('AUSDT', 2, [3, 1, 2]))).toBe(3);
    expect(accumulationLevel(row('AUSDT', 3, [2, 3, 1]))).toBe(4);
    expect(accumulationLevel(row('AUSDT', 4, [1, 2, 3]))).toBe(5);
    // Bloco Z6, Z7, Z8: nada acima de Z8.
    expect(accumulationLevel(row('AUSDT', 8, [6, 7, 8]))).toBe(4);
    expect(accumulationLevel(row('AUSDT', 7, [8, 6, 7]))).toBe(3);
    expect(accumulationLevel(row('AUSDT', 6, [7, 8, 6]))).toBe(2);
    expect(accumulationLevel(row('AUSDT', 5, [6, 7, 8]))).toBe(1);
  });

  it('não elegíveis: 3 mais ativas não vizinhas, com lacuna, repetidas ou incompletas', () => {
    expect(accumulationLevel(row('AUSDT', 4, [5, 3, 2]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 4, [1, 8, 2]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 4, [3, 3, 4]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 4, [3, 4]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 4, undefined))).toBeUndefined();
  });

  it('linhas com erro, indisponíveis ou carregando não entram', () => {
    for (const st of ['error', 'unavailable', 'loading'] as RowStatus[]) {
      expect(accumulationLevel(row('AUSDT', 4, [3, 4, 5], st))).toBeUndefined();
      expect(isAccumulationReservoirRow(row('AUSDT', 4, [3, 4, 5], st))).toBe(false);
    }
  });

  it('linha sem zona atual válida não entra', () => {
    expect(accumulationLevel(row('AUSDT', undefined, [3, 4, 5]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 0, [3, 4, 5]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 9, [3, 4, 5]))).toBeUndefined();
    expect(accumulationLevel(row('AUSDT', 4.5, [3, 4, 5]))).toBeUndefined();
  });

  it('não altera a linha recebida', () => {
    const r = row('AUSDT', 6, [4, 6, 5]);
    const copy = JSON.parse(JSON.stringify(r));
    accumulationLevel(r);
    expect(r).toEqual(copy);
  });
});

describe('spec 0058: entradas do reservatório', () => {
  const rows: MonitorRow[] = [
    row('BTCUSDT', 8, [4, 6, 5]), // nível 5
    row('ETHUSDT', 6, [4, 6, 5]), // nível 4
    row('SOLUSDT', 7, [8, 6, 7]), // nível 3
    row('XRPUSDT', 3, [3, 5, 4]), // nível 2
    row('ADAUSDT', 1, [3, 5, 4]), // nível 1
    row('GAPUSDT', 4, [5, 3, 2]), // não elegível
    row('NOZONEUSDT', undefined, [3, 4, 5]), // sem zona atual
    row('ERRUSDT', 4, [3, 4, 5], 'error'),
    row('币安人生USDT', 5, [4, 5, 6]), // nível 3
  ];

  it('só entram as elegíveis, com o nível na faixa e na ordem do snapshot', () => {
    expect(accumulationReservoirEntries(rows)).toEqual([
      { symbol: 'BTCUSDT', label: 'BTC', zone: 5 },
      { symbol: 'ETHUSDT', label: 'ETH', zone: 4 },
      { symbol: 'SOLUSDT', label: 'SOL', zone: 3 },
      { symbol: 'XRPUSDT', label: 'XRP', zone: 2 },
      { symbol: 'ADAUSDT', label: 'ADA', zone: 1 },
      { symbol: '币安人生USDT', label: '币安人生', zone: 3 },
    ]);
  });

  it('remove o USDT (e outras moedas de cotação) do código', () => {
    const labels = accumulationReservoirEntries([
      row('BTCUSDT', 6, [4, 6, 5]),
      row('ETHUSDC', 6, [4, 6, 5]),
      row('SOLFDUSD', 6, [4, 6, 5]),
    ]).map((e) => e.label);
    expect(labels).toEqual(['BTC', 'ETH', 'SOL']);
  });

  it('os círculos dos níveis 5 e 1 são iguais às contagens da dica do botão', () => {
    const counts = accumulationCounts(rows);
    const entries = accumulationReservoirEntries(rows);
    expect(entries.length).toBe(6);
    expect(counts).toEqual({ top: 1, bottom: 1, available: true });
    expect(accumulationCountsTooltip(counts, false)).toContain('Nível 5: 1 · Nível 1: 1');
    expect(accumulationReservoirRows(rows).map((r) => r.symbol)).toEqual(accumulationReservoirEntries(rows).map((e) => e.symbol));
  });

  it('a dica do botão diz que o clique abre o reservatório', () => {
    const tip = accumulationCountsTooltip(accumulationCounts(rows), false);
    expect(tip).toContain('clique para abrir a Acumulação em 3 Zonas mais Ativas');
    expect(tip).not.toContain('filtrar');
    expect(accumulationCountsTooltip(accumulationCounts([]), true)).toBe('Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas');
  });

  it('mensagens de vazio e carregando', () => {
    expect(accumulationReservoirEmptyMessage(true)).toBe('Carregando…');
    expect(accumulationReservoirEmptyMessage(false)).toBe('Nenhuma cripto em Zona de Acumulação');
  });

  it('rótulos dos 5 níveis', () => {
    expect(ACCUMULATION_LEVEL_COUNT).toBe(5);
    expect([5, 4, 3, 2, 1].map((l) => accumulationLevelLabel(l as AccumulationLevel))).toEqual([
      'Nível 5 · Acima',
      'Nível 4 · Maior',
      'Nível 3 · Meio',
      'Nível 2 · Menor',
      'Nível 1 · Abaixo',
    ]);
    expect(ACCUMULATION_LEVEL_LABELS[4].tip).toContain('maior');
  });
});

describe('spec 0058: posicionamento com 5 faixas reaproveita o do reservatório de zonas', () => {
  const entries = [
    { symbol: 'AUSDT', label: 'A', zone: 5 },
    { symbol: 'BUSDT', label: 'B', zone: 1 },
    { symbol: 'CUSDT', label: 'C', zone: 3 },
  ];
  const size = { width: 1000, height: 600 };

  it('nível 5 no topo e nível 1 na base, cada círculo dentro da sua faixa', () => {
    const layout = layoutReservoir(entries, size, 5, 84);
    const band = size.height / 5;
    const by = Object.fromEntries(layout.bubbles.map((b) => [b.symbol, b]));
    expect(by.AUSDT.y).toBeGreaterThanOrEqual(0);
    expect(by.AUSDT.y + by.AUSDT.d).toBeLessThanOrEqual(band);
    expect(by.CUSDT.y).toBeGreaterThanOrEqual(2 * band);
    expect(by.CUSDT.y + by.CUSDT.d).toBeLessThanOrEqual(3 * band);
    expect(by.BUSDT.y).toBeGreaterThanOrEqual(4 * band);
    expect(by.BUSDT.y + by.BUSDT.d).toBeLessThanOrEqual(5 * band);
    expect(layout.counts).toEqual([1, 0, 1, 0, 1]);
    for (const b of layout.bubbles) expect(b.x).toBeGreaterThanOrEqual(84);
  });

  it('com o padrão de 8 faixas o resultado é o mesmo de antes', () => {
    const rows: MonitorRow[] = [
      { symbol: 'BTCUSDT', status: 'ok', zone: 8 },
      { symbol: 'ETHUSDT', status: 'ok', zone: 1 },
      { symbol: 'SOLUSDT', status: 'ok', zone: 4 },
    ];
    const e = reservoirEntries(rows);
    expect(layoutReservoir(e, size, 8)).toEqual(layoutReservoir(e, size));
    const band = size.height / 8;
    const z8 = layoutReservoir(e, size).bubbles.find((b) => b.symbol === 'BTCUSDT')!;
    expect(z8.y + z8.d).toBeLessThanOrEqual(band);
  });
});

describe('spec 0058: botão "Zona de Acumulação" e modal na tela', () => {
  const button = html.slice(html.indexOf('<button type="button" id="market-accumulation"'), html.indexOf('</button>', html.indexOf('id="market-accumulation"')));

  it('o botão mantém ícone e percentual, perde aria-pressed e anuncia o modal', () => {
    expect(button).toContain('id="market-accumulation-icon"');
    expect(button).toContain('id="market-accumulation-pct"');
    expect(button).not.toContain('aria-pressed');
    expect(button).toContain('aria-haspopup="dialog"');
    expect(button).toContain('aria-controls="accumulation-reservoir-modal"');
    expect(css).not.toContain('.accumulation-toggle.active');
  });

  it('o clique abre o modal e não filtra mais a tabela', () => {
    expect(renderer).toContain("accumulationBtn.addEventListener('click', () => openAccumulationReservoir());");
    expect(renderer).not.toContain('adjacentZonesOnly');
    expect(renderer).not.toContain('filterAdjacentTopZones');
    // Spec 0072 e 0130: Suporte e Resistência filtram depois do filtro de texto.
    expect(renderer).toContain('const srFiltered = filterSupportResistance(textFiltered, supportOnly, resistanceOnly);');
    expect(renderer).toContain('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);');
  });

  it('os outros filtros continuam na tabela', () => {
    expect(renderer).toContain('const textFiltered = filterRows(ordered, filterQuery);');
    // Spec 0092: o filtro da Lateralização foi removido junto com o botão.
    expect(renderer).not.toContain('filterLateralTwice');
    expect(renderer).not.toContain('lateralBtn');
    expect(renderer).toContain('const srFiltered = filterSupportResistance(textFiltered, supportOnly, resistanceOnly);');
    expect(renderer).toContain('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);');
    expect(renderer).toContain("supportBox.addEventListener('click'");
    expect(renderer).toContain("resistanceBox.addEventListener('click'");
    expect(renderer).toContain("bullBox.addEventListener('click'");
    expect(renderer).toContain("bearBox.addEventListener('click'");
  });

  it('o modal existe, começa escondido, com título, informação e botão de fechar', () => {
    expect(html).toContain('<div id="accumulation-reservoir-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('id="accumulation-reservoir-modal" class="reservoir-modal" role="dialog" aria-modal="true"');
    expect(html).toContain('<h2 id="accumulation-reservoir-title">Acumulação em 3 Zonas mais Ativas</h2>');
    expect(html).toContain('id="accumulation-reservoir-meta"');
    expect(html).toMatch(/id="accumulation-reservoir-close"[^>]*>×<\/button>/);
  });

  it('o reservatório de 8 zonas continua igual', () => {
    expect(html).toContain('<div id="reservoir-backdrop" class="reservoir-backdrop" hidden>');
    expect(html).toContain('<h2 id="reservoir-title">Reservatório de zonas</h2>');
    expect(renderer).toContain("weatherBox.addEventListener('click', () => openReservoir());");
    expect(renderer).toContain('for (let z = 8; z >= 1; z--)');
    expect(renderer).toContain('const layout = layoutReservoir(entries, { width, height });');
  });

  it('renderer monta os 5 níveis do 5 ao 1, com rótulos, e usa 5 faixas no posicionamento', () => {
    expect(renderer).toContain('for (let level = ACCUMULATION_LEVEL_COUNT; level >= 1; level--)');
    expect(renderer).toContain('layoutReservoir(entries, { width, height }, ACCUMULATION_LEVEL_COUNT, ACCUMULATION_LABEL_WIDTH)');
    expect(renderer).toContain('accumulationReservoirEntries(snap.rows)');
  });

  it('fecha pelo botão, pelo fundo e por Escape, com foco no fechar e de volta ao botão', () => {
    expect(renderer).toContain("accCloseBtn.addEventListener('click', () => closeAccumulationReservoir());");
    expect(renderer).toContain('ev.target === accBackdrop');
    expect(renderer).toMatch(/if \(accOpen && ev\.key === 'Escape'\)/);
    expect(renderer).toContain('accCloseBtn.focus();');
    expect(renderer).toContain('accumulationBtn.focus();');
  });

  it('atualiza em tempo real, no redimensionamento e quando chega o marketcap', () => {
    expect(renderer).toContain('if (accOpen) renderAccumulationReservoir();');
    expect((renderer.match(/if \(accOpen\) renderAccumulationReservoir\(\);/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('reaproveita cores pelo movimento e deslizamento dos mesmos elementos', () => {
    const block = renderer.slice(renderer.indexOf('function renderAccumulationReservoir'));
    expect(block).toContain('applyBubbleMovement(el, movement, zone)');
    expect(block).not.toContain('accumulationReservoirRows(snap.rows)');
    expect(block).toContain('accBubbleEls.get(b.symbol)');
    expect(block).toContain("'translate3d('");
    expect(block).toContain("el.className = 'reservoir-bubble';");
  });

  it('mostra estados vazio e carregando', () => {
    expect(renderer).toContain('accumulationReservoirEmptyMessage(snap.loading)');
    expect(css).toMatch(/\.reservoir-empty\s*\{/);
  });
});
