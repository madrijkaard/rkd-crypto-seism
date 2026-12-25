import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  applySnapshotToBtcReservoir,
  btcReservoirFillPct,
  btcReservoirTooltip,
  createBtcReservoirState,
  type BtcReservoirState,
} from '../app/shared/btc-reservoir';
import type { MonitorRow, MonitorSnapshot } from '../app/shared/monitor-types';

// Spec 0090: reservatório vertical da variação do BTCUSDT na barra superior.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

type Btc = Partial<MonitorRow>;
let cycle = 0;
function snap(btc: Btc | null, opts: { loading?: boolean; timeframe?: string; cycle?: number } = {}): MonitorSnapshot {
  const c = opts.cycle ?? ++cycle;
  const rows: MonitorRow[] = btc === null ? [] : [{ symbol: 'BTCUSDT', status: 'ok', lastExtreme: 'bottom', candlesSinceExtreme: 5, zone: 4, limits: [90, 92, 94, 96, 98, 100, 102, 104, 106], ...btc } as MonitorRow];
  return { timeframe: opts.timeframe ?? '1h', timeframes: ['1h'], candleCount: 100, pollIntervalSeconds: 10, loading: opts.loading ?? false, progress: {} as MonitorSnapshot['progress'], rows, lastCycleAt: c };
}
const run = (steps: MonitorSnapshot[], start: BtcReservoirState = createBtcReservoirState()) => steps.reduce(applySnapshotToBtcReservoir, start);

describe('spec 0090: estado inicial e leituras ignoradas', () => {
  it('começa vazio', () => {
    const s = createBtcReservoirState();
    expect(s.minPct).toBeNull();
    expect(s.fillPct).toBeNull();
    expect(s.flash).toBe('none');
  });

  it('inicializa na primeira leitura válida', () => {
    const s = run([snap({ dailyChangePct: 1.2 })]);
    expect(s.minPct).toBe(1.2);
    expect(s.maxPct).toBe(1.2);
    expect(s.currentPct).toBe(1.2);
    expect(s.fillPct).toBe(0);
    expect(s.flash).toBe('none');
  });

  it('ignora snapshots em carregamento e repetidos', () => {
    const s0 = run([snap({ dailyChangePct: 1 })]);
    expect(applySnapshotToBtcReservoir(s0, snap({ dailyChangePct: 5 }, { loading: true }))).toBe(s0);
    const rep = snap({ dailyChangePct: 5 }, { cycle: 500 });
    const s1 = applySnapshotToBtcReservoir(s0, rep);
    expect(applySnapshotToBtcReservoir(s1, rep)).toBe(s1);
  });

  it('BTCUSDT sem valor: mantém mínimo e máximo e limpa o brilho', () => {
    const s0 = run([snap({ dailyChangePct: 1 }), snap({ dailyChangePct: 2 })]);
    expect(s0.flash).toBe('high');
    const s1 = applySnapshotToBtcReservoir(s0, snap({ status: 'error' }));
    expect(s1.minPct).toBe(1);
    expect(s1.maxPct).toBe(2);
    expect(s1.flash).toBe('none');
    const s2 = applySnapshotToBtcReservoir(s1, snap({ dailyChangePct: Number.NaN }));
    expect(s2.maxPct).toBe(2);
  });
});

describe('spec 0090: mínimo, máximo e nível', () => {
  it('novo máximo: flash high e fill 100', () => {
    const s = run([snap({ dailyChangePct: 1 }), snap({ dailyChangePct: 3 })]);
    expect(s.maxPct).toBe(3);
    expect(s.flash).toBe('high');
    expect(s.fillPct).toBe(100);
  });

  it('novo mínimo: flash low e fill 0', () => {
    const s = run([snap({ dailyChangePct: 1 }), snap({ dailyChangePct: 3 }), snap({ dailyChangePct: -1 })]);
    expect(s.minPct).toBe(-1);
    expect(s.maxPct).toBe(3);
    expect(s.flash).toBe('low');
    expect(s.fillPct).toBe(0);
  });

  it('valores intermediários: 25%, 50% e 75%, sem brilho', () => {
    const base = run([snap({ dailyChangePct: 0 }), snap({ dailyChangePct: 4 })]);
    for (const [v, f] of [[1, 25], [2, 50], [3, 75]] as const) {
      const s = applySnapshotToBtcReservoir(base, snap({ dailyChangePct: v }));
      expect(s.fillPct).toBeCloseTo(f, 10);
      expect(s.flash).toBe('none');
      expect(s.minPct).toBe(0);
      expect(s.maxPct).toBe(4);
    }
  });

  it('btcReservoirFillPct limita entre 0 e 100 e devolve 0 quando min = max', () => {
    expect(btcReservoirFillPct(5, 0, 10)).toBe(50);
    expect(btcReservoirFillPct(-1, 0, 10)).toBe(0);
    expect(btcReservoirFillPct(11, 0, 10)).toBe(100);
    expect(btcReservoirFillPct(3, 3, 3)).toBe(0);
  });
});

