import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  applySnapshotToBtcVariationQueue,
  btcVariationUpdateKey,
  BTC_VARIATION_QUEUE_SIZE,
  BTC_VARIATION_SYMBOL,
  createBtcVariationQueue,
  createBtcVariationQueueState,
  enqueueBtcVariation,
  isValidBtcVariation,
  BtcVariationQueueState,
  BtcVariationSlot,
  btcVariationCellTrend,
  btcVariationTrends,
  btcVariationSlotValue,
  BtcVariationEntry,
} from '../app/shared/btc-variation-queue';
import type { MonitorRow, MonitorSnapshot } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');

function snap(opts: { loading?: boolean; timeframe?: string; lastCycleAt?: number; btc?: number; btcStatus?: MonitorRow['status']; noBtc?: boolean }): MonitorSnapshot {
  const rows: MonitorRow[] = [{ symbol: 'ETHUSDT', status: 'ok', dailyChangePct: 1.5 }];
  if (!opts.noBtc) {
    const status = opts.btcStatus ?? 'ok';
    const row: MonitorRow = { symbol: 'BTCUSDT', status };
    if (opts.btc !== undefined) row.dailyChangePct = opts.btc;
    rows.unshift(row);
  }
  const s: MonitorSnapshot = {
    timeframe: opts.timeframe ?? '15m',
    timeframes: ['15m', '1h'],
    candleCount: 200,
    pollIntervalSeconds: 10,
    loading: opts.loading ?? false,
    progress: { done: 136, total: 136 },
    rows,
  };
  if (opts.lastCycleAt !== undefined) s.lastCycleAt = opts.lastCycleAt;
  return s;
}

function feed(state: BtcVariationQueueState, snaps: MonitorSnapshot[]): BtcVariationQueueState {
  return snaps.reduce((st, s) => applySnapshotToBtcVariationQueue(st, s), state);
}

/** Valores numéricos das 10 posições (null = vazia). */
function vals(q: readonly BtcVariationSlot[]): (number | null)[] {
  return q.map((slot) => btcVariationSlotValue(slot));
}

/** Fila montada enfileirando os valores em ordem, como as atualizações carregadas. */
function build(...values: number[]): BtcVariationSlot[] {
  let q = createBtcVariationQueue();
  for (const v of values) q = enqueueBtcVariation(q, v);
  return q;
}

/** Item esperado na posição. */
function e(value: number, trend: BtcVariationEntry['trend'], previousValue: number | null): BtcVariationEntry {
  return { value, trend, previousValue };
}

describe('fila da variação do BTCUSDT: estrutura', () => {
  it('tem 10 posições', () => {
    expect(BTC_VARIATION_QUEUE_SIZE).toBe(10);
    expect(BTC_VARIATION_SYMBOL).toBe('BTCUSDT');
  });

  it('cria a fila com 10 posições vazias', () => {
    const q = createBtcVariationQueue();
    expect(q).toHaveLength(10);
    expect(q.every((v) => v === null)).toBe(true);
    expect(createBtcVariationQueueState()).toEqual({ queue: q, lastUpdateKey: undefined });
  });
});

