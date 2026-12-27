import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  VS_BTC_MARKETCAP_LIMIT,
  VS_BTC_TOP_LIMIT,
  topVsBtcEntries,
  vsBtcChartEmptyMessage,
  vsBtcChartMeta,
  vsBtcBarTooltip,
} from '../app/shared/vs-btc-bar-chart';
import type { MonitorRow } from '../app/shared/monitor-types';
import type { MarketCaps } from '../app/shared/market-cap-sort';

// Spec 0102: modal "Top 50 Marketcap vs BTC" — recorte das 50 maiores criptos por marketcap antes do ranking vs BTC.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const row = (symbol: string, btcChangePct: number | undefined, over: Partial<MonitorRow> = {}): MonitorRow =>
  ({ symbol, status: 'ok', btcChangePct, btcChangeSource: 'pair', ...over }) as MonitorRow;

const pad = (i: number) => String(i).padStart(2, '0');

/**
 * BTC (referência, maior marketcap) + 59 altcoins M01..M59 em ordem decrescente de marketcap.
 * Ranking de marketcap: BTC = 1, M01 = 2, ..., M49 = 50, M50 = 51, ...
 */
function fixture(): { rows: MonitorRow[]; caps: MarketCaps } {
  const rows: MonitorRow[] = [row('BTCUSDT', 0, { btcChangeSource: 'reference' })];
  const caps: MarketCaps = { BTCUSDT: 1_000_000_000_000 };
  for (let i = 1; i <= 59; i++) {
    rows.push(row('M' + pad(i) + 'USDT', i / 10, { lastExtreme: i % 2 ? 'top' : 'bottom' }));
    caps['M' + pad(i) + 'USDT'] = 900_000_000_000 - i * 1_000_000_000;
  }
  return { rows, caps };
}

const rule = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('spec 0102: limites', () => {
  it('VS_BTC_MARKETCAP_LIMIT é 50 e VS_BTC_TOP_LIMIT acompanha', () => {
    expect(VS_BTC_MARKETCAP_LIMIT).toBe(50);
    expect(VS_BTC_TOP_LIMIT).toBe(VS_BTC_MARKETCAP_LIMIT);
  });
});

