import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  topVsBtcEntries,
  vsBtcBarExtremeClass,
  vsBtcBarTooltip,
  type VsBtcBarEntry,
} from '../app/shared/vs-btc-bar-chart';
import type { ExtremeKind, MonitorRow } from '../app/shared/monitor-types';

// Spec 0101: cor das barras do modal Top 20 vs BTC pelo último extremo (azul = topo, laranja = fundo).

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, btcChangePct: number | undefined, over: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol, status: 'ok', btcChangePct, btcChangeSource: 'pair', ...over }) as MonitorRow;

const entry = (over: Partial<VsBtcBarEntry> = {}): VsBtcBarEntry => ({
  symbol: 'SOLUSDT',
  label: 'SOL',
  pct: 4.25,
  synthetic: false,
  ...over,
});

const rule = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('spec 0101: lastExtreme em topVsBtcEntries', () => {
  it("propaga lastExtreme 'top', 'bottom' e undefined", () => {
    const rows = [
      row('AAAUSDT', 5, { lastExtreme: 'top' }),
      row('BBBUSDT', 4, { lastExtreme: 'bottom' }),
      row('CCCUSDT', 3),
    ];
    const { entries } = topVsBtcEntries(rows);
    expect(entries.map((e) => e.symbol)).toEqual(['AAAUSDT', 'BBBUSDT', 'CCCUSDT']);
    expect(entries[0].lastExtreme).toBe('top');
    expect(entries[1].lastExtreme).toBe('bottom');
    expect(entries[2].lastExtreme).toBeUndefined();
  });

  it('ignora valores de lastExtreme fora de top/bottom', () => {
    const rows = [row('DDDUSDT', 2, { lastExtreme: 'other' as unknown as ExtremeKind })];
    expect(topVsBtcEntries(rows).entries[0].lastExtreme).toBeUndefined();
  });

  it('mantém a seleção e a ordem dentro do recorte das Top 50 por marketcap (spec 0102)', () => {
    const rows = Array.from({ length: 55 }, (_, i) =>
      row('C' + String(i + 1).padStart(2, '0') + 'USDT', 55 - i, { lastExtreme: i % 2 ? 'bottom' : 'top' }),
    );
    const { entries } = topVsBtcEntries(rows);
    expect(entries).toHaveLength(50);
    expect(entries.map((e) => e.symbol)).not.toContain('C51USDT');
    expect(entries[0].symbol).toBe('C01USDT');
    expect(entries[0].lastExtreme).toBe('top');
    expect(entries[1].lastExtreme).toBe('bottom');
  });
});

describe('spec 0101: vsBtcBarExtremeClass', () => {
  it("retorna 'vs-btc-bar--top' para 'top'", () => {
    expect(vsBtcBarExtremeClass('top')).toBe('vs-btc-bar--top');
  });
  it("retorna 'vs-btc-bar--bottom' para 'bottom'", () => {
    expect(vsBtcBarExtremeClass('bottom')).toBe('vs-btc-bar--bottom');
  });
  it("retorna '' quando indefinido", () => {
    expect(vsBtcBarExtremeClass(undefined)).toBe('');
    expect(vsBtcBarExtremeClass()).toBe('');
  });
});

describe('spec 0101: tooltip com o último extremo', () => {
  it("inclui 'Extremo Topo' quando lastExtreme é 'top'", () => {
    const t = vsBtcBarTooltip(entry({ lastExtreme: 'top', dailyChangePct: 6.1, zone: 5 }));
    expect(t).toContain('Extremo Topo');
    expect(t).not.toContain('Extremo Fundo');
    expect(t).toContain('SOLUSDT');
    expect(t).toContain('vs BTC +4.25%');
    expect(t).toContain('Variação do dia +6.10%');
    expect(t).toContain('Zona Z5');
  });
  it("inclui 'Extremo Fundo' quando lastExtreme é 'bottom'", () => {
    const t = vsBtcBarTooltip(entry({ lastExtreme: 'bottom' }));
    expect(t).toContain('Extremo Fundo');
    expect(t).not.toContain('Extremo Topo');
  });
  it('omite o extremo quando lastExtreme é undefined', () => {
    const t = vsBtcBarTooltip(entry());
    expect(t).not.toContain('Extremo');
    expect(t).toBe('SOLUSDT · vs BTC +4.25%');
  });
});

describe('spec 0101: estilos das barras por extremo', () => {
  it('mantém o estilo padrão de .vs-btc-bar como fallback', () => {
    expect(rule('.vs-btc-bar')).toContain('#2dd4bf');
  });
  it('define .vs-btc-bar--top com gradiente azul e hover azul', () => {
    const top = rule('.vs-btc-bar--top');
    expect(top).toContain('linear-gradient(180deg, #4dabff 0%, #2563eb 55%, #1d4ed8 100%)');
    const hover = rule('.vs-btc-col:hover .vs-btc-bar--top');
    expect(hover).toContain('box-shadow: 0 0 0 1px rgba(77, 171, 255, 0.7), 0 0 10px 2px rgba(77, 171, 255, 0.35);');
  });
  it('define .vs-btc-bar--bottom com gradiente laranja e hover laranja', () => {
    const bottom = rule('.vs-btc-bar--bottom');
    expect(bottom).toContain('linear-gradient(180deg, #ffb347 0%, #ff9f1c 55%, #d97706 100%)');
    const hover = rule('.vs-btc-col:hover .vs-btc-bar--bottom');
    expect(hover).toContain('box-shadow: 0 0 0 1px rgba(255, 159, 28, 0.7), 0 0 10px 2px rgba(255, 159, 28, 0.35);');
  });
});

describe('spec 0101: integração no renderer', () => {
  it('importa vsBtcBarExtremeClass', () => {
    expect(renderer).toMatch(/vsBtcBarExtremeClass,[\s\S]*from '\.\.\/shared\/vs-btc-bar-chart\.js'/);
  });
  it('aplica a classe do extremo e dataset.extreme em renderVsBtcChart', () => {
    const start = renderer.indexOf('function renderVsBtcChart(');
    expect(start).toBeGreaterThan(-1);
    const body = renderer.slice(start, renderer.indexOf('function openVsBtcChart(', start));
    expect(body).toContain('vsBtcBarExtremeClass(e.lastExtreme)');
    expect(body).toContain('v.bar.className = cls');
    expect(body).toContain("v.bar.dataset.extreme = e.lastExtreme ?? ''");
  });
});
