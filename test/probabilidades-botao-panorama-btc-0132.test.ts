import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  BTC_PANORAMA_COLUMNS,
  type BtcPanoramaColumn,
  type BtcPanoramaSnapshot,
} from '../app/shared/btc-panorama';
import {
  btcPanoramaColumnProbability,
  btcPanoramaProbability,
  btcPanoramaProbabilityTooltip,
  formatBtcPanoramaPct,
} from '../app/shared/btc-panorama-probability';
import { ZoneMonitor } from '../app/monitor/zone-monitor';
import type { CandleSource } from '../app/candles/candle-source';
import type { AppConfig } from '../app/config/app-config';
import type { Logger } from '../app/logging/logger';
import { candle } from './helpers';

// Spec 0132: probabilidades de alta e de baixa no botão do panorama do BTCUSDT.

type Layout = [number, number[], number[]];

function col(layout: Layout, index = 0, extra: Partial<BtcPanoramaColumn> = {}): BtcPanoramaColumn {
  const [zone, most, least] = layout;
  return {
    ...BTC_PANORAMA_COLUMNS[index],
    status: 'ok',
    data: {
      price: 100,
      zone,
      limits: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      zoneActivity: [0, 0, 0, 0, 0, 0, 0, 0],
      mostActiveZones: most,
      leastActiveZones: least,
    },
    ...extra,
  };
}

function snap(layouts: Layout[]): BtcPanoramaSnapshot {
  return { columns: layouts.map((l, i) => col(l, i)) };
}

function score(l: Layout): [number, number] {
  const p = btcPanoramaColumnProbability(col(l));
  return [p.up, p.down];
}

function shown(s: BtcPanoramaSnapshot | undefined): string {
  const p = btcPanoramaProbability(s);
  return formatBtcPanoramaPct(p.upPct) + ' / ' + formatBtcPanoramaPct(p.downPct);
}

// Espelho vertical: Z1 <-> Z8, Z2 <-> Z7 etc.
function mirror([w, blue, orange]: Layout): Layout {
  return [9 - w, blue.map((z) => 9 - z), orange.map((z) => 9 - z)];
}

const image: Layout[] = [
  [4, [7, 3, 2], [6, 1]],
  [4, [4, 3, 2], [6, 5]],
  [5, [5, 4, 3], [2, 1]],
  [4, [4, 3, 2], [7, 1]],
];

