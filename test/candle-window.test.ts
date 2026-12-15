import { describe, it, expect } from 'vitest';
import { CandleWindow } from '../app/candles/candle-window';
import { nextOpenTime } from '../app/candles/candle';
import { candle, series, BASE, T15 } from './helpers';

function invariants(w: CandleWindow) {
  const list = w.list();
  expect(list.length).toBeLessThanOrEqual(w.candleCount);
  for (let i = 1; i < list.length; i++) expect(list[i].openTime).toBeGreaterThan(list[i - 1].openTime);
}

describe('janela deslizante', () => {
  it('carga inicial mantém ordem, unicidade e no máximo candleCount', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial([...series(3, 4), ...series(0, 4)]); // fora de ordem e com repetidos
    expect(w.list().map((c) => c.openTime - BASE)).toEqual([2, 3, 4, 5, 6].map((i) => i * T15));
    invariants(w);
  });

  it('mesmo openTime: atualiza high, low, close e isClosed do último candle', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial([...series(0, 4), candle(4, { isClosed: false })]);
    const r = w.apply([candle(4, { high: 999, low: 1, close: 500, isClosed: false })]);
    expect(r.needsReload).toBe(false);
    expect(r.events.map((e) => e.type)).toEqual(['updated']);
    expect(w.current()).toMatchObject({ openTime: candle(4).openTime, open: candle(4).open, high: 999, low: 1, close: 500, isClosed: false });
    expect(w.size).toBe(5);
  });

  it('virada: o candle que fechou recebe os valores finais e o novo entra', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial([...series(0, 4), candle(4, { isClosed: false })]);
    w.apply([candle(4, { close: 123, isClosed: true }), candle(5, { isClosed: false })]);
    const list = w.list();
    expect(list).toHaveLength(5);
    expect(list[3]).toMatchObject({ openTime: candle(4).openTime, close: 123, isClosed: true });
    expect(list[4]).toMatchObject({ openTime: candle(5).openTime, isClosed: false });
  });

  it('rotação: novo candle entra no fim e o mais antigo sai, mantendo o tamanho', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial(series(0, 5));
    const r = w.apply([candle(5, { isClosed: false })]);
    const removed = r.events.find((e) => e.type === 'removed');
    expect(removed?.removed?.openTime).toBe(candle(0).openTime);
    expect(w.list().map((c) => c.openTime)).toEqual(series(1, 5).map((c) => c.openTime));
    invariants(w);
  });

  it('mantém sempre no máximo candleCount ao longo de muitas rotações (200)', () => {
    const w = new CandleWindow(200, '15m');
    w.loadInitial(series(0, 200));
    for (let i = 200; i < 260; i++) {
      w.apply([candle(i - 1, { isClosed: true }), candle(i, { isClosed: false })]);
      expect(w.size).toBe(200);
    }
    expect(w.list()[0].openTime).toBe(candle(60).openTime);
    expect(w.current()!.openTime).toBe(candle(259).openTime);
    invariants(w);
  });

  it('openTime menor: atualiza se estiver na lista, ignora se não estiver', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial(series(10, 5));
    const r1 = w.apply([candle(12, { close: 777 })]);
    expect(r1.events[0].type).toBe('updated');
    expect(w.list()[2].close).toBe(777);
    const r2 = w.apply([candle(3, { close: 1 })]);
    expect(r2.events[0].type).toBe('ignored');
    expect(w.size).toBe(5);
    invariants(w);
  });

  it('buraco: novo candle mais de um período à frente pede recarga e não altera a janela', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial(series(0, 5));
    const before = w.list();
    const r = w.apply([candle(6, { isClosed: true }), candle(7, { isClosed: false })]);
    expect(r.needsReload).toBe(true);
    expect(r.events.some((e) => e.type === 'gap')).toBe(true);
    expect(w.list()).toEqual(before);
  });

  it('exatamente um período à frente não é buraco', () => {
    const w = new CandleWindow(5, '15m');
    w.loadInitial(series(0, 5));
    expect(w.apply([candle(5)]).needsReload).toBe(false);
  });

  it('período mensal usa o calendário para o próximo candle', () => {
    const dec = Date.UTC(2026, 11, 1);
    const jan = Date.UTC(2027, 0, 1);
    const feb = Date.UTC(2027, 1, 1);
    expect(nextOpenTime(dec, '1M')).toBe(jan);
    const w = new CandleWindow(3, '1M');
    w.loadInitial([{ ...candle(0), openTime: dec }]);
    expect(w.apply([{ ...candle(0), openTime: jan }]).needsReload).toBe(false);
    expect(w.apply([{ ...candle(0), openTime: feb + 31 * 86_400_000 }]).needsReload).toBe(true);
  });
});
