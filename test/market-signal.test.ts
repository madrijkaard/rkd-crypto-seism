import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { marketSignal, signalSortValue, SIGNAL_ICONS, SIGNAL_TOOLTIPS } from '../app/shared/market-signal';
import { sortRows, SORT_KEYS } from '../app/shared/table-sort';
import type { MonitorRow } from '../app/shared/monitor-types';

const row = (zone: number | undefined, mostActiveZones?: number[], leastActiveZones?: number[], extra: Partial<MonitorRow> = {}): MonitorRow => ({
  symbol: 'XUSDT',
  status: 'ok',
  zone,
  mostActiveZones,
  leastActiveZones,
  ...extra,
});

describe('sinal de Urso e Touro da coluna "Sinal"', () => {
  it('Urso: zona abaixo de todas as 3 mais ativas e entre as 2 menos ativas', () => {
    expect(marketSignal(row(2, [5, 4, 6], [2, 1]))).toBe('bear');
    expect(marketSignal(row(1, [6, 7, 5], [3, 1]))).toBe('bear');
  });
  it('Touro: zona acima de todas as 3 mais ativas e entre as 2 menos ativas', () => {
    expect(marketSignal(row(8, [3, 5, 4], [7, 8]))).toBe('bull');
    expect(marketSignal(row(7, [1, 3, 2], [7, 6]))).toBe('bull');
  });
  it('zona no meio das 3 mais ativas fica sem sinal', () => {
    expect(marketSignal(row(5, [4, 6, 7], [5, 1]))).toBeUndefined();
    expect(marketSignal(row(5, [3, 8, 6], [5, 1]))).toBeUndefined();
  });
  it('zona igual a uma das 3 mais ativas fica sem sinal', () => {
    expect(marketSignal(row(4, [4, 6, 7], [4, 1]))).toBeUndefined();
    expect(marketSignal(row(7, [4, 6, 7], [7, 1]))).toBeUndefined();
    expect(marketSignal(row(6, [4, 6, 7], [6, 1]))).toBeUndefined();
  });
  it('zona abaixo ou acima das 3 mais ativas, mas fora das 2 menos ativas, fica sem sinal', () => {
    expect(marketSignal(row(2, [5, 4, 6], [1, 3]))).toBeUndefined();
    expect(marketSignal(row(8, [3, 5, 4], [6, 7]))).toBeUndefined();
  });
  it('dados incompletos ficam sem sinal', () => {
    expect(marketSignal(row(undefined, [5, 4, 6], [2, 1]))).toBeUndefined();
    expect(marketSignal(row(2, undefined, [2, 1]))).toBeUndefined();
    expect(marketSignal(row(2, [5, 4, 6], undefined))).toBeUndefined();
    expect(marketSignal(row(2, [5, 4], [2, 1]))).toBeUndefined();
    expect(marketSignal(row(2, [5, 4, 6], [2]))).toBeUndefined();
    expect(marketSignal(row(2, [], []))).toBeUndefined();
    expect(marketSignal(row(2, [5, 4, 9], [2, 1]))).toBeUndefined();
    expect(marketSignal(row(0, [5, 4, 6], [0, 1]))).toBeUndefined();
  });
  it('linhas carregando, com erro ou indisponíveis ficam sem sinal', () => {
    for (const status of ['loading', 'error', 'unavailable'] as const) {
      expect(marketSignal(row(2, [5, 4, 6], [2, 1], { status }))).toBeUndefined();
      expect(marketSignal(row(8, [3, 5, 4], [7, 8], { status }))).toBeUndefined();
    }
  });
  it('a ordem das listas não importa e a linha não é alterada', () => {
    const r = row(2, [6, 4, 5], [1, 2]);
    const copy = JSON.parse(JSON.stringify(r));
    expect(marketSignal(r)).toBe('bear');
    expect(r).toEqual(copy);
    expect(marketSignal(row(8, [4, 5, 3], [8, 7]))).toBe('bull');
  });
  it('dicas, ícones SVG e valor de ordenação', () => {
    expect(SIGNAL_TOOLTIPS.bear).toBe('Urso: indica venda');
    expect(SIGNAL_TOOLTIPS.bull).toBe('Touro: indica compra');
    expect(SIGNAL_ICONS.bear).toMatch(/^<svg /);
    expect(SIGNAL_ICONS.bull).toMatch(/^<svg /);
    expect(SIGNAL_ICONS.bear).toContain('#ef5350');
    expect(SIGNAL_ICONS.bull).toContain('#26a69a');
    expect(signalSortValue('bear')).toBe(0);
    expect(signalSortValue('bull')).toBe(1);
    expect(signalSortValue(undefined)).toBeUndefined();
    expect(SORT_KEYS).toContain('signal');
  });
});

