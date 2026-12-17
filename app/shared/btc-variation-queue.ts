// Fila da variação do BTCUSDT (spec 0023; 15 posições na spec 0027; 12 posições na spec 0028; 14 posições na spec 0031; 15 posições desde a spec 0038): 15 posições fixas, o valor mais recente entra pela direita
// e empurra os anteriores para a esquerda; o mais antigo sai pela esquerda.
import type { MonitorSnapshot } from './monitor-types.js';
import { BTC_REFERENCE_SYMBOL } from './btc-relative.js';

/** Quantidade de posições da fila (1 linha x 15 colunas; spec 0038 aumentou de 14 para 15). */
export const BTC_VARIATION_QUEUE_SIZE = 15;

/** Paridade acompanhada pela fila. */
export const BTC_VARIATION_SYMBOL = BTC_REFERENCE_SYMBOL;

/** Tendência de uma célula em relação à última atualização coletada antes dela (specs 0024 e 0026). */
export type BtcVariationTrend = 'up' | 'down' | 'neutral';

/**
 * Item guardado em uma posição ocupada da fila (spec 0026).
 * A tendência é calculada e gravada no momento em que o item entra pela direita, comparando com a
 * última atualização coletada, e acompanha o item enquanto ele é empurrado para a esquerda.
 */
export interface BtcVariationEntry {
  /** Percentual da coluna "Variação" do BTCUSDT. */
  value: number;
  /** Tendência gravada na entrada: 'up' (melhora), 'down' (piora) ou 'neutral' (primeira atualização ou igual). */
  trend: BtcVariationTrend;
  /** Valor da última atualização coletada antes deste item, ou null se este foi o primeiro valor coletado. */
  previousValue: number | null;
}

/** Posição da fila: item com valor e tendência gravada, ou null quando a posição está vazia. */
export type BtcVariationSlot = BtcVariationEntry | null;

/** Valor numérico de uma posição, ou null quando ela está vazia ou inválida. */
export function btcVariationSlotValue(slot: BtcVariationSlot | undefined): number | null {
  return slot && typeof slot === 'object' && isValidBtcVariation(slot.value) ? slot.value : null;
}

/** Fila com as 15 posições vazias (null). Índice 0 = extremo esquerdo (mais antigo); índice 14 = extremo direito (mais recente). */
export function createBtcVariationQueue(): BtcVariationSlot[] {
  return Array.from({ length: BTC_VARIATION_QUEUE_SIZE }, () => null);
}

/** true quando o valor é um número finito e pode entrar na fila. */
export function isValidBtcVariation(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Compara o valor com a última atualização coletada e monta o item que entra na fila. */
export function createBtcVariationEntry(value: number, previousValue: number | null): BtcVariationEntry {
  const prev = isValidBtcVariation(previousValue) ? previousValue : null;
  let trend: BtcVariationTrend = 'neutral';
  if (prev !== null) {
    if (value > prev) trend = 'up';
    else if (value < prev) trend = 'down';
  }
  return { value, trend, previousValue: prev };
}

/** Copia um item válido, mantendo trend e previousValue; null para posição vazia ou inválida. */
function copyEntry(slot: unknown): BtcVariationSlot {
  if (!slot || typeof slot !== 'object') return null;
  const e = slot as Partial<BtcVariationEntry>;
  if (!isValidBtcVariation(e.value)) return null;
  const trend: BtcVariationTrend = e.trend === 'up' || e.trend === 'down' ? e.trend : 'neutral';
  const previousValue = isValidBtcVariation(e.previousValue) ? e.previousValue : null;
  return { value: e.value, trend, previousValue };
}

/**
 * Devolve uma nova fila com o valor colocado no extremo direito e os demais deslocados uma posição
 * para a esquerda. O valor que estava no extremo esquerdo sai da fila. Valor inválido (null, undefined,
 * NaN, infinito ou não numérico) é ignorado e a fila volta igual. Não altera a fila recebida.
 *
 * Spec 0026: o item que entra recebe a tendência comparando com a última atualização coletada
 * (o item que está no extremo direito antes da entrada). Os itens deslocados mantêm intactos o
 * trend e o previousValue gravados quando entraram, inclusive ao chegar ao índice 0.
 */
export function enqueueBtcVariation(queue: readonly BtcVariationSlot[], value: unknown): BtcVariationSlot[] {
  const base = normalizeQueue(queue);
  if (!isValidBtcVariation(value)) return base;
  const lastCollected = btcVariationSlotValue(base[BTC_VARIATION_QUEUE_SIZE - 1]);
  return [...base.slice(1), createBtcVariationEntry(value, lastCollected)];
}

/** Garante exatamente 15 posições, mesmo que a fila recebida tenha outro tamanho. */
function normalizeQueue(queue: readonly BtcVariationSlot[]): BtcVariationSlot[] {
  const out = createBtcVariationQueue();
  const tail = queue.slice(-BTC_VARIATION_QUEUE_SIZE);
  for (let i = 0; i < tail.length; i++) {
    const v = tail[tail.length - 1 - i];
    out[BTC_VARIATION_QUEUE_SIZE - 1 - i] = copyEntry(v);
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
    queue: isValidBtcVariation(value) ? enqueueBtcVariation(state.queue, value) : state.queue.map(copyEntry),
    lastUpdateKey: key,
  };
}

/**
 * Tendência gravada na própria posição index (spec 0026):
 * - 'up' (melhora): o item entrou com valor maior que a última atualização coletada antes dele;
 * - 'down' (piora): o item entrou com valor menor que a última atualização coletada antes dele;
 * - 'neutral': posição vazia, índice fora da fila, primeira atualização coletada ou valor igual ao anterior.
 * A tendência acompanha o item ao ser empurrado para a esquerda, inclusive no índice 0.
 */
export function btcVariationCellTrend(queue: readonly BtcVariationSlot[], index: number): BtcVariationTrend {
  if (!Number.isInteger(index) || index < 0 || index >= queue.length) return 'neutral';
  const slot = queue[index];
  if (btcVariationSlotValue(slot) === null || !slot) return 'neutral';
  return slot.trend === 'up' || slot.trend === 'down' ? slot.trend : 'neutral';
}

/** Tendência gravada em cada posição da fila, na mesma ordem. */
export function btcVariationTrends(queue: readonly BtcVariationSlot[]): BtcVariationTrend[] {
  return queue.map((_, i) => btcVariationCellTrend(queue, i));
}
