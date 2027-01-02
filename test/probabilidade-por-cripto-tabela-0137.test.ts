import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import { CRYPTO_PANORAMA_INTERVALS_MS, KLINE_WEIGHT } from '../app/monitor/crypto-panorama-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import { CandleSourceError } from '../app/candles/candle-source';
import type { AppConfig } from '../app/config/app-config';
import type { Logger } from '../app/logging/logger';
import { btcPanoramaProbability, formatBtcPanoramaPct } from '../app/shared/btc-panorama-probability';
import { candle } from './helpers';

// Spec 0137: probabilidade de alta ou baixa por cripto na tabela principal.

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };
const step: Record<string, number> = { '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '4h': 14_400_000 };
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');

interface Call { symbol: string; timeframe: string; limit: number; at: number }

function setup(symbols: string[], options: { fail?: () => CandleSourceError | undefined; priceShift?: () => number } = {}) {
  const calls: Call[] = [];
  const config: AppConfig = {
    exchange: 'fake', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 40,
    symbols, symbol: symbols[0], pollIntervalSeconds: 10, dailyChangeTimeZone: '0', maxConcurrentRequests: 4,
  };
  const source = {
    exchange: 'fake',
    supportedTimeframes: () => ['15m', '30m', '1h', '4h'],
    maxCandlesPerRequest: () => 1000,
    async fetchLatest(symbol: string, timeframe: string, limit: number) {
      calls.push({ symbol, timeframe, limit, at: Date.now() });
      const err = symbol !== 'BTCUSDT' && timeframe !== '15m' ? options.fail?.() : undefined;
      if (err) throw err;
      const shift = options.priceShift?.() ?? 0;
      const first = Math.max(0, 40 - limit);
      return Array.from({ length: limit }, (_, j) => {
        const i = first + j;
        const base = 100 + 12 * Math.sin(i / 3);
        const close = base + 3 * Math.cos(i / 2) + shift;
        return candle(i, { open: base, close, high: Math.max(base, close) + 2, low: Math.min(base, close) - 2, isClosed: i < limit - 1 }, step[timeframe]);
      });
    },
    async fetchDailyCandle() {
      return { ...candle(0), open: 100, closeTime: Number.MAX_SAFE_INTEGER };
    },
    async listTradableSymbols() {
      return new Set([...symbols, 'BTCUSDT']);
    },
  } as CandleSource;
  const m = new ZoneMonitor({ config, source, logger: silent });
  return { m, calls };
}

const others = (calls: Call[]) => calls.filter((c) => c.symbol !== 'BTCUSDT' && c.timeframe !== '15m');

describe('spec 0137: agenda e limite de requisições', () => {
  it('carrega 30min, 1h e 4h das outras criptos e não busca o BTCUSDT por este monitor', async () => {
    vi.useFakeTimers();
    const { m, calls } = setup(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
    try {
      await m.start();
      m.startBtcPanorama();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      const initial = others(calls);
      expect(initial.map((c) => c.symbol + ' ' + c.timeframe).sort()).toEqual([
        'ETHUSDT 1h', 'ETHUSDT 30m', 'ETHUSDT 4h', 'SOLUSDT 1h', 'SOLUSDT 30m', 'SOLUSDT 4h',
      ]);
      expect(initial.every((c) => c.limit === 40)).toBe(true);
      const snap = m.getSnapshot();
      expect(Object.keys(snap.cryptoPanoramas ?? {}).sort()).toEqual(['ETHUSDT', 'SOLUSDT']);
      for (const symbol of ['ETHUSDT', 'SOLUSDT']) {
        const p = btcPanoramaProbability(snap.cryptoPanoramas![symbol]);
        expect(p.complete).toBe(true);
        expect(formatBtcPanoramaPct(p.upPct) + ' / ' + formatBtcPanoramaPct(p.downPct)).toMatch(/^(\d+%|—) \/ (\d+%|—)$/);
      }
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('mostra carregamento até os quatro tempos gráficos terem dados', async () => {
    vi.useFakeTimers();
    const { m } = setup(['BTCUSDT', 'ETHUSDT']);
    try {
      await m.start();
      const before = btcPanoramaProbability(m.getSnapshot().cryptoPanoramas?.ETHUSDT);
      expect(before.complete).toBe(false);
      expect(before.upPct).toBeUndefined();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      expect(btcPanoramaProbability(m.getSnapshot().cryptoPanoramas?.ETHUSDT).complete).toBe(true);
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('segue a agenda: 30min a cada 60 s, 1h a cada 5 min e 4h a cada 15 min, em lotes', async () => {
    vi.useFakeTimers();
    const symbols = ['BTCUSDT', ...Array.from({ length: 12 }, (_, i) => 'C' + i + 'USDT')];
    const { m, calls } = setup(symbols);
    try {
      await m.start();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(15 * 60_000);
      const updates = others(calls);
      const count = (tf: string) => updates.filter((c) => c.timeframe === tf).length;
      expect(count('30m')).toBe(12 * 15);
      expect(count('1h')).toBe(12 * 3);
      expect(count('4h')).toBe(12 * 1);
      expect(count('15m')).toBe(0);
      expect(updates.every((c) => c.limit === 2)).toBe(true);
      expect(CRYPTO_PANORAMA_INTERVALS_MS).toEqual({ '15m': 60_000, '30m': 60_000, '1h': 300_000, '4h': 900_000 });
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('mantém o orçamento de peso estimado abaixo do limite', () => {
    const n = 135;
    const perMinute = (intervalMs: number) => 60_000 / intervalMs;
    const main = 136 * perMinute(10_000) * KLINE_WEIGHT;
    const btc = 3 * perMinute(10_000) * KLINE_WEIGHT;
    const prices = 6 * 4;
    const schedule = n * KLINE_WEIGHT * (perMinute(60_000) + perMinute(300_000) + perMinute(900_000));
    const total = main + btc + prices + schedule;
    expect(schedule).toBeCloseTo(342, 5);
    expect(total).toBeCloseTo(2034, 5);
    expect(total).toBeLessThan(6000 * 0.5);
  });

  it('atualiza a cada ciclo a cripto com o modal aberto', async () => {
    vi.useFakeTimers();
    const { m, calls } = setup(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
    try {
      await m.start();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      m.setCryptoPanoramaOpen('ETHUSDT');
      await vi.advanceTimersByTimeAsync(0);
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(20_000);
      const eth = others(calls).filter((c) => c.symbol === 'ETHUSDT');
      expect(eth.map((c) => c.timeframe).sort()).toEqual(['1h', '1h', '30m', '30m', '4h', '4h']);
      expect(others(calls).filter((c) => c.symbol === 'SOLUSDT')).toHaveLength(0);
      m.setCryptoPanoramaOpen(undefined);
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(20_000);
      expect(others(calls).filter((c) => c.symbol === 'ETHUSDT')).toHaveLength(0);
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('antecipa a atualização quando o preço atual ultrapassa a máxima do tempo gráfico', async () => {
    vi.useFakeTimers();
    let shift = 0;
    const { m, calls } = setup(['BTCUSDT', 'ETHUSDT'], { priceShift: () => shift });
    try {
      await m.start();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(others(calls)).toHaveLength(0);
      shift = 500;
      await m.pollOnce();
      await vi.advanceTimersByTimeAsync(10_000);
      // O ciclo principal atualiza o preço de 15min; o ciclo seguinte do panorama antecipa os demais.
      await vi.advanceTimersByTimeAsync(10_000);
      const early = others(calls).filter((c) => c.symbol === 'ETHUSDT');
      const s = m.getSnapshot();
      expect(early.map((c) => c.timeframe).sort()).toEqual(['1h', '30m', '4h']);
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('recalcula o círculo branco com o preço mais recente da tabela', async () => {
    vi.useFakeTimers();
    let shift = 0;
    const { m } = setup(['BTCUSDT', 'ETHUSDT'], { priceShift: () => shift });
    try {
      await m.start();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      const before = m.getSnapshot().cryptoPanoramas!.ETHUSDT.columns.find((c) => c.timeframe === '4h')!.data!;
      shift = 4;
      await m.pollOnce();
      const snap = m.getSnapshot();
      const row = snap.rows.find((r) => r.symbol === 'ETHUSDT')!;
      const after = snap.cryptoPanoramas!.ETHUSDT.columns.find((c) => c.timeframe === '4h')!.data!;
      expect(after.price).toBe(row.price);
      expect(after.limits).toEqual(before.limits);
      expect(after.mostActiveZones).toEqual(before.mostActiveZones);
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('respeita a pausa após HTTP 429 e mantém os dados anteriores', async () => {
    vi.useFakeTimers();
    let limited = false;
    const { m, calls } = setup(['BTCUSDT', 'ETHUSDT'], {
      fail: () => (limited ? new CandleSourceError('rate_limit', 'limite', { status: 429, retryAfterSeconds: 30 }) : undefined),
    });
    try {
      await m.start();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      limited = true;
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(180_000);
      const during = others(calls).length;
      expect(during).toBeGreaterThan(0);
      expect(during).toBeLessThanOrEqual(3 * 2);
      const col = m.getSnapshot().cryptoPanoramas!.ETHUSDT.columns.find((c) => c.timeframe === '30m')!;
      expect(col.data).toBeDefined();
      expect(col.stale).toBe(true);
      expect(m.getSnapshot().pausedUntil).toBeGreaterThan(Date.now());
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });

  it('reaproveita o tempo gráfico selecionado e busca o 15min pela agenda', async () => {
    vi.useFakeTimers();
    const { m, calls } = setup(['BTCUSDT', 'ETHUSDT']);
    try {
      await m.start();
      m.startCryptoPanorama();
      await vi.advanceTimersByTimeAsync(0);
      await m.setTimeframe('1h');
      await vi.advanceTimersByTimeAsync(0);
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(60_000);
      const eth = calls.filter((c) => c.symbol === 'ETHUSDT');
      expect(eth.some((c) => c.timeframe === '15m')).toBe(true);
      expect(eth.filter((c) => c.timeframe === '1h').every((c) => c.limit === 2)).toBe(true);
      const oneHour = m.getSnapshot().cryptoPanoramas!.ETHUSDT.columns.find((c) => c.timeframe === '1h')!;
      expect(oneHour.status).toBe('ok');
      expect(oneHour.data).toBeDefined();
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });
});

describe('spec 0137: tabela e modal', () => {
  it('adiciona a coluna Probabilidade à direita de Detalhe, sem ordenação', () => {
    const html = read('static', 'index.html');
    const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));
    expect(head.indexOf('>Detalhe</th>')).toBeLessThan(head.indexOf('Probabilidade</th>'));
    expect(head).toContain('<th class="center" title="Probabilidade de alta (azul), indecisão (cinza) e probabilidade de baixa (laranja) da cripto nos tempos gráficos 15min, 30min, 1h e 4h">Probabilidade</th>');
    expect(head).not.toMatch(/data-key="probability"/);
    // Spec 0138: a tabela voltou ao layout automático, sem o colgroup da spec 0137.
    expect(html).not.toContain('<col class="col-index-width" />');
    expect(html).not.toContain('<col span="12" />');
  });

  it('usa largura conforme o conteúdo e espaçamento uniforme de 6 px (spec 0138)', () => {
    const css = read('static', 'styles.css');
    expect(css).toContain('table-layout: auto; min-width: 0; --table-pad-x: 6px;');
    expect(css).not.toContain('min-width: 1500px');
    expect(css).not.toContain('col.col-index-width');
    expect(css).toContain('td { padding: 6px var(--table-pad-x);');
    expect(css).toContain('.row-probability');
  });

  it('mostra — na linha do BTCUSDT e um botão nas demais, abrindo o modal da cripto', () => {
    const renderer = read('app', 'renderer', 'renderer.ts');
    expect(renderer).toContain("if (row.symbol === 'BTCUSDT')");
    expect(renderer).toContain("td.replaceChildren(document.createTextNode('—'));");
    expect(renderer).toContain("button.className = 'row-probability';");
    expect(renderer).toContain('openBtcPanorama(symbol, button);');
    expect(renderer).toContain("panoramaSymbol === 'BTCUSDT' ? snapshot?.btcPanorama : snapshot?.cryptoPanoramas?.[panoramaSymbol]");
    expect(renderer).toContain('btcPanoramaMeta(panorama?.updatedAt, panoramaSymbol)');
    expect(renderer).toContain("'Não foi possível carregar o panorama de ' + panoramaSymbol");
    expect(read('app', 'main', 'electron-main.ts')).toContain('m.startCryptoPanorama();');
    expect(read('app', 'main', 'preload.ts')).toContain('setCryptoPanoramaOpen');
  });
});
