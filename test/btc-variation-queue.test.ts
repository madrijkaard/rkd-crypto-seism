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
    expect(q[9]).toBe(1.23);
    expect(q.slice(0, 9).every((v) => v === null)).toBe(true);
  });

  it('empurra os valores anteriores uma posição para a esquerda', () => {
    let q: BtcVariationSlot[] = createBtcVariationQueue();
    q = enqueueBtcVariation(q, 1);
    q = enqueueBtcVariation(q, 2);
    q = enqueueBtcVariation(q, -3);
    expect(q).toEqual([null, null, null, null, null, null, null, 1, 2, -3]);
  });

  it('preenche as 10 casas depois de 10 entradas', () => {
    let q: BtcVariationSlot[] = createBtcVariationQueue();
    for (let i = 1; i <= 10; i++) q = enqueueBtcVariation(q, i);
    expect(q).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('na 11ª entrada descarta o mais antigo (extremo esquerdo)', () => {
    let q: BtcVariationSlot[] = createBtcVariationQueue();
    for (let i = 1; i <= 11; i++) q = enqueueBtcVariation(q, i);
    expect(q).toHaveLength(10);
    expect(q).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    q = enqueueBtcVariation(q, 12);
    expect(q).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('aceita zero e valores negativos', () => {
    let q = enqueueBtcVariation(createBtcVariationQueue(), 0);
    q = enqueueBtcVariation(q, -0.5);
    expect(q[8]).toBe(0);
    expect(q[9]).toBe(-0.5);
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
    expect(st.queue[9]).toBe(0.8);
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
    expect(st.queue.slice(7)).toEqual([0.1, 0.2, 0.3]);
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
    expect(st.queue.slice(5)).toEqual([0.1, 0.2, 0.5, 0.6, 0.7]);
  });

  it('não entra nada quando o BTCUSDT não está ok ou não tem variação válida, sem repetir depois', () => {
    let st = feed(createBtcVariationQueueState(), [snap({ btc: 0.1 })]);
    st = feed(st, [snap({ btcStatus: 'error', lastCycleAt: 1000 }), snap({ btcStatus: 'error', lastCycleAt: 1000 })]);
    st = feed(st, [snap({ btc: NaN, lastCycleAt: 2000 })]);
    st = feed(st, [snap({ noBtc: true, lastCycleAt: 3000 })]);
    expect(st.queue.filter((v) => v !== null)).toEqual([0.1]);
    st = feed(st, [snap({ btc: 0.4, lastCycleAt: 4000 })]);
    expect(st.queue.slice(8)).toEqual([0.1, 0.4]);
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

describe('fila da variação do BTCUSDT: tendência em relação à célula imediatamente atrás (spec 0024)', () => {
  function q(...vals: BtcVariationSlot[]): BtcVariationSlot[] {
    const out = createBtcVariationQueue();
    vals.forEach((v, k) => { out[BTC_VARIATION_QUEUE_SIZE - vals.length + k] = v; });
    return out;
  }

  it('célula vazia é neutra', () => {
    expect(btcVariationCellTrend(createBtcVariationQueue(), 9)).toBe('neutral');
    expect(btcVariationCellTrend(q(1, null), 9)).toBe('neutral');
    expect(btcVariationTrends(createBtcVariationQueue())).toEqual(Array(10).fill('neutral'));
  });

  it('primeira célula preenchida sem anterior (índice 0 ou anterior vazia) é neutra', () => {
    expect(btcVariationCellTrend([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0)).toBe('neutral');
    const first = q(0.5);
    expect(btcVariationCellTrend(first, 9)).toBe('neutral');
    expect(btcVariationCellTrend(first, 8)).toBe('neutral');
    expect(btcVariationCellTrend(first, -1)).toBe('neutral');
    expect(btcVariationCellTrend(first, 10)).toBe('neutral');
  });

  it('atual > anterior é melhora (up), inclusive negativos melhorando e cruzando zero', () => {
    expect(btcVariationCellTrend(q(1.2, 1.5), 9)).toBe('up');
    expect(btcVariationCellTrend(q(-1.5, -1.2), 9)).toBe('up');
    expect(btcVariationCellTrend(q(-0.2, 0.1), 9)).toBe('up');
    expect(btcVariationCellTrend(q(-0.3, 0), 9)).toBe('up');
  });

  it('atual < anterior é piora (down), inclusive positivos piorando, negativos piorando e cruzando zero', () => {
    expect(btcVariationCellTrend(q(1.5, 1.2), 9)).toBe('down');
    expect(btcVariationCellTrend(q(-1.2, -1.5), 9)).toBe('down');
    expect(btcVariationCellTrend(q(0.1, -0.2), 9)).toBe('down');
    expect(btcVariationCellTrend(q(0, -0.3), 9)).toBe('down');
  });

  it('atual === anterior é neutra', () => {
    expect(btcVariationCellTrend(q(0.7, 0.7), 9)).toBe('neutral');
    expect(btcVariationCellTrend(q(-0.7, -0.7), 9)).toBe('neutral');
    expect(btcVariationCellTrend(q(0, 0), 9)).toBe('neutral');
  });

  it('classifica a fila inteira, com o índice 0 sempre neutro', () => {
    const full: BtcVariationSlot[] = [1, 2, 1.5, 1.5, -0.2, -1, -0.5, 0.3, 0.1, 0.1];
    expect(btcVariationTrends(full)).toEqual(['neutral', 'up', 'down', 'neutral', 'down', 'down', 'up', 'up', 'down', 'neutral']);
    const partial = q(-1, -0.5, -0.5);
    expect(btcVariationTrends(partial)).toEqual(['neutral', 'neutral', 'neutral', 'neutral', 'neutral', 'neutral', 'neutral', 'neutral', 'up', 'neutral']);
  });

  it('não altera a fila recebida', () => {
    const full: BtcVariationSlot[] = [1, 2, 1.5, 1.5, -0.2, -1, -0.5, 0.3, 0.1, 0.1];
    btcVariationTrends(full);
    expect(full).toEqual([1, 2, 1.5, 1.5, -0.2, -1, -0.5, 0.3, 0.1, 0.1]);
  });

  it('acompanha a fila depois de novas entradas', () => {
    let queue = createBtcVariationQueue();
    queue = enqueueBtcVariation(queue, -1.5);
    queue = enqueueBtcVariation(queue, -1.2);
    queue = enqueueBtcVariation(queue, -1.4);
    expect(btcVariationTrends(queue).slice(7)).toEqual(['neutral', 'up', 'down']);
    queue = enqueueBtcVariation(queue, -1.4);
    expect(btcVariationTrends(queue).slice(7)).toEqual(['up', 'down', 'neutral']);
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
