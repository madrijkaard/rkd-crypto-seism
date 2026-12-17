// Fila da variação do BTCUSDT (spec 0023): 10 posições fixas, o valor mais recente entra pela direita
// e empurra os anteriores para a esquerda; o mais antigo sai pela esquerda.
import type { MonitorSnapshot } from './monitor-types.js';
import { BTC_REFERENCE_SYMBOL } from './btc-relative.js';

/** Quantidade de posições da fila (1 linha x 10 colunas). */
export const BTC_VARIATION_QUEUE_SIZE = 10;

/** Paridade acompanhada pela fila. */
export const BTC_VARIATION_SYMBOL = BTC_REFERENCE_SYMBOL;

/** Valor de uma posição: percentual da coluna "Variação" ou null quando a posição está vazia. */
export type BtcVariationSlot = number | null;

/** Fila com as 10 posições vazias (null). Índice 0 = extremo esquerdo (mais antigo); índice 9 = extremo direito (mais recente). */
export function createBtcVariationQueue(): BtcVariationSlot[] {
  return Array.from({ length: BTC_VARIATION_QUEUE_SIZE }, () => null);
}

/** true quando o valor é um número finito e pode entrar na fila. */
export function isValidBtcVariation(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Devolve uma nova fila com o valor colocado no extremo direito e os demais deslocados uma posição
 * para a esquerda. O valor que estava no extremo esquerdo sai da fila. Valor inválido (null, undefined,
 * NaN, infinito ou não numérico) é ignorado e a fila volta igual. Não altera a fila recebida.
 */
export function enqueueBtcVariation(queue: readonly BtcVariationSlot[], value: unknown): BtcVariationSlot[] {
  const base = normalizeQueue(queue);
  if (!isValidBtcVariation(value)) return base;
  return [...base.slice(1), value];
}

/** Garante exatamente 10 posições, mesmo que a fila recebida tenha outro tamanho. */
function normalizeQueue(queue: readonly BtcVariationSlot[]): BtcVariationSlot[] {
  const out = createBtcVariationQueue();
  const tail = queue.slice(-BTC_VARIATION_QUEUE_SIZE);
  for (let i = 0; i < tail.length; i++) {
    const v = tail[tail.length - 1 - i];
    out[BTC_VARIATION_QUEUE_SIZE - 1 - i] = isValidBtcVariation(v) ? v : null;
  }
  return out;
}

/**
 * Estado da fila com a chave da última atualização do BTCUSDT já registrada,
 * para não registrar duas vezes o mesmo carregamento.
 */
export interface BtcVariationQueueState {
  queue: BtcVariationSlot[];
  /** Chave da última atualização registrada: "<tempo gráfico>|carga" ou "<tempo gráfico>|<lastCycleAt>". */
  lastUpdateKey: string | undefined;
}

export function createBtcVariationQueueState(): BtcVariationQueueState {
  return { queue: createBtcVariationQueue(), lastUpdateKey: undefined };
}

/**
 * Chave da atualização do BTCUSDT representada por um snapshot, ou undefined se o snapshot não
 * representa uma atualização concluída.
 * - Durante a carga (loading = true) chegam snapshots parciais de progresso: não contam (undefined).
 * - O fim de uma carga (inicial ou troca de tempo gráfico) tem lastCycleAt undefined: chave "<tf>|carga".
 * - Cada ciclo periódico concluído muda lastCycleAt: chave "<tf>|<lastCycleAt>".
 * - Snapshots repetidos do mesmo estado (getSnapshot + envio, pausa por limite, etc.) têm a mesma chave.
 */
export function btcVariationUpdateKey(snap: Pick<MonitorSnapshot, 'loading' | 'timeframe' | 'lastCycleAt'>): string | undefined {
  if (snap.loading) return undefined;
  return snap.timeframe + '|' + (snap.lastCycleAt === undefined ? 'carga' : String(snap.lastCycleAt));
}

/**
 * Recebe um snapshot e devolve o novo estado da fila.
 * Só acrescenta uma entrada quando o snapshot representa uma nova atualização concluída do BTCUSDT
 * e a linha do BTCUSDT está ok com uma variação finita. Não altera o estado recebido.
 */
export function applySnapshotToBtcVariationQueue(state: BtcVariationQueueState, snap: MonitorSnapshot): BtcVariationQueueState {
  const key = btcVariationUpdateKey(snap);
  if (key === undefined || key === state.lastUpdateKey) return state;
  const row = snap.rows.find((r) => r.symbol === BTC_VARIATION_SYMBOL);
  const value = row && row.status === 'ok' ? row.dailyChangePct : undefined;
  // BTCUSDT sem valor nesta atualização (erro/indisponível): não entra nada, mas a atualização fica
  // registrada para não ser contada de novo por um snapshot repetido.
  return {
    queue: isValidBtcVariation(value) ? enqueueBtcVariation(state.queue, value) : [...state.queue],
    lastUpdateKey: key,
  };
}

/** Tendência de uma célula em relação à célula imediatamente à esquerda (leitura anterior) (spec 0024). */
export type BtcVariationTrend = 'up' | 'down' | 'neutral';

/**
 * Compara a célula index com a célula imediatamente à esquerda (index - 1):
 * - 'up' (melhora): as duas têm valor e a atual é maior que a anterior (ex.: -1,50% -> -1,20%);
 * - 'down' (piora): as duas têm valor e a atual é menor que a anterior;
 * - 'neutral': índice 0 (sem anterior), célula atual vazia, anterior vazia ou valores iguais.
 */
export function btcVariationCellTrend(queue: readonly BtcVariationSlot[], index: number): BtcVariationTrend {
  if (!Number.isInteger(index) || index <= 0 || index >= queue.length) return 'neutral';
  const curr = queue[index];
  const prev = queue[index - 1];
  if (!isValidBtcVariation(curr) || !isValidBtcVariation(prev)) return 'neutral';
  if (curr > prev) return 'up';
  if (curr < prev) return 'down';
  return 'neutral';
}

/** Tendência de cada posição da fila, na mesma ordem (índice 0 é sempre 'neutral'). */
export function btcVariationTrends(queue: readonly BtcVariationSlot[]): BtcVariationTrend[] {
  return queue.map((_, i) => btcVariationCellTrend(queue, i));
}