describe('spec 0102: recorte das Top 50 por marketcap antes do ranking vs BTC', () => {
  // Spec 0103: o BTC (#1) é retirado antes do recorte, então as 50 maiores restantes são M01..M50 (ranks 2..51).
  it('exclui cripto fora das 50 maiores por marketcap mesmo com vs BTC muito alto', () => {
    const { rows, caps } = fixture();
    const boosted = rows.map((r) => (r.symbol === 'M55USDT' || r.symbol === 'M51USDT' ? { ...r, btcChangePct: 90 } : r));
    const { entries } = topVsBtcEntries(boosted, caps);
    const syms = entries.map((e) => e.symbol);
    expect(syms).not.toContain('M55USDT');
    expect(syms).not.toContain('M51USDT');
    expect(syms).toContain('M50USDT');
    expect(entries.every((e) => (e.marketCapRank ?? 99) <= 51)).toBe(true);
  });

  // Spec 0103: todas as barras do recorte aparecem, inclusive zero e negativas.
  it('inclui todas as do recorte, inclusive vs BTC zero e negativo, em ordem decrescente de vs BTC', () => {
    const { rows, caps } = fixture();
    const mixed = rows.map((r) => (r.symbol === 'M10USDT' ? { ...r, btcChangePct: -2 } : r.symbol === 'M20USDT' ? { ...r, btcChangePct: 0 } : r));
    const { entries, positiveCount, universeCount } = topVsBtcEntries(mixed, caps);
    // M01..M50 estão no recorte (ranks 2..51); M10 negativa e M20 zero continuam.
    expect(entries).toHaveLength(50);
    expect(positiveCount).toBe(48);
    expect(universeCount).toBe(50);
    for (let i = 1; i < entries.length; i++) expect(entries[i - 1].pct).toBeGreaterThanOrEqual(entries[i].pct);
    expect(entries[0].symbol).toBe('M50USDT');
    expect(entries[48].symbol).toBe('M20USDT');
    expect(entries[49].symbol).toBe('M10USDT');
  });

  it('exclui a referência BTC (#1 em marketcap) sem erro', () => {
    const { rows, caps } = fixture();
    const withBtc = rows.map((r) => (r.symbol === 'BTCUSDT' ? { ...r, btcChangePct: 5 } : r));
    const { entries } = topVsBtcEntries(withBtc, caps);
    expect(entries.map((e) => e.symbol)).not.toContain('BTCUSDT');
  });

  it('ignora linhas não ok dentro do recorte', () => {
    const { rows, caps } = fixture();
    const bad = rows.map((r) => (r.symbol === 'M05USDT' ? { ...r, status: 'error' as MonitorRow['status'] } : r));
    expect(topVsBtcEntries(bad, caps).entries.map((e) => e.symbol)).not.toContain('M05USDT');
  });

  it('registra marketCapRank (1..50) e preserva lastExtreme', () => {
    const { rows, caps } = fixture();
    const { entries } = topVsBtcEntries(rows, caps);
    const m49 = entries.find((e) => e.symbol === 'M49USDT')!;
    const m01 = entries.find((e) => e.symbol === 'M01USDT')!;
    expect(m49.marketCapRank).toBe(50);
    expect(m01.marketCapRank).toBe(2);
    expect(m01.lastExtreme).toBe('top');
    expect(entries.find((e) => e.symbol === 'M02USDT')!.lastExtreme).toBe('bottom');
  });

  it('universeCount é menor que 50 quando o snapshot tem menos paridades', () => {
    const { rows, caps } = fixture();
    const small = rows.slice(0, 11);
    const res = topVsBtcEntries(small, caps);
    // Spec 0103: universeCount é a quantidade de barras exibidas (BTC referência fora).
    expect(res.universeCount).toBe(10);
    expect(res.positiveCount).toBe(10);
  });

  it('desempata por marketcap decrescente e depois symbol crescente', () => {
    const rows = [row('ZZZUSDT', 3), row('AAAUSDT', 3), row('MMMUSDT', 3), row('BBBUSDT', 3)];
    const caps = { ZZZUSDT: 10, AAAUSDT: 10, MMMUSDT: 500 };
    expect(topVsBtcEntries(rows, caps).entries.map((e) => e.symbol)).toEqual(['MMMUSDT', 'AAAUSDT', 'ZZZUSDT', 'BBBUSDT']);
  });

  it('não altera as linhas recebidas', () => {
    const { rows, caps } = fixture();
    const copy = JSON.stringify(rows);
    topVsBtcEntries(rows, caps);
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe('spec 0102: atualização dinâmica', () => {
  it('recalcula o recorte quando o ranking de marketcap muda', () => {
    const { rows, caps } = fixture();
    const boosted = rows.map((r) => (r.symbol === 'M55USDT' ? { ...r, btcChangePct: 90 } : r));
    expect(topVsBtcEntries(boosted, caps).entries.map((e) => e.symbol)).not.toContain('M55USDT');
    // M55 passa a ser a maior altcoin por marketcap: entra no recorte e lidera o gráfico.
    const newCaps = { ...caps, M55USDT: 950_000_000_000 };
    const after = topVsBtcEntries(boosted, newCaps);
    expect(after.entries[0].symbol).toBe('M55USDT');
    expect(after.entries[0].marketCapRank).toBe(2);
    // Quem foi empurrado para fora das 50 maiores (sem contar o BTC) sai do gráfico.
    expect(after.entries.map((e) => e.symbol)).not.toContain('M50USDT');
    expect(after.entries).toHaveLength(50);
  });

  // Spec 0103: a cripto negativa continua no gráfico e muda de posição conforme o valor.
  it('reposiciona a cripto do recorte quando ela passa a ficar negativa/positiva vs BTC', () => {
    const { rows, caps } = fixture();
    const neg = rows.map((r) => (r.symbol === 'M30USDT' ? { ...r, btcChangePct: -1 } : r));
    const negRes = topVsBtcEntries(neg, caps);
    expect(negRes.entries.map((e) => e.symbol)).toContain('M30USDT');
    expect(negRes.entries[negRes.entries.length - 1].symbol).toBe('M30USDT');
    expect(negRes.positiveCount).toBe(49);
    const pos = neg.map((r) => (r.symbol === 'M30USDT' ? { ...r, btcChangePct: 50 } : r));
    const res = topVsBtcEntries(pos, caps);
    expect(res.entries[0].symbol).toBe('M30USDT');
    expect(res.positiveCount).toBe(50);
  });
});

describe('spec 0102: subtítulo, estado vazio e tooltip', () => {
  it('subtítulo usa positiveCount e universeCount', () => {
    // Spec 0103: "50 maiores por marketcap · 7 acima do BTC · 15m".
    expect(vsBtcChartMeta(50, 28, '15m')).toBe('50 maiores por marketcap · 28 acima do BTC · 15m');
    expect(vsBtcChartMeta(32, 5, '1h')).toBe('32 maiores por marketcap · 5 acima do BTC · 1h');
    expect(vsBtcChartMeta(50, 28, '')).toBe('50 maiores por marketcap · 28 acima do BTC');
  });

  it('mensagem do estado vazio', () => {
    expect(vsBtcChartEmptyMessage(true)).toBe('Carregando…');
    expect(vsBtcChartEmptyMessage(false)).toBe('Nenhuma cripto com variação vs BTC disponível no momento');
  });

  it('tooltip inclui Mcap #N junto de símbolo, vs BTC, variação do dia, zona e extremo', () => {
    const t = vsBtcBarTooltip({
      symbol: 'SOLUSDT',
      label: 'SOL',
      pct: 4.25,
      synthetic: false,
      dailyChangePct: 6.1,
      zone: 5,
      lastExtreme: 'top',
      marketCapRank: 6,
    });
    expect(t).toBe('SOLUSDT · Mcap #6 · vs BTC +4.25% · Variação do dia +6.10% · Zona Z5 · Extremo Topo');
  });

  it('tooltip omite Mcap quando marketCapRank é undefined', () => {
    expect(vsBtcBarTooltip({ symbol: 'SOLUSDT', label: 'SOL', pct: 4.25, synthetic: false })).toBe('SOLUSDT · vs BTC +4.25%');
  });
});

describe('spec 0102: HTML, CSS e renderer', () => {
  it('botão e título do modal dizem Top 50 Marketcap vs BTC', () => {
    expect(html).toContain('id="market-vs-btc" class="signal-share vs-btc-toggle" title="Top 50 Marketcap vs BTC · clique para abrir" aria-label="Top 50 Marketcap vs BTC · clique para abrir"');
    expect(html).toContain('<h2 id="vs-btc-chart-title">Top 50 Marketcap vs BTC</h2>');
    expect(html).not.toContain('Top 20 vs BTC · clique para abrir');
  });

  it('CSS define a área rolável horizontal com eixo Y fixo', () => {
    const scroll = rule('.vs-btc-scroll');
    expect(scroll).toContain('grid-column: 2');
    expect(scroll).toContain('grid-row: 1 / 3');
    expect(scroll).toContain('overflow-x: auto');
    expect(scroll).toContain('overflow-y: hidden');
    const inner = rule('.vs-btc-scroll-inner');
    expect(inner).toContain('min-width: 100%');
    expect(inner).toContain('width: max-content');
    expect(rule('.vs-btc-yaxis')).toContain('grid-column: 1');
  });

  it('CSS garante largura mínima por coluna nas barras e nos rótulos do eixo X', () => {
    expect(rule('.vs-btc-col')).toMatch(/min-width:\s*(var\(--vs-btc-col-min,\s*)?\d+px/);
    expect(rule('.vs-btc-xlabel')).toMatch(/min-width:\s*(var\(--vs-btc-col-min,\s*)?\d+px/);
    expect(rule('.vs-btc-col')).toContain('flex: 1 0');
    expect(rule('.vs-btc-xlabel')).toContain('flex: 1 0');
  });

  it('mantém as cores por extremo da spec 0101', () => {
    expect(rule('.vs-btc-bar--top')).toContain('#2563eb');
    expect(rule('.vs-btc-bar--bottom')).toContain('#ff9f1c');
  });

  it('renderer monta .vs-btc-scroll e passa a quantidade de barras e positiveCount ao subtítulo', () => {
    expect(renderer).toContain("vsBtcEl('div', 'vs-btc-scroll')");
    expect(renderer).toContain("vsBtcEl('div', 'vs-btc-scroll-inner')");
    expect(renderer).toContain('inner.append(plot, xlabels)');
    expect(renderer).toContain('chart.append(yaxis, scroll)');
    expect(renderer).toContain('vsBtcChartMeta(entries.length, positiveCount, snapshot.timeframe)');
    expect(renderer).toContain('vsBtcBarExtremeClass(e.lastExtreme)');
  });
});
