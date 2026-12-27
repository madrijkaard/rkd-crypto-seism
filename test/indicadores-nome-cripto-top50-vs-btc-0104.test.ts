import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { topVsBtcEntries, vsBtcBarTooltip, vsBtcLabelState } from '../app/shared/vs-btc-bar-chart';
import type { MonitorRow } from '../app/shared/monitor-types';
import type { MarketCaps } from '../app/shared/market-cap-sort';

// Spec 0104: contornos amarelo/azul de proximidade de sinal e ícones de touro/urso no nome do eixo X do modal Top 50 Marketcap vs BTC.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, over: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol, status: 'ok', btcChangePct: 1, btcChangeSource: 'pair', ...over }) as MonitorRow;

const rule = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('spec 0104: vsBtcLabelState', () => {
  it('contorno amarelo quando as 3 mais ativas são vizinhas (qualquer ordem), sem sinal e a zona atual não é vizinha das 2 menos ativas', () => {
    expect(vsBtcLabelState(row('A', { zone: 4, mostActiveZones: [4, 5, 3], leastActiveZones: [1, 8] }))).toEqual({ labelOutline: 'yellow' });
    expect(vsBtcLabelState(row('B', { zone: 5, mostActiveZones: [5, 3, 4], leastActiveZones: [1, 8] }))).toEqual({ labelOutline: 'yellow' });
    expect(vsBtcLabelState(row('C', { zone: 6, mostActiveZones: [8, 6, 7], leastActiveZones: [1, 3] }))).toEqual({ labelOutline: 'yellow' });
    expect(vsBtcLabelState(row('D', { zone: 2, mostActiveZones: [4, 3, 5], leastActiveZones: [7, 8] }))).toEqual({ labelOutline: 'yellow' });
  });

  it('contorno amarelo quando as 2 menos ativas estão ausentes ou inválidas (sem sinal possível)', () => {
    expect(vsBtcLabelState(row('A', { zone: 4, mostActiveZones: [3, 4, 5] }))).toEqual({ labelOutline: 'yellow' });
    expect(vsBtcLabelState(row('B', { zone: 4, mostActiveZones: [3, 4, 5], leastActiveZones: [3] }))).toEqual({ labelOutline: 'yellow' });
  });

  it('contorno azul acima: zona na borda superior das 3 mais ativas vizinha de uma das 2 menos ativas', () => {
    expect(vsBtcLabelState(row('A', { zone: 5, mostActiveZones: [3, 4, 5], leastActiveZones: [6, 1] }))).toEqual({ labelOutline: 'blue' });
    expect(vsBtcLabelState(row('B', { zone: 5, mostActiveZones: [5, 4, 3], leastActiveZones: [1, 6] }))).toEqual({ labelOutline: 'blue' });
  });

  it('contorno azul acima: zona externa acima das 3 mais ativas, vizinha de uma das 2 menos ativas, sem estar nela', () => {
    expect(vsBtcLabelState(row('A', { zone: 7, mostActiveZones: [3, 5, 4], leastActiveZones: [8, 1] }))).toEqual({ labelOutline: 'blue' });
    expect(vsBtcLabelState(row('B', { zone: 6, mostActiveZones: [4, 3, 5], leastActiveZones: [1, 7] }))).toEqual({ labelOutline: 'blue' });
  });

  it('contorno azul abaixo: zona na borda inferior das 3 mais ativas vizinha de uma das 2 menos ativas', () => {
    expect(vsBtcLabelState(row('A', { zone: 4, mostActiveZones: [4, 5, 6], leastActiveZones: [3, 8] }))).toEqual({ labelOutline: 'blue' });
    expect(vsBtcLabelState(row('B', { zone: 3, mostActiveZones: [5, 3, 4], leastActiveZones: [8, 2] }))).toEqual({ labelOutline: 'blue' });
  });

  it('contorno azul abaixo: zona externa abaixo das 3 mais ativas, vizinha de uma das 2 menos ativas, sem estar nela', () => {
    expect(vsBtcLabelState(row('A', { zone: 2, mostActiveZones: [4, 5, 6], leastActiveZones: [1, 8] }))).toEqual({ labelOutline: 'blue' });
    expect(vsBtcLabelState(row('B', { zone: 3, mostActiveZones: [6, 4, 5], leastActiveZones: [2, 8] }))).toEqual({ labelOutline: 'blue' });
  });

  it('sinal de compra (touro) sem contorno', () => {
    const s = vsBtcLabelState(row('A', { zone: 6, mostActiveZones: [3, 4, 5], leastActiveZones: [6, 1] }));
    expect(s).toEqual({ signal: 'bull' });
    expect(s.labelOutline).toBeUndefined();
  });

  it('sinal de venda (urso) sem contorno', () => {
    const s = vsBtcLabelState(row('A', { zone: 2, mostActiveZones: [5, 3, 4], leastActiveZones: [2, 8] }));
    expect(s).toEqual({ signal: 'bear' });
    expect(s.labelOutline).toBeUndefined();
  });

  it('sem contorno nem sinal quando as 3 mais ativas não são vizinhas imediatas', () => {
    expect(vsBtcLabelState(row('A', { zone: 4, mostActiveZones: [1, 4, 7], leastActiveZones: [3, 5] }))).toEqual({});
    expect(vsBtcLabelState(row('B', { zone: 2, mostActiveZones: [5, 3, 2], leastActiveZones: [1, 8] }))).toEqual({});
    expect(vsBtcLabelState(row('C', { zone: 7, mostActiveZones: [1, 4, 6], leastActiveZones: [7, 8] }))).toEqual({});
  });

  it('sem contorno nem sinal quando faltam dados, a zona é inválida ou o status não é ok', () => {
    expect(vsBtcLabelState(row('A'))).toEqual({});
    expect(vsBtcLabelState(row('B', { mostActiveZones: [3, 4, 5], leastActiveZones: [1, 8] }))).toEqual({});
    expect(vsBtcLabelState(row('C', { zone: 9, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 8] }))).toEqual({});
    expect(vsBtcLabelState(row('D', { zone: 4.5, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 8] }))).toEqual({});
    expect(vsBtcLabelState(row('E', { status: 'loading', zone: 4, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 8] } as Partial<MonitorRow>))).toEqual({});
    expect(vsBtcLabelState(row('F', { status: 'error', zone: 6, mostActiveZones: [3, 4, 5], leastActiveZones: [6, 1] } as Partial<MonitorRow>))).toEqual({});
  });
});