describe('fila da variação do BTCUSDT: entrada pela direita', () => {
  it('coloca o primeiro valor no extremo direito (índice 9)', () => {
    const q = enqueueBtcVariation(createBtcVariationQueue(), 1.23);
    expect(q[9]).toEqual(e(1.23, 'neutral', null));
    expect(q.slice(0, 9).every((v) => v === null)).toBe(true);
  });

  it('empurra os valores anteriores uma posição para a esquerda', () => {
    let q: BtcVariationSlot[] = createBtcVariationQueue();
    q = enqueueBtcVariation(q, 1);
    q = enqueueBtcVariation(q, 2);
    q = enqueueBtcVariation(q, -3);
    expect(vals(q)).toEqual([null, null, null, null, null, null, null, 1, 2, -3]);
  });

  it('preenche as 10 casas depois de 10 entradas', () => {
    let q: BtcVariationSlot[] = createBtcVariationQueue();
    for (let i = 1; i <= 10; i++) q = enqueueBtcVariation(q, i);
    expect(vals(q)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('na 11ª entrada descarta o mais antigo (extremo esquerdo)', () => {
    let q: BtcVariationSlot[] = createBtcVariationQueue();
    for (let i = 1; i <= 11; i++) q = enqueueBtcVariation(q, i);
    expect(q).toHaveLength(10);
    expect(vals(q)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    q = enqueueBtcVariation(q, 12);
    expect(vals(q)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('aceita zero e valores negativos', () => {
    let q = enqueueBtcVariation(createBtcVariationQueue(), 0);
    q = enqueueBtcVariation(q, -0.5);
    expect(btcVariationSlotValue(q[8])).toBe(0);
    expect(btcVariationSlotValue(q[9])).toBe(-0.5);
  });

  it('não altera a fila recebida', () => {
    const q = createBtcVariationQueue();
    enqueueBtcVariation(q, 5);
    expect(q.every((v) => v === null)).toBe(true);
  });

  it('ignora valores inválidos', () => {
    const base = enqueueBtcVariation(createBtcVariationQueue(), 4.2);
    for (const bad of [null, undefined, NaN, Infinity, -Infinity, '1.5', {}]) {
      expect(enqueueBtcVariation(base, bad)).toEqual(base);
      expect(isValidBtcVariation(bad)).toBe(false);
    }
    expect(isValidBtcVariation(0)).toBe(true);
  });
});

describe('fila da variação do BTCUSDT: uma entrada por atualização carregada', () => {
  it('não registra snapshots parciais durante a carga', () => {
    let st = createBtcVariationQueueState();
    st = feed(st, [snap({ loading: true, btcStatus: 'loading' }), snap({ loading: true, btc: 0.8 }), snap({ loading: true, btc: 0.8 })]);
    expect(st.queue.every((v) => v === null)).toBe(true);
    expect(btcVariationUpdateKey(snap({ loading: true }))).toBeUndefined();
  });

  it('registra o fim da carga inicial como a primeira entrada, à direita', () => {
    const st = feed(createBtcVariationQueueState(), [snap({ loading: true, btc: 0.8 }), snap({ btc: 0.8 })]);
    expect(btcVariationSlotValue(st.queue[9])).toBe(0.8);
    expect(st.queue.filter((v) => v !== null)).toHaveLength(1);
  });

  it('não duplica o mesmo carregamento quando o snapshot se repete (getSnapshot + envio)', () => {
    const done = snap({ btc: 0.8 });
    const st = feed(createBtcVariationQueueState(), [done, done, { ...done }, snap({ btc: 0.8 })]);
    expect(st.queue.filter((v) => v !== null)).toHaveLength(1);
  });

  it('registra uma entrada por ciclo periódico concluído', () => {
    const st = feed(createBtcVariationQueueState(), [
      snap({ btc: 0.1 }),
      snap({ btc: 0.2, lastCycleAt: 1000 }),
      snap({ btc: 0.2, lastCycleAt: 1000 }), // repetição do mesmo ciclo (ex.: pausa por limite)
      snap({ btc: 0.3, lastCycleAt: 11000 }),
    ]);
    expect(vals(st.queue).slice(7)).toEqual([0.1, 0.2, 0.3]);
    expect(st.queue.filter((v) => v !== null)).toHaveLength(3);
  });

  it('registra de novo depois de trocar o tempo gráfico, inclusive voltando ao mesmo', () => {
    const st = feed(createBtcVariationQueueState(), [
      snap({ btc: 0.1 }),
      snap({ btc: 0.2, lastCycleAt: 1000 }),
      snap({ loading: true, timeframe: '1h' }),
      snap({ timeframe: '1h', btc: 0.5 }),
      snap({ timeframe: '1h', btc: 0.6, lastCycleAt: 5000 }),
      snap({ loading: true, timeframe: '15m' }),
      snap({ timeframe: '15m', btc: 0.7 }),
    ]);
    expect(vals(st.queue).slice(5)).toEqual([0.1, 0.2, 0.5, 0.6, 0.7]);
  });

  it('não entra nada quando o BTCUSDT não está ok ou não tem variação válida, sem repetir depois', () => {
    let st = feed(createBtcVariationQueueState(), [snap({ btc: 0.1 })]);
    st = feed(st, [snap({ btcStatus: 'error', lastCycleAt: 1000 }), snap({ btcStatus: 'error', lastCycleAt: 1000 })]);
    st = feed(st, [snap({ btc: NaN, lastCycleAt: 2000 })]);
    st = feed(st, [snap({ noBtc: true, lastCycleAt: 3000 })]);
    expect(vals(st.queue).filter((v) => v !== null)).toEqual([0.1]);
    st = feed(st, [snap({ btc: 0.4, lastCycleAt: 4000 })]);
    expect(vals(st.queue).slice(8)).toEqual([0.1, 0.4]);
  });

  it('não altera o estado recebido', () => {
    const st = createBtcVariationQueueState();
    applySnapshotToBtcVariationQueue(st, snap({ btc: 1 }));
    expect(st.queue.every((v) => v === null)).toBe(true);
    expect(st.lastUpdateKey).toBeUndefined();
  });
});

describe('fila da variação do BTCUSDT: barra de cima e renderer', () => {
  const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

  it('coloca a fila 1x10 na barra de cima, entre o tempo gráfico e o tempo do mercado', () => {
    const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));
    const tf = toolbar.indexOf('id="timeframe"');
    const queue = toolbar.indexOf('id="btc-variation-queue"');
    const weather = toolbar.indexOf('id="market-weather"');
    expect(queue).toBeGreaterThan(tf);
    expect(weather).toBeGreaterThan(queue);
    const block = toolbar.slice(queue, toolbar.indexOf('</div>', queue));
    expect(block.match(/class="btc-queue-cell"/g)).toHaveLength(10);
  });

  it('tem tooltip explicando a linha do tempo', () => {
    expect(html).toMatch(/id="btc-variation-queue"[^>]*title="Linha do tempo da variação do BTCUSDT/);
  });

  it('estiliza a fila como 10 colunas no tema escuro, centralizada', () => {
    expect(css).toMatch(/\.btc-queue\s*\{[^}]*grid-template-columns:\s*repeat\(10,/);
    // Spec 0025: a centralização passou para o grupo label + fila.
    expect(css).toMatch(/\.btc-queue-group\s*\{[^}]*margin-left:\s*auto[^}]*margin-right:\s*auto/);
    expect(css).toMatch(/\.btc-queue-cell\.pos\s*\{[^}]*var\(--green\)/);
    expect(css).toMatch(/\.btc-queue-cell\.neg\s*\{[^}]*var\(--red\)/);
  });

  it('só atualiza a fila quando chega snapshot, nunca em render() de filtro, busca ou ordenação', () => {
    const calls = renderer.match(/updateBtcVariationQueue\(/g) ?? [];
    // definição + onSnapshot + getSnapshot inicial
    expect(calls).toHaveLength(3);
    const renderBody = renderer.slice(renderer.indexOf('function renderUnsafe()'), renderer.indexOf('// Ordenação: clique no cabeçalho'));
    expect(renderBody).not.toContain('BtcVariationQueue');
    expect(renderer).toMatch(/onSnapshot\(\(snap\) => \{\s*snapshot = snap;\s*updateBtcVariationQueue\(snap\);/);
  });

  it('formata o valor como a coluna "Variação" (2 casas, sinal de +)', () => {
    const body = renderer.slice(renderer.indexOf('function renderBtcVariationQueue'), renderer.indexOf('function render(): void'));
    expect(body).toContain('fmtPct(v, 2, true)');
  });
});

describe('fila da variação do BTCUSDT: tendência gravada em cada item (specs 0024 e 0026)', () => {
  it('célula vazia é neutra', () => {
    expect(btcVariationCellTrend(createBtcVariationQueue(), 9)).toBe('neutral');
    expect(btcVariationCellTrend(build(1), 8)).toBe('neutral');
    expect(btcVariationTrends(createBtcVariationQueue())).toEqual(Array(10).fill('neutral'));
  });

  it('a primeira atualização coletada não tem anterior e fica neutra', () => {
    const first = build(0.5);
    expect(first[9]).toEqual(e(0.5, 'neutral', null));
    expect(btcVariationCellTrend(first, 9)).toBe('neutral');
    expect(btcVariationCellTrend(first, -1)).toBe('neutral');
    expect(btcVariationCellTrend(first, 10)).toBe('neutral');
  });

  it('atual > última coletada é melhora (up), inclusive negativos melhorando e cruzando zero', () => {
    expect(build(1.2, 1.5)[9]).toEqual(e(1.5, 'up', 1.2));
    expect(build(-1.5, -1.2)[9]).toEqual(e(-1.2, 'up', -1.5));
    expect(build(-0.2, 0.1)[9]).toEqual(e(0.1, 'up', -0.2));
    expect(build(-0.3, 0)[9]).toEqual(e(0, 'up', -0.3));
    expect(btcVariationCellTrend(build(1.2, 1.5), 9)).toBe('up');
  });

  it('atual < última coletada é piora (down), inclusive positivos piorando, negativos piorando e cruzando zero', () => {
    expect(build(1.5, 1.2)[9]).toEqual(e(1.2, 'down', 1.5));
    expect(build(-1.2, -1.5)[9]).toEqual(e(-1.5, 'down', -1.2));
    expect(build(0.1, -0.2)[9]).toEqual(e(-0.2, 'down', 0.1));
    expect(build(0, -0.3)[9]).toEqual(e(-0.3, 'down', 0));
    expect(btcVariationCellTrend(build(1.5, 1.2), 9)).toBe('down');
  });

  it('atual === última coletada é neutra', () => {
    expect(build(0.7, 0.7)[9]).toEqual(e(0.7, 'neutral', 0.7));
    expect(build(-0.7, -0.7)[9]).toEqual(e(-0.7, 'neutral', -0.7));
    expect(build(0, 0)[9]).toEqual(e(0, 'neutral', 0));
  });

  it('devolve a tendência gravada em cada posição da fila', () => {
    const full = build(1, 2, 1.5, 1.5, -0.2, -1, -0.5, 0.3, 0.1, 0.1);
    expect(btcVariationTrends(full)).toEqual(['neutral', 'up', 'down', 'neutral', 'down', 'down', 'up', 'up', 'down', 'neutral']);
    const partial = build(-1, -0.5, -0.5);
    expect(btcVariationTrends(partial).slice(0, 7)).toEqual(Array(7).fill('neutral'));
    expect(btcVariationTrends(partial).slice(7)).toEqual(['neutral', 'up', 'neutral']);
  });

  it('não altera a fila recebida', () => {
    const full = build(1, 2, 1.5, 1.5, -0.2, -1, -0.5, 0.3, 0.1, 0.1);
    const copy = JSON.parse(JSON.stringify(full));
    btcVariationTrends(full);
    enqueueBtcVariation(full, 9);
    expect(full).toEqual(copy);
  });

  it('acompanha a fila depois de novas entradas, mantendo a tendência dos itens anteriores', () => {
    let queue = build(-1.5, -1.2, -1.4);
    expect(btcVariationTrends(queue).slice(7)).toEqual(['neutral', 'up', 'down']);
    queue = enqueueBtcVariation(queue, -1.4);
    expect(btcVariationTrends(queue).slice(6)).toEqual(['neutral', 'up', 'down', 'neutral']);
  });
});

describe('fila da variação do BTCUSDT: fundo verde e vermelho pela tendência (spec 0024)', () => {
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

  it('tem as classes de fundo de melhora (verde) e piora (vermelho) na paleta do app', () => {
    expect(css).toMatch(/\.btc-queue-cell\.btc-q-up\s*\{[^}]*rgba\(38,\s*166,\s*154,/);
    expect(css).toMatch(/\.btc-queue-cell\.btc-q-down\s*\{[^}]*rgba\(239,\s*83,\s*80,/);
  });

  it('usa texto claro sobre o fundo colorido para manter o contraste', () => {
    const block = css.slice(css.indexOf('Spec 0024'));
    expect(block).toMatch(/\.btc-queue-cell\.btc-q-up,\s*\.btc-queue-cell\.btc-q-down\s*\{[^}]*color:\s*#ffffff/);
  });

  it('aplica as classes no renderer a partir da função pura de tendência', () => {
    expect(renderer).toMatch(/import \{[^}]*btcVariationCellTrend[^}]*\} from '\.\.\/shared\/btc-variation-queue\.js'/);
    const body = renderer.slice(renderer.indexOf('function renderBtcVariationQueue'), renderer.indexOf('function render(): void'));
    expect(body).toContain('btcVariationCellTrend(queue, i)');
    expect(body).toContain("cell.classList.toggle('btc-q-up', trend === 'up')");
    expect(body).toContain("cell.classList.toggle('btc-q-down', trend === 'down')");
    expect(body).toContain('melhora em relação à anterior');
    expect(body).toContain('piora em relação à anterior');
  });
});

describe('label "BTCUSDT:" ao lado da fila (spec 0025)', () => {
  const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');

  it('mostra o label BTCUSDT: imediatamente à esquerda da fila, entre o tempo gráfico e o tempo do mercado', () => {
    const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));
    const tf = toolbar.indexOf('id="timeframe"');
    const group = toolbar.indexOf('class="btc-queue-group"');
    const label = toolbar.indexOf('id="btc-queue-label"');
    const queue = toolbar.indexOf('id="btc-variation-queue"');
    const weather = toolbar.indexOf('id="market-weather"');
    expect(group).toBeGreaterThan(tf);
    expect(label).toBeGreaterThan(group);
    expect(queue).toBeGreaterThan(label);
    expect(weather).toBeGreaterThan(queue);
    expect(toolbar.slice(label, queue)).toMatch(/^id="btc-queue-label"[^>]*>BTCUSDT:<\/span>\s*<div\s+$/);
    expect(toolbar.match(/id="btc-queue-label"/g)).toHaveLength(1);
  });

  it('mantém o id e as 10 células da fila intactos dentro do grupo', () => {
    const queue = html.indexOf('id="btc-variation-queue"');
    const block = html.slice(queue, html.indexOf('</div>', queue));
    expect(block.match(/class="btc-queue-cell"/g)).toHaveLength(10);
    expect(html.match(/id="btc-variation-queue"/g)).toHaveLength(1);
  });

  it('estiliza o grupo centralizado, com label e fila alinhados verticalmente e sem quebra de linha', () => {
    expect(css).toMatch(/\.btc-queue-group\s*\{[^}]*display:\s*flex[^}]*align-items:\s*center[^}]*white-space:\s*nowrap/);
    expect(css).toMatch(/\.btc-queue-group\s*\{[^}]*margin-left:\s*auto[^}]*margin-right:\s*auto/);
    expect(css).toMatch(/\.btc-queue-label\s*\{[^}]*color:\s*var\(--muted\)[^}]*white-space:\s*nowrap/);
    expect(css).not.toMatch(/\.btc-queue\s*\{[^}]*margin-(left|right):\s*auto/);
  });
});

describe('fila da variação do BTCUSDT: a primeira coluna preserva a tendência gravada (spec 0026)', () => {
  it('1ª atualização entra pela direita apagada (neutral), sem valor anterior', () => {
    const q = build(3.55);
    expect(q[9]).toEqual(e(3.55, 'neutral', null));
    expect(btcVariationCellTrend(q, 9)).toBe('neutral');
  });

  it('2ª atualização maior fica verde (up) e menor fica vermelha (down)', () => {
    expect(btcVariationCellTrend(build(3.55, 3.56), 9)).toBe('up');
    expect(btcVariationCellTrend(build(3.55, 3.5), 9)).toBe('down');
    // a 1ª continua apagada
    expect(btcVariationCellTrend(build(3.55, 3.56), 8)).toBe('neutral');
  });

  it('depois de 10 entradas, a 1ª atualização chega ao índice 0 ainda neutral', () => {
    const q = build(3.55, 3.56, 3.59, 3.6, 3.6, 3.59, 3.45, 3.44, 3.4, 3.41);
    expect(vals(q)[0]).toBe(3.55);
    expect(q[0]).toEqual(e(3.55, 'neutral', null));
    expect(btcVariationTrends(q)).toEqual(['neutral', 'up', 'up', 'up', 'neutral', 'down', 'down', 'down', 'down', 'up']);
  });

  it('na 11ª atualização a 1ª sai e a 2ª ocupa o índice 0 mantendo a cor up (bug da primeira coluna)', () => {
    let q = build(3.55, 3.56, 3.59, 3.6, 3.6, 3.59, 3.45, 3.44, 3.4, 3.41);
    q = enqueueBtcVariation(q, 3.39);
    expect(vals(q)).toEqual([3.56, 3.59, 3.6, 3.6, 3.59, 3.45, 3.44, 3.4, 3.41, 3.39]);
    expect(q[0]).toEqual(e(3.56, 'up', 3.55));
    expect(btcVariationCellTrend(q, 0)).toBe('up');
    expect(btcVariationTrends(q)).toEqual(['up', 'up', 'up', 'neutral', 'down', 'down', 'down', 'down', 'up', 'down']);
  });

  it('na 11ª atualização o índice 0 mantém a cor down quando a 2ª atualização foi uma piora', () => {
    let q = build(3.55, 3.5, 3.4, 3.3, 3.3, 3.2, 3.1, 3.0, 2.9, 2.8);
    q = enqueueBtcVariation(q, 2.7);
    expect(q[0]).toEqual(e(3.5, 'down', 3.55));
    expect(btcVariationCellTrend(q, 0)).toBe('down');
  });

  it('o índice 0 continua acompanhando a tendência gravada nas entradas seguintes', () => {
    let q = build(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
    q = enqueueBtcVariation(q, 11); // índice 0 = 2 (up)
    expect(btcVariationCellTrend(q, 0)).toBe('up');
    q = enqueueBtcVariation(q, 5); // índice 0 = 3 (up)
    expect(q[0]).toEqual(e(3, 'up', 2));
    expect(btcVariationCellTrend(q, 0)).toBe('up');
    q = enqueueBtcVariation(q, 5); // índice 0 = 4 (up); a nova entrada é igual à anterior: neutral
    expect(btcVariationCellTrend(q, 9)).toBe('neutral');
    q = enqueueBtcVariation(q, 1); // índice 0 = 5
    expect(q[0]).toEqual(e(5, 'up', 4));
  });

  it('valores negativos: melhora e piora são gravadas e preservadas no índice 0', () => {
    let q = build(-1.5, -1.2, -1.4, -1.4, -1.0, -2, -2.5, -2.1, -2.1, -2.0);
    expect(btcVariationTrends(q)).toEqual(['neutral', 'up', 'down', 'neutral', 'up', 'down', 'down', 'up', 'neutral', 'up']);
    q = enqueueBtcVariation(q, -2.2);
    expect(q[0]).toEqual(e(-1.2, 'up', -1.5));
    q = enqueueBtcVariation(q, -2.3);
    expect(q[0]).toEqual(e(-1.4, 'down', -1.2));
    expect(btcVariationCellTrend(q, 0)).toBe('down');
    q = enqueueBtcVariation(q, -2.3);
    expect(q[0]).toEqual(e(-1.4, 'neutral', -1.4));
  });

  it('valores iguais deixam o item apagado, inclusive quando ele chega ao índice 0', () => {
    let q = build(0.5, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3);
    q = enqueueBtcVariation(q, 1.4);
    expect(q[0]).toEqual(e(0.5, 'neutral', 0.5));
    expect(btcVariationCellTrend(q, 0)).toBe('neutral');
  });

  it('valores inválidos são ignorados e não corrompem a última atualização coletada', () => {
    let q = build(1, 1.5);
    for (const bad of [null, undefined, NaN, Infinity, -Infinity, '1.9', {}]) {
      q = enqueueBtcVariation(q, bad);
    }
    expect(vals(q).slice(8)).toEqual([1, 1.5]);
    q = enqueueBtcVariation(q, 1.2);
    // compara com 1.5 (última válida), e não com o valor inválido
    expect(q[9]).toEqual(e(1.2, 'down', 1.5));
  });

  it('atualização do BTCUSDT com erro não entra e a próxima compara com a última válida', () => {
    let st = feed(createBtcVariationQueueState(), [snap({ btc: 2 })]);
    st = feed(st, [snap({ btcStatus: 'error', lastCycleAt: 1000 })]);
    st = feed(st, [snap({ btc: NaN, lastCycleAt: 2000 })]);
    st = feed(st, [snap({ btc: 2.5, lastCycleAt: 3000 })]);
    expect(st.queue[8]).toEqual(e(2, 'neutral', null));
    expect(st.queue[9]).toEqual(e(2.5, 'up', 2));
  });

  it('o renderer usa o valor anterior gravado no item para o tooltip, inclusive na primeira coluna', () => {
    const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
    const body = renderer.slice(renderer.indexOf('function renderBtcVariationQueue'), renderer.indexOf('function render(): void'));
    expect(body).toContain('slot.previousValue');
    expect(body).toContain('btcVariationSlotValue(slot)');
    expect(body).not.toContain('queue[i - 1]');
  });
});