describe('spec 0090: novo extremo e reset', () => {
  const ranged = () => run([snap({ dailyChangePct: 0 }), snap({ dailyChangePct: 4 }), snap({ dailyChangePct: 2 })]);

  it('novo topo em Z8 por inversão de bottom para top', () => {
    const s = applySnapshotToBtcReservoir(ranged(), snap({ dailyChangePct: 3, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }));
    expect(s.flash).toBe('extreme');
    expect(s.minPct).toBe(3);
    expect(s.maxPct).toBe(3);
    expect(s.fillPct).toBe(0);
  });

  it('novo topo em Z8 por queda de candlesSinceExtreme', () => {
    const top = run([snap({ dailyChangePct: 2, lastExtreme: "top", zone: 7, candlesSinceExtreme: 6 })], ranged());
    const s = applySnapshotToBtcReservoir(top, snap({ dailyChangePct: 2.5, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }));
    expect(s.flash).toBe('extreme');
    expect(s.minPct).toBe(2.5);
    expect(s.maxPct).toBe(2.5);
  });

  it('novo topo em Z8 por aumento de limits[8] no mesmo candle', () => {
    const top = run([snap({ dailyChangePct: 2, lastExtreme: "top", zone: 8, candlesSinceExtreme: 0 })], ranged());
    const again = applySnapshotToBtcReservoir(top, snap({ dailyChangePct: 2.2, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }));
    expect(again.flash).not.toBe('extreme');
    const s = applySnapshotToBtcReservoir(again, snap({ dailyChangePct: 2.4, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0, limits: [90, 92, 94, 96, 98, 100, 102, 104, 108] }));
    expect(s.flash).toBe('extreme');
    expect(s.fillPct).toBe(0);
  });

  it('novo fundo em Z1 por inversão de top para bottom', () => {
    const top = run([snap({ dailyChangePct: 2, lastExtreme: "top", zone: 6, candlesSinceExtreme: 3 })], ranged());
    const s = applySnapshotToBtcReservoir(top, snap({ dailyChangePct: 1, lastExtreme: 'bottom', zone: 1, candlesSinceExtreme: 0 }));
    expect(s.flash).toBe('extreme');
    expect(s.minPct).toBe(1);
    expect(s.maxPct).toBe(1);
    expect(s.fillPct).toBe(0);
  });

  it('novo fundo em Z1 por queda de candlesSinceExtreme', () => {
    const s0 = run([snap({ dailyChangePct: 0, candlesSinceExtreme: 5 }), snap({ dailyChangePct: 4, candlesSinceExtreme: 6 })]);
    const s = applySnapshotToBtcReservoir(s0, snap({ dailyChangePct: 1, lastExtreme: 'bottom', zone: 1, candlesSinceExtreme: 0 }));
    expect(s.flash).toBe('extreme');
    expect(s.minPct).toBe(1);
    expect(s.maxPct).toBe(1);
  });

  it('novo fundo em Z1 por redução de limits[0] no mesmo candle', () => {
    const b = run([snap({ dailyChangePct: 2, lastExtreme: "bottom", zone: 1, candlesSinceExtreme: 0 })], ranged());
    const again = applySnapshotToBtcReservoir(b, snap({ dailyChangePct: 1.8, lastExtreme: 'bottom', zone: 1, candlesSinceExtreme: 0 }));
    expect(again.flash).not.toBe('extreme');
    const s = applySnapshotToBtcReservoir(again, snap({ dailyChangePct: 1.5, lastExtreme: 'bottom', zone: 1, candlesSinceExtreme: 0, limits: [88, 92, 94, 96, 98, 100, 102, 104, 106] }));
    expect(s.flash).toBe('extreme');
    expect(s.minPct).toBe(1.5);
    expect(s.maxPct).toBe(1.5);
  });

  it('extreme tem prioridade sobre high e low', () => {
    const hi = applySnapshotToBtcReservoir(ranged(), snap({ dailyChangePct: 9, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }));
    expect(hi.flash).toBe('extreme');
    expect(hi.maxPct).toBe(9);
    const lo = applySnapshotToBtcReservoir(ranged(), snap({ dailyChangePct: -9, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }));
    expect(lo.flash).toBe('extreme');
    expect(lo.minPct).toBe(-9);
  });

  it('depois do reset, a contagem recomeça a partir do valor do extremo', () => {
    const s0 = applySnapshotToBtcReservoir(ranged(), snap({ dailyChangePct: 3, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }));
    const s1 = applySnapshotToBtcReservoir(s0, snap({ dailyChangePct: 5, lastExtreme: 'top', zone: 7, candlesSinceExtreme: 1 }));
    expect(s1.minPct).toBe(3);
    expect(s1.maxPct).toBe(5);
    expect(s1.flash).toBe('high');
  });
});