describe('spec 0104: propagação em topVsBtcEntries e tooltip', () => {
  const rows: MonitorRow[] = [
    row('BTCUSDT', { btcChangeSource: 'reference', btcChangePct: 0 }),
    row('YELUSDT', { btcChangePct: 5, zone: 4, mostActiveZones: [4, 5, 3], leastActiveZones: [1, 8] }),
    row('BLUUSDT', { btcChangePct: 3, zone: 5, mostActiveZones: [3, 4, 5], leastActiveZones: [6, 1] }),
    row('BULUSDT', { btcChangePct: -1, zone: 6, mostActiveZones: [3, 4, 5], leastActiveZones: [6, 1] }),
    row('BERUSDT', { btcChangePct: -2, zone: 2, mostActiveZones: [5, 3, 4], leastActiveZones: [2, 8] }),
    row('NONUSDT', { btcChangePct: -3, zone: 4, mostActiveZones: [1, 4, 7], leastActiveZones: [3, 5] }),
  ];
  const caps: MarketCaps = { BTCUSDT: 1e12, YELUSDT: 5e11, BLUUSDT: 4e11, BULUSDT: 3e11, BERUSDT: 2e11, NONUSDT: 1e11 };
  const entries = topVsBtcEntries(rows, caps).entries;
  const by = (s: string) => entries.find((e) => e.symbol === s)!;

  it('copia signal e labelOutline para cada barra', () => {
    expect(entries).toHaveLength(5);
    expect(by('YELUSDT').labelOutline).toBe('yellow');
    expect(by('YELUSDT').signal).toBeUndefined();
    expect(by('BLUUSDT').labelOutline).toBe('blue');
    expect(by('BULUSDT').signal).toBe('bull');
    expect(by('BULUSDT').labelOutline).toBeUndefined();
    expect(by('BERUSDT').signal).toBe('bear');
    expect(by('BERUSDT').labelOutline).toBeUndefined();
    expect(by('NONUSDT').signal).toBeUndefined();
    expect(by('NONUSDT').labelOutline).toBeUndefined();
  });

  it('inclui o estado no tooltip da barra', () => {
    expect(vsBtcBarTooltip(by('YELUSDT'))).toContain('3 zonas mais ativas vizinhas');
    expect(vsBtcBarTooltip(by('BLUUSDT'))).toContain('A 1 pulo de sinal');
    expect(vsBtcBarTooltip(by('BULUSDT'))).toContain('Sinal Compra (Touro)');
    expect(vsBtcBarTooltip(by('BERUSDT'))).toContain('Sinal Venda (Urso)');
    const none = vsBtcBarTooltip(by('NONUSDT'));
    for (const t of ['Sinal Compra (Touro)', 'Sinal Venda (Urso)', 'A 1 pulo de sinal', '3 zonas mais ativas vizinhas']) expect(none).not.toContain(t);
  });
});

describe('spec 0104: estilos e renderização', () => {
  it('define o layout em coluna do rótulo, o espaço do ícone e os contornos amarelo e azul', () => {
    const xl = rule('.vs-btc-xlabel');
    expect(xl).toContain('flex-direction: column');
    expect(xl).toContain('align-items: center');
    expect(xl).toContain('flex: 1 0');
    expect(rule('.vs-btc-xsignal')).toMatch(/height:\s*16px/);
    expect(rule('.vs-btc-xsignal svg')).toMatch(/width:\s*15px/);
    expect(rule('.vs-btc-xname')).toMatch(/border:\s*1\.5px solid transparent/);
    expect(rule('.vs-btc-xname--yellow')).toContain('border-color: #f5c542');
    expect(rule('.vs-btc-xname--blue')).toContain('border-color: #4dabff');
  });

  it('renderer cria o ícone acima do nome e sincroniza contorno e sinal com SIGNAL_ICONS', () => {
    expect(renderer).toContain("vsBtcEl('span', 'vs-btc-xsignal')");
    expect(renderer).toContain("vsBtcEl('span', 'vs-btc-xname')");
    expect(renderer).toContain('label.append(xSignal, xName)');
    expect(renderer).toContain('v.xName.textContent = e.label');
    expect(renderer).toContain("'vs-btc-xname vs-btc-xname--' + outline");
    expect(renderer).toContain('v.xName.dataset.outline = outline');
    expect(renderer).toContain('v.xSignal.innerHTML = SIGNAL_ICONS[e.signal]');
    expect(renderer).toContain('v.xSignal.title = SIGNAL_TOOLTIPS[e.signal]');
    expect(renderer).toContain('v.xSignal.replaceChildren()');
    expect(renderer).not.toContain('v.label.textContent = e.label');
    expect(renderer).toMatch(/import \{[^}]*SIGNAL_ICONS[^}]*SIGNAL_TOOLTIPS[^}]*\} from '\.\.\/shared\/market-signal\.js'/);
  });
});