describe('spec 0132: cálculo das probabilidades', () => {
  it('reproduz o exemplo da imagem com a pontuação da spec 0135: 50% de alta e 0% de baixa, desde a spec 0144', () => {
    const p = btcPanoramaProbability(snap(image));
    expect(p.columns.map((c) => [c.label, c.up, c.down, c.reason])).toEqual([
      ['15min', 10, 0, 'up'],
      ['30min', 20, 0, 'up'],
      ['1h', 0, 0, 'divergence'],
      ['4h', 20, 0, 'up'],
    ]);
    expect(p.columns[0].rules).toEqual([2]);
    expect(p.columns[1].rules).toEqual([2, 3]);
    expect([p.upPct, p.downPct, p.complete]).toEqual([50, 0, true]);
    expect(shown(snap(image))).toBe('50% / 0%');
  });

  it('mostra na dica o resultado da imagem', () => {
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(snap(image)))).toBe([
      'Probabilidade de Alta ou Baixa',
      'Probabilidade de alta: 50% · Indecisão: 50% · Probabilidade de baixa: 0%',
      '15min: alta +10% (azul à frente)',
      '30min: alta +20%',
      '1h: sem pontuação (divergência: nenhum círculo laranja confirma o sentido)',
      '4h: alta +20%',
      'Cada tempo gráfico vale +15%, ou +10% quando há um círculo azul à frente no sentido indicado, ou +20% com 3 zonas mais ativas vizinhas e o preço atual na extremidade ou imediatamente fora delas. Máximo: 80%. Indecisão é o que falta para 100%: 100% − alta − baixa.',
      'Clique para abrir',
    ].join('\n'));
  });

  it('aplica as regras 4 e 5, espelhos das regras de alta', () => {
    const p = btcPanoramaProbability(snap(image.map(mirror)));
    expect(p.columns.map((c) => [c.up, c.down, c.rules])).toEqual([
      [0, 10, [4]],
      [0, 20, [4, 5]],
      [0, 0, []],
      [0, 20, [4, 5]],
    ]);
    expect([p.upPct, p.downPct]).toEqual([0, 50]);
    expect(btcPanoramaProbabilityTooltip(p)).toContain('15min: baixa +10% (azul à frente)');
  });

  it('soma alta e baixa independentemente, com pontuações de +10% e de +15%', () => {
    const up = image[0];
    const down = mirror(image[0]);
    const none: Layout = [4, [1, 3, 7], [2, 8]];
    expect(shown(snap([none, none, none, none]))).toBe('0% / 0%');
    expect(shown(snap([up, down, none, none]))).toBe('10% / 10%');
    expect(shown(snap([up, up, down, down]))).toBe('20% / 20%');
    expect(shown(snap([up, up, up, down]))).toBe('30% / 10%');
    expect(shown(snap([up, up, up, up]))).toBe('40% / 0%');
    expect(shown(snap([down, down, down, down]))).toBe('0% / 40%');
    const free: Layout = [4, [4, 3, 1], [8, 7]];
    expect(shown(snap([free, free, free, free]))).toBe('60% / 0%');
    expect(shown(snap([free, free, free, free].map(mirror)))).toBe('0% / 60%');
  });

  it('localiza as colunas pelo tempo gráfico, sem depender da ordem recebida', () => {
    const s = snap(image);
    s.columns.reverse();
    const p = btcPanoramaProbability(s);
    expect(p.columns.map((c) => c.timeframe)).toEqual(['15m', '30m', '1h', '4h']);
    expect(shown(s)).toBe('50% / 0%');
  });

  it('não pontua par azul distante do branco nas regras 2 e 4', () => {
    const distant: Layout = [6, [3, 1, 2], [8, 4]];
    expect(btcPanoramaColumnProbability(col(distant))).toEqual({ up: 0, down: 0, rules: [], reason: 'distant' });
    expect(btcPanoramaColumnProbability(col(mirror(distant)))).toEqual({ up: 0, down: 0, rules: [], reason: 'distant' });
  });

  it('conta o laranja na mesma zona do branco nas regras 2 e 4', () => {
    const same: Layout = [5, [3, 4, 8], [5, 1]];
    expect(btcPanoramaColumnProbability(col(same))).toMatchObject({ up: 10, down: 0, rules: [2], blueAhead: true });
    expect(btcPanoramaColumnProbability(col(mirror(same)))).toMatchObject({ up: 0, down: 10, rules: [4], blueAhead: true });
  });

  it('não pontua o cenário de batalha com laranjas acima e abaixo (spec 0147)', () => {
    const conflict: Layout = [4, [3, 4, 5], [2, 7]];
    expect(btcPanoramaColumnProbability(col(conflict))).toEqual({ up: 0, down: 0, rules: [], reason: 'battle' });
    const s = snap([conflict, image[0], image[0], image[0]]);
    expect(shown(s)).toBe('30% / 0%');
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(s))).toContain('15min: sem pontuação (cenário de batalha: preço no azul do meio)');
  });

  it('com o branco no meio de três azuis consecutivos, não pontua em nenhum sentido (spec 0147)', () => {
    expect(score([4, [3, 4, 5], [7, 8]])).toEqual([0, 0]);
    expect(score([4, [3, 4, 5], [1, 2]])).toEqual([0, 0]);
  });

  it('trata o branco em Z8 e Z1', () => {
    // Em Z8 não há laranja acima; um laranja na mesma Z8 confirma somente a regra 2.
    expect(score([8, [8, 7, 1], [6, 2]])).toEqual([0, 0]);
    expect(score([8, [6, 7, 1], [8, 2]])).toEqual([15, 0]);
    expect(score([8, [6, 7, 8], [2, 3]])).toEqual([0, 0]);
    expect(score([7, [8, 7, 1], [6, 2]])).toEqual([0, 10]);
    expect(score([1, [2, 3, 8], [1, 7]])).toEqual([0, 15]);
    expect(score([1, [1, 2, 8], [6, 7]])).toEqual([0, 0]);
    expect(score([2, [1, 2, 8], [6, 7]])).toEqual([10, 0]);
    // Alta em Z8: impossível ter laranja acima; baixa é impossível porque não há azul acima.
    expect(score([8, [7, 8, 6], [5, 4]])).toEqual([0, 0]);
  });

  it('não pontua quando o branco está numa zona azul isolada de outro par vizinho', () => {
    expect(score([6, [2, 3, 6], [8, 1]])).toEqual([0, 0]);
    expect(score([6, [2, 3, 6], [5, 1]])).toEqual([0, 0]);
    expect(score([3, [3, 6, 7], [1, 8]])).toEqual([0, 0]);
    expect(score([3, [3, 6, 7], [4, 8]])).toEqual([0, 0]);
  });

  it('exige que o segundo azul esteja imediatamente acima ou abaixo do branco numa zona azul', () => {
    // Branco em Z5 azul, sem nenhum par azul vizinho.
    expect(btcPanoramaColumnProbability(col([5, [5, 3, 1], [8, 7]])).reason).toBe('inconclusive');
    // Branco em Z3, na base do par Z3-Z4: laranja acima não confirma baixa.
    expect(score([3, [3, 4, 8], [6, 7]])).toEqual([0, 0]);
    expect(score([3, [3, 4, 8], [1, 7]])).toEqual([0, 15]);
  });

  it('não pontua sem dois azuis vizinhos e não considera Z8 e Z1 vizinhos', () => {
    for (const l of [[4, [1, 4, 8], [2, 7]], [5, [1, 8, 3], [2, 7]], [8, [1, 8, 4], [2, 3]]] as Layout[]) {
      expect(btcPanoramaColumnProbability(col(l))).toEqual({ up: 0, down: 0, rules: [], reason: 'inconclusive' });
    }
  });

  it('classifica como afastamento o branco distante do par azul, com ou sem laranja confirmando', () => {
    expect(btcPanoramaColumnProbability(col([6, [2, 3, 8], [5, 1]]))).toEqual({
      up: 0, down: 0, rules: [], reason: 'distant',
    });
    expect(btcPanoramaColumnProbability(col([6, [2, 3, 8], [1, 7]]))).toEqual({
      up: 0, down: 0, rules: [], reason: 'distant',
    });
  });

  it('preço fora das zonas vale zero e não impede a exibição dos percentuais', () => {
    const s = snap([[-1, [1, 2, 3], [7, 8]], image[0], image[0], image[0]]);
    const p = btcPanoramaProbability(s);
    expect(p.columns[0].reason).toBe('outside');
    expect(shown(s)).toBe('30% / 0%');
    expect(btcPanoramaProbabilityTooltip(p)).toContain('15min: sem pontuação (preço fora das zonas)');
  });

  it('classifica como batalha somente o branco no meio de três azuis consecutivos', () => {
    const zs = [1, 2, 3, 4, 5, 6, 7, 8];
    let battles = 0;
    for (const a of zs) for (const b of zs) for (const c of zs) {
      if (!(a < b && b < c)) continue;
      for (const o1 of zs) for (const o2 of zs) {
        if (!(o1 < o2) || [a, b, c].includes(o1) || [a, b, c].includes(o2)) continue;
        for (const w of zs) {
          const p = btcPanoramaColumnProbability(col([w, [a, b, c], [o1, o2]]));
          expect(p.up + p.down).toBeLessThanOrEqual(20);
          expect(p.reason).not.toBe('conflict');
          if (p.reason === 'battle') {
            battles++;
            expect([a, b, c]).toEqual([w - 1, w, w + 1]);
            expect([p.up, p.down]).toEqual([0, 0]);
          }
        }
      }
    }
    expect(battles).toBe(60);
  });
});