describe('spec 0090: troca de tempo gráfico', () => {
  it('reinicia a contagem limpa, sem flash', () => {
    const s0 = run([snap({ dailyChangePct: 0 }), snap({ dailyChangePct: 4 })]);
    const s1 = applySnapshotToBtcReservoir(s0, snap({ dailyChangePct: 7, lastExtreme: 'top', zone: 8, candlesSinceExtreme: 0 }, { timeframe: '4h' }));
    expect(s1.timeframe).toBe('4h');
    expect(s1.minPct).toBe(7);
    expect(s1.maxPct).toBe(7);
    expect(s1.fillPct).toBe(0);
    expect(s1.flash).toBe('none');
  });
});

describe('spec 0090: tooltip', () => {
  it('mostra reservatório, mínimo, atual e máximo', () => {
    expect(btcReservoirTooltip(createBtcReservoirState())).toBe('BTCUSDT · Reservatório: — · Mín: — · Atual: — · Máx: —');
    const s = run([snap({ dailyChangePct: 0 }), snap({ dailyChangePct: 4 }), snap({ dailyChangePct: 2 })]);
    expect(btcReservoirTooltip(s)).toBe('BTCUSDT · Reservatório: 50% · Mín: 0,00% · Atual: 2,00% · Máx: 4,00%');
  });
});

describe('spec 0090: estrutura, estilo e integração', () => {
  const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));

  it('HTML: grupo logo após a fila BTCUSDT, com câmara, água e percentual', () => {
    expect(toolbar).toContain('id="btc-reservoir-group"');
    expect(toolbar.indexOf('id="btc-reservoir-group"')).toBeGreaterThan(toolbar.indexOf('class="btc-queue-group"'));
    expect(toolbar).toContain('id="btc-reservoir"');
    expect(toolbar).toContain('class="btc-reservoir-chamber"');
    expect(toolbar).toContain('class="btc-reservoir-water"');
    expect(toolbar).toContain('id="btc-reservoir-pct"');
  });

  it('CSS: reservatório em pé, água azul com linha de superfície e transição', () => {
    expect(css).toMatch(/\.btc-reservoir \{[^}]*width: 18px;[^}]*height: 30px/);
    const water = css.slice(css.indexOf('.btc-reservoir-water {'), css.indexOf('}', css.indexOf('.btc-reservoir-water {')));
    expect(water).toContain('linear-gradient(to top, #1d4ed8, #38bdf8)');
    expect(water).toContain('border-top: 2px solid #93c5fd');
    expect(water).toContain('transition: height 450ms ease');
    expect(css).toContain('.btc-reservoir-water--empty { border-top-color: transparent; }');
    expect(css).toMatch(/\.btc-reservoir-pct \{[^}]*tabular-nums/);
  });

  it('CSS: três contornos neon e reduced motion', () => {
    expect(css).toMatch(/@keyframes btc-reservoir-flash-high \{[^@]*#4dabff/);
    expect(css).toMatch(/@keyframes btc-reservoir-flash-low \{[^@]*#ff9f1c/);
    expect(css).toMatch(/@keyframes btc-reservoir-flash-extreme \{[^@]*#ffffff/);
    const rm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(rm).toContain('.btc-reservoir--flash-high { animation: none;');
  });

  it('renderer: atualiza em render, altura, texto, tooltip e classes de brilho com reflow', () => {
    expect(renderer).toContain('let btcReservoirState = createBtcReservoirState();');
    const ru = renderer.slice(renderer.indexOf('function renderUnsafe('), renderer.indexOf('function renderUnsafe(') + 400);
    expect(ru).toContain('updateBtcReservoir(snap);');
    expect(renderer).toContain('btcReservoirWater.style.height = h;');
    expect(renderer).toContain("btcReservoirWater.classList.toggle('btc-reservoir-water--empty', fill === null || fill === 0);");
    expect(renderer).toContain("const text = fill === null ? '—' : Math.round(fill) + '%';");
    expect(renderer).toContain('btcReservoirGroup.title = tip;');
    expect(renderer).toContain("btcReservoirGroup.setAttribute('aria-label', tip);");
    expect(renderer).toContain('void btcReservoirEl.offsetWidth;');
    expect(renderer).toContain('st.lastUpdateKey !== btcReservoirShownKey');
  });
});