describe('ordenação pela coluna "Sinal"', () => {
  const rows: MonitorRow[] = [
    { ...row(5, [4, 6, 7], [5, 1]), symbol: 'MIDUSDT' },
    { ...row(8, [3, 5, 4], [7, 8]), symbol: 'BULLUSDT' },
    { symbol: 'LOADUSDT', status: 'loading' },
    { ...row(2, [5, 4, 6], [2, 1]), symbol: 'BEARUSDT' },
    { ...row(8, [2, 4, 3], [8, 7]), symbol: 'BULL2USDT' },
  ];
  const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);
  it('crescente: Urso, Touro, sem sinal no fim', () => {
    expect(syms(sortRows(rows, 'signal', 'asc'))).toEqual(['BEARUSDT', 'BULL2USDT', 'BULLUSDT', 'LOADUSDT', 'MIDUSDT']);
  });
  it('decrescente: Touro, Urso, sem sinal no fim', () => {
    expect(syms(sortRows(rows, 'signal', 'desc'))).toEqual(['BULL2USDT', 'BULLUSDT', 'BEARUSDT', 'LOADUSDT', 'MIDUSDT']);
  });
});

describe('coluna "Sinal" na tela', () => {
  const root = path.resolve(__dirname, '..');
  const html = readFileSync(path.join(root, 'static/index.html'), 'utf8');
  const renderer = readFileSync(path.join(root, 'app/renderer/renderer.ts'), 'utf8');
  it('cabeçalho "Sinal" fica entre "Acumulação" e "Detalhe" e é ordenável', () => {
    const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));
    expect(head.indexOf('Acumulação')).toBeLessThan(head.indexOf('>Sinal '));
    expect(head.indexOf('>Sinal ')).toBeLessThan(head.indexOf('>Detalhe<'));
    expect(head).toContain('<th data-key="signal" class="sortable center"');
  });
  it('cada linha tem 13 células (com "#" da spec 0042), com o sinal entre "Acumulação" e "Detalhe"', () => {
    expect(renderer).toContain('Array.from({ length: 13 }');
    expect(renderer).toContain('const [idx, sym, change, btc, zone, zoneVar, most, least, extreme, since, signal, eye, probability] = cells;');
    expect(renderer).toContain('td.colSpan = 13;');
    expect(renderer).toContain('setSignal(v.signal, marketSignal(row))');
  });
});

describe('ícones geométricos/facetados da coluna "Sinal" (spec 0022)', () => {
  const icons = [SIGNAL_ICONS.bear, SIGNAL_ICONS.bull];
  it('mantêm viewBox 32x32, tamanho 22x22 e marcação acessível', () => {
    for (const icon of icons) {
      expect(icon.startsWith('<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"')).toBe(true);
      expect(icon.endsWith('</svg>')).toBe(true);
    }
  });
  it('mantêm as cores do Urso (#ef5350) e do Touro (#26a69a)', () => {
    expect(SIGNAL_ICONS.bear).toContain('fill="#ef5350"');
    expect(SIGNAL_ICONS.bull).toContain('fill="#26a69a"');
    expect(SIGNAL_ICONS.bear).not.toContain('#26a69a');
    expect(SIGNAL_ICONS.bull).not.toContain('#ef5350');
  });
  it('são silhuetas sólidas com recortes (fill-rule evenodd), sem cor de fundo fixa', () => {
    for (const icon of icons) {
      expect(icon).toContain('<path fill-rule="evenodd"');
      expect((icon.match(/<path /g) ?? []).length).toBe(1);
      expect(icon).not.toContain('#131722');
      expect(icon).not.toContain('#1b1f2a');
    }
  });
  it('não têm mais os traços fofos antigos: olhos redondos, focinho claro e orelhas redondas', () => {
    for (const icon of icons) {
      expect(icon).not.toContain('<circle');
      expect(icon).not.toContain('<ellipse');
      expect(icon).not.toContain('#f3d6d4');
      expect(icon).not.toContain('#d4efe9');
    }
  });
  it('são exatamente os SVGs da Opção 1 aprovada', () => {
    const bearPath = 'M5.2 9.4 A3.2 3.2 0 0 1 10.8 6.6 L12.4 7 L19.6 7 L21.2 6.6 A3.2 3.2 0 0 1 26.8 9.4';
    const bullPath = 'M1 3 L7.6 5.6 L11 8.4 L21 8.4 L24.4 5.6 L31 3 L28.8 7.8 L24.6 11.2';
    expect(SIGNAL_ICONS.bear).toContain(bearPath);
    expect(SIGNAL_ICONS.bull).toContain(bullPath);
    expect(SIGNAL_ICONS.bear).not.toBe(SIGNAL_ICONS.bull);
  });
});