describe('spec 0132: carregamento, falhas e dados desatualizados', () => {
  it('mostra traços antes do primeiro snapshot', () => {
    expect(shown(undefined)).toBe('— / —');
    const p = btcPanoramaProbability(undefined);
    expect(p.complete).toBe(false);
    expect(p.upPct).toBeUndefined();
    expect(p.downPct).toBeUndefined();
    expect(btcPanoramaProbabilityTooltip(p).split('\n')[1]).toBe('Calculando…');
  });

  it('mantém traços até todas as quatro colunas terem dados', () => {
    for (let n = 0; n < 4; n++) {
      const s = snap(image);
      for (let i = n; i < 4; i++) {
        s.columns[i] = { ...BTC_PANORAMA_COLUMNS[i], status: 'loading' };
      }
      expect(shown(s)).toBe('— / —');
      const tip = btcPanoramaProbabilityTooltip(btcPanoramaProbability(s));
      expect(tip.split('\n')[1]).toBe('Calculando…');
      expect(tip).toContain('4h: carregando…');
      if (n > 0) expect(tip).toContain('15min: alta +10% (azul à frente)');
    }
    const missing = snap(image);
    missing.columns.pop();
    expect(shown(missing)).toBe('— / —');
    expect(shown(snap(image))).toBe('50% / 0%');
  });

  it('informa erro, indisponibilidade e limite de requisições sem exibir soma parcial', () => {
    const s = snap(image);
    s.columns[1] = { timeframe: '30m', label: '30min', status: 'error', message: 'falha simulada' };
    s.columns[2] = { timeframe: '1h', label: '1h', status: 'unavailable' };
    s.columns[3] = { timeframe: '4h', label: '4h', status: 'loading', waitingLimit: true };
    expect(shown(s)).toBe('— / —');
    const tip = btcPanoramaProbabilityTooltip(btcPanoramaProbability(s));
    expect(tip).toContain('Percentuais indisponíveis: faltam dados de alguns tempos gráficos');
    expect(tip).toContain('30min: erro (falha simulada)');
    expect(tip).toContain('1h: BTCUSDT não está disponível na Binance');
    expect(tip).toContain('4h: aguardando limite de requisições');
  });

  it('usa os dados desatualizados e avisa na dica', () => {
    const s = snap(image);
    s.columns[0] = { ...s.columns[0], stale: true, message: 'falha' };
    expect(shown(s)).toBe('50% / 0%');
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(s))).toContain('15min: alta +10% (azul à frente) · desatualizado');
  });
});

