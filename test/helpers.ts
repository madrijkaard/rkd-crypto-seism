import type { Candle } from '../app/candles/candle';

export const T15 = 15 * 60_000;
export const BASE = Date.UTC(2026, 11, 14, 0, 0, 0);

export function candle(index: number, over: Partial<Candle> = {}, step = T15): Candle {
  const openTime = BASE + index * step;
  return {
    openTime,
    closeTime: openTime + step - 1,
    open: 100 + index,
    high: 110 + index,
    low: 90 + index,
    close: 105 + index,
    isClosed: true,
    ...over,
  };
}

export function series(from: number, count: number): Candle[] {
  return Array.from({ length: count }, (_, i) => candle(from + i));
}
