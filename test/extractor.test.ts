import { describe, it, expect, vi } from 'vitest';
import { Extractor } from '../app/extraction/extractor';
import type { CandleSource } from '../app/candles/candle-source';
import { CandleSourceError } from '../app/candles/candle-source';
import type { Candle } from '../app/candles/candle';
import type { Logger } from '../app/logging/logger';
import { candle, series } from './helpers';

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };
const config = { exchange: 'fake', timeframe: '15m', timeframes: ['15m'], candleCount: 5, symbols: ['BTCUSDT'], symbol: 'BTCUSDT', pollIntervalSeconds: 10, dailyChangeTimeZone: '0', maxConcurrentRequests: 8 };

class FakeSource implements CandleSource {
  readonly exchange = 'fake';
  calls: { limit: number }[] = [];
  constructor(public handler: (limit: number, n: number, signal?: AbortSignal) => Promise<Candle[]>) {}
  supportedTimeframes() { return ['15m']; }
  maxCandlesPerRequest() { return 1000; }
  fetchLatest(_s: string, _t: string, limit: number, signal?: AbortSignal) {
    this.calls.push({ limit });
    return this.handler(limit, this.calls.length, signal);
  }
}

describe('Extractor', () => {
  it('carga inicial com candleCount, depois polling com limit=2 e rotação', async () => {
    const src = new FakeSource(async (limit, n) => {
      if (n === 1) return series(0, 5);
      if (n === 2) return [candle(4, { close: 50, isClosed: false })];
      return [candle(4, { isClosed: true }), candle(5, { isClosed: false })];
    });
    const ex = new Extractor({ config, source: src, logger: silent });
    await ex.start();
    expect(src.calls[0].limit).toBe(5);
    expect(ex.window.size).toBe(5);
    expect(ex.getStatus().loadedAt).toBeTypeOf('number');
    await ex.tick();
    expect(src.calls[1].limit).toBe(2);
    expect(ex.window.current()!.close).toBe(50);
    await ex.tick();
    expect(ex.window.list()[0].openTime).toBe(candle(1).openTime);
    expect(ex.window.current()!.openTime).toBe(candle(5).openTime);
    ex.stop();
  });

  it('erro na carga inicial: tenta de novo no próximo ciclo, sem polling incremental antes', async () => {
    const src = new FakeSource(async (limit, n) => {
      if (n === 1) throw new CandleSourceError('network', 'sem rede');
      return series(0, limit);
    });
    const ex = new Extractor({ config, source: src, logger: silent });
    await ex.start();
    expect(ex.isInitialLoaded()).toBe(false);
    expect(ex.getStatus().state).toBe('error');
    await ex.tick();
    expect(src.calls.map((c) => c.limit)).toEqual([5, 5]);
    expect(ex.isInitialLoaded()).toBe(true);
    ex.stop();
  });

  it('erro no polling mantém a sessão', async () => {
    const src = new FakeSource(async (_l, n) => {
      if (n === 1) return series(0, 5);
      throw new CandleSourceError('rate_limit', 'HTTP 429');
    });
    const ex = new Extractor({ config, source: src, logger: silent });
    await ex.start();
    const before = ex.window.list();
    await ex.tick();
    expect(ex.window.list()).toEqual(before);
    expect(ex.getStatus().lastError).toContain('429');
    ex.stop();
  });

  it('buraco refaz a carga inicial completa', async () => {
    const src = new FakeSource(async (limit, n) => {
      if (n === 1) return series(0, 5);
      if (n === 2) return [candle(8), candle(9, { isClosed: false })];
      return series(5, 5);
    });
    const ex = new Extractor({ config, source: src, logger: silent });
    await ex.start();
    await ex.tick();
    expect(src.calls.map((c) => c.limit)).toEqual([5, 2, 5]);
    expect(ex.window.list().map((c) => c.openTime)).toEqual(series(5, 5).map((c) => c.openTime));
    ex.stop();
  });

  it('não sobrepõe buscas', async () => {
    let release!: () => void;
    const src = new FakeSource(async (_l, n) => {
      if (n === 1) return series(0, 5);
      await new Promise<void>((r) => (release = r));
      return [candle(4)];
    });
    const ex = new Extractor({ config, source: src, logger: silent });
    await ex.start();
    const slow = ex.tick();
    await ex.tick();
    expect(src.calls).toHaveLength(2);
    release();
    await slow;
    ex.stop();
  });

  it('stop cancela requisição em andamento e para o temporizador', async () => {
    vi.useFakeTimers();
    let aborted = false;
    const src = new FakeSource((_l, n, signal) => new Promise((_res, rej) => {
      signal?.addEventListener('abort', () => { aborted = true; rej(new CandleSourceError('aborted', 'cancelada')); });
    }));
    const ex = new Extractor({ config, source: src, logger: silent });
    const starting = ex.start();
    await Promise.resolve();
    ex.stop();
    await starting;
    expect(aborted).toBe(true);
    expect(ex.getStatus().state).toBe('stopped');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(src.calls).toHaveLength(1);
    vi.useRealTimers();
  });
});