describe('spec 0132: botão e busca contínua', () => {
  const root = path.resolve(__dirname, '..');
  const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');

  it('exibe alta em azul e baixa em laranja à direita do ícone, separadas por barra branca', () => {
    const html = read('static', 'index.html');
    const css = read('static', 'styles.css');
    const start = html.indexOf('<button type="button" id="market-panorama"');
    const btn = html.slice(start, html.indexOf('</button>', start));
    expect(btn).toContain('<span id="market-panorama-icon" class="signal-share-icon"></span><span id="market-panorama-pct" class="signal-share-pct panorama-share">');
    expect(btn).toContain('<span class="panorama-share-up">—</span><span class="panorama-share-separator"> / </span><span class="panorama-share-indecision">—</span><span class="panorama-share-separator"> / </span><span class="panorama-share-down">—</span>');
    expect(css).toContain('.panorama-share-up { color: #4dabff; }');
    expect(css).toContain('.panorama-share-down { color: #ff9f1c; }');
    expect(css).toContain('.panorama-share-separator { color: #ffffff; }');
    expect(css).toContain('#market-panorama-pct { min-width: 0; }');
  });

  it('atualiza o botão com o modal aberto ou fechado e inicia a busca no Electron', () => {
    const renderer = read('app', 'renderer', 'renderer.ts');
    expect(renderer).toMatch(/if \(btcPanoramaOpen\) renderBtcPanorama\(\);\s*renderBtcPanoramaProbability\(snap\);/);
    expect(renderer).toContain('setTip(panoramaBtn, btcPanoramaProbabilityTooltip(p));');
    expect(renderer).toContain('snapshot = { ...snapshot, btcPanorama: panorama };\n        renderBtcPanoramaProbability(snapshot);');
    expect(read('app', 'main', 'electron-main.ts')).toContain('m.startBtcPanorama();');
    expect(read('app', 'cli', 'monitor.ts')).not.toContain('startBtcPanorama');
  });

  it('busca a cada 10 segundos com o modal fechado, refaz a carga após lacuna e para ao encerrar', async () => {
    vi.useFakeTimers();
    const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };
    const config: AppConfig = {
      exchange: 'fake', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 40,
      symbols: ['ETHUSDT'], symbol: 'ETHUSDT', pollIntervalSeconds: 10, dailyChangeTimeZone: '0', maxConcurrentRequests: 4,
    };
    const calls: { timeframe: string; limit: number }[] = [];
    let gap = false;
    const step: Record<string, number> = { '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '4h': 14_400_000 };
    const source = {
      exchange: 'fake',
      supportedTimeframes: () => ['15m', '30m', '1h', '4h'],
      maxCandlesPerRequest: () => 1000,
      async fetchLatest(symbol: string, timeframe: string, limit: number) {
        if (symbol === 'BTCUSDT') calls.push({ timeframe, limit });
        return Array.from({ length: limit }, (_, i) => {
          const base = 100 + 12 * Math.sin(i / 3);
          const close = base + 3 * Math.cos(i / 2);
          const c = candle(i, { open: base, close, high: Math.max(base, close) + 2, low: Math.min(base, close) - 2, isClosed: i < limit - 1 }, step[timeframe]);
          if (gap && symbol === 'BTCUSDT' && timeframe === '4h' && limit === 2) {
            return { ...c, openTime: c.openTime + 80 * step[timeframe], closeTime: c.closeTime + 80 * step[timeframe] };
          }
          return c;
        });
      },
      async fetchDailyCandle() {
        return { ...candle(0), open: 100, closeTime: Number.MAX_SAFE_INTEGER };
      },
      async listTradableSymbols() {
        return new Set(['BTCUSDT', 'ETHUSDT']);
      },
    } as CandleSource;
    const m = new ZoneMonitor({ config, source, logger: silent });
    try {
      await m.start();
      m.startBtcPanorama();
      m.startBtcPanorama();
      await vi.advanceTimersByTimeAsync(0);
      expect(calls.map((c) => c.timeframe).sort()).toEqual(['15m', '1h', '30m', '4h']);
      expect(calls.every((c) => c.limit === 40)).toBe(true);
      expect(btcPanoramaProbability(m.getSnapshot().btcPanorama).complete).toBe(true);

      calls.length = 0;
      await vi.advanceTimersByTimeAsync(9_999);
      expect(calls).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(calls).toHaveLength(4);
      expect(calls.every((c) => c.limit === 2)).toBe(true);

      calls.length = 0;
      m.setBtcPanoramaOpen(true);
      m.setBtcPanoramaOpen(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toHaveLength(0);

      gap = true;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(calls.filter((c) => c.timeframe === '4h').map((c) => c.limit)).toEqual([2, 40]);
      expect(calls.filter((c) => c.timeframe !== '4h')).toHaveLength(3);

      await m.setTimeframe('4h');
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(calls.filter((c) => c.limit === 2 || c.limit === 40).length).toBeGreaterThanOrEqual(4);

      m.stop();
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(30_000);
      expect(calls).toHaveLength(0);
      m.startBtcPanorama();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(calls).toHaveLength(0);
    } finally {
      m.stop();
      vi.useRealTimers();
    }
  });
});
