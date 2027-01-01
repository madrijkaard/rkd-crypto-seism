import type { Candle } from './candle';
import { nextOpenTime } from './candle';

export type WindowEventType = 'updated' | 'added' | 'removed' | 'ignored' | 'gap';

export interface WindowEvent {
  type: WindowEventType;
  candle: Candle;
  /** Candle mais antigo que saiu da janela (apenas em 'removed'). */
  removed?: Candle;
}

export interface ApplyResult {
  events: WindowEvent[];
  /** true quando foi detectado um buraco; a janela não foi alterada e a carga inicial deve ser refeita. */
  needsReload: boolean;
}

/**
 * Janela deslizante em memória: lista ordenada de candles, sem openTime repetido,
 * com no máximo `candleCount` itens.
 */
export class CandleWindow {
  private candles: Candle[] = [];

  constructor(readonly candleCount: number, readonly timeframe: string) {
    if (!Number.isInteger(candleCount) || candleCount <= 0) throw new Error('candleCount precisa ser um inteiro positivo');
  }

  get size(): number {
    return this.candles.length;
  }

  /** Cópia da lista, em ordem cronológica. */
  list(): Candle[] {
    return this.candles.map((c) => ({ ...c }));
  }

  /** Último candle da lista (o mais recente, normalmente ainda em formação). */
  current(): Candle | undefined {
    const last = this.candles[this.candles.length - 1];
    return last ? { ...last } : undefined;
  }

  /** Carga inicial: substitui a janela pelos candles recebidos (ordenados, únicos, no máximo candleCount). */
  loadInitial(candles: readonly Candle[]): void {
    const byTime = new Map<number, Candle>();
    for (const c of candles) byTime.set(c.openTime, { ...c });
    const sorted = [...byTime.values()].sort((a, b) => a.openTime - b.openTime);
    this.candles = sorted.slice(Math.max(0, sorted.length - this.candleCount));
  }

  /** Aplica os candles recebidos da atualização periódica, em ordem cronológica. */
  apply(received: readonly Candle[]): ApplyResult {
    const events: WindowEvent[] = [];
    const ordered = [...received].sort((a, b) => a.openTime - b.openTime);
    for (const candle of ordered) {
      const ev = this.applyOne(candle);
      events.push(...ev);
      if (ev.some((e) => e.type === 'gap')) return { events, needsReload: true };
    }
    return { events, needsReload: false };
  }

  private applyOne(candle: Candle): WindowEvent[] {
    if (this.candles.length === 0) {
      this.candles.push({ ...candle });
      return [{ type: 'added', candle: { ...candle } }];
    }
    const last = this.candles[this.candles.length - 1];

    if (candle.openTime === last.openTime) {
      this.candles[this.candles.length - 1] = mergeUpdate(last, candle);
      return [{ type: 'updated', candle: { ...this.candles[this.candles.length - 1] } }];
    }

    if (candle.openTime > last.openTime) {
      // Buraco: o novo candle está mais de um período à frente do último.
      if (candle.openTime > nextOpenTime(last.openTime, this.timeframe)) {
        return [{ type: 'gap', candle: { ...candle } }];
      }
      const events: WindowEvent[] = [];
      this.candles.push({ ...candle });
      events.push({ type: 'added', candle: { ...candle } });
      while (this.candles.length > this.candleCount) {
        const removed = this.candles.shift()!;
        events.push({ type: 'removed', candle: { ...candle }, removed });
      }
      return events;
    }

    // openTime menor que o último: candle mais antigo já conhecido.
    const idx = this.candles.findIndex((c) => c.openTime === candle.openTime);
    if (idx >= 0) {
      this.candles[idx] = mergeUpdate(this.candles[idx], candle);
      return [{ type: 'updated', candle: { ...this.candles[idx] } }];
    }
    return [{ type: 'ignored', candle: { ...candle } }];
  }
}

/** Substitui high, low, close, isClosed e os volumes (spec 0129); mantém openTime, closeTime e open originais. */
function mergeUpdate(existing: Candle, incoming: Candle): Candle {
  const next: Candle = {
    ...existing,
    high: incoming.high,
    low: incoming.low,
    close: incoming.close,
    isClosed: incoming.isClosed,
  };
  // Spec 0129: o volume recebido é o acumulado do candle; substitui, não soma.
  // Sem volumes válidos, remove os anteriores para não misturar preço novo com volume antigo.
  delete next.quoteVolume;
  delete next.takerBuyQuoteVolume;
  if (incoming.quoteVolume !== undefined && incoming.takerBuyQuoteVolume !== undefined) {
    next.quoteVolume = incoming.quoteVolume;
    next.takerBuyQuoteVolume = incoming.takerBuyQuoteVolume;
  }
  return next;
}
