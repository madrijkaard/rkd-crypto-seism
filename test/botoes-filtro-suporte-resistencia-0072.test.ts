import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  filterSupportResistance,
  isResistanceCandidate,
  isSupportCandidate,
  supportResistanceShare,
  SR_FILTER_HINT,
} from '../app/shared/support-resistance-share';
import { filterRows } from '../app/shared/table-filter';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

// Spec 0072: botões de filtro de Suporte e Resistência na linha de status.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

const row = (symbol: string, zone: number, mostActiveZones: number[], leastActiveZones: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone,
  mostActiveZones,
  leastActiveZones,
});

const support = row('SUPUSDT', 8, [7, 3, 2], [1, 4]);
const support2 = row('KITEUSDT', 8, [6, 2, 5], [1, 8]);
const resistance = row('BCHUSDT', 1, [7, 3, 2], [8, 1]);
const resistance2 = row('RES2USDT', 1, [4, 5, 6], [7, 8]);
const bull = row('FFUSDT', 8, [7, 6, 5], [1, 8]);
const bear = row('BEARUSDT', 1, [4, 5, 6], [1, 8]);
const middle = row('MIDUSDT', 5, [3, 4, 6], [1, 8]);
const notOk = (symbol: string, st: RowStatus): MonitorRow => ({ ...support, symbol, status: st });

const ALL = [support, support2, resistance, resistance2, bull, bear, middle];
const syms = (rows: readonly MonitorRow[]) => rows.map((r) => r.symbol);

describe('spec 0072: botões clicáveis de Suporte e Resistência', () => {
  it('são <button type="button"> com aria-pressed="false" e mantêm ícone e percentual', () => {
    expect(status).toContain(
      '<button type="button" id="market-support" class="signal-share sr-toggle support-toggle" aria-pressed="false" title="Calculando…" aria-label="Calculando…"><span id="market-support-icon" class="signal-share-icon"></span><span id="market-support-pct" class="signal-share-pct">—</span></button>',
    );
    expect(status).toContain(
      '<button type="button" id="market-resistance" class="signal-share sr-toggle resistance-toggle" aria-pressed="false" title="Calculando…" aria-label="Calculando…"><span id="market-resistance-icon" class="signal-share-icon"></span><span id="market-resistance-pct" class="signal-share-pct">—</span></button>',
    );
    expect(status).not.toContain('<span id="market-support"');
    expect(status).not.toContain('<span id="market-resistance"');
  });

  it('Touro e Urso são botões de filtro independentes (spec 0116)', () => {
    for (const [id, cls] of [['market-bull', 'bull-toggle'], ['market-bear', 'bear-toggle']]) {
      expect(status).toContain('<button type="button" id="' + id + '" class="signal-share signal-toggle ' + cls + '" aria-pressed="false"');
    }
  });

  it('mantêm as posições 3 e 4 na linha de status', () => {
    const ids = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold', 'market-overbought', 'market-accumulation', 'market-weather'];
    const pos = ids.map((id) => status.indexOf('id="' + id + '"'));
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
  });

  it('CSS: cursor pointer, hover, foco e estado ativo nas cores de cada ícone', () => {
    expect(css).toMatch(/\.sr-toggle \{[^}]*cursor: pointer/);
    expect(css).toContain('.support-toggle:hover');
    expect(css).toContain('.resistance-toggle:hover');
    expect(css).toMatch(/\.support-toggle\.active, \.support-toggle\[aria-pressed="true"\] \{[^}]*border-color: #26a69a/);
    expect(css).toMatch(/\.resistance-toggle\.active, \.resistance-toggle\[aria-pressed="true"\] \{[^}]*border-color: #ef5350/);
    expect(css).toContain('.sr-toggle:focus-visible');
  });
});

describe('spec 0072: filtro por Suporte e Resistência', () => {
  it('sem filtro ligado, devolve as linhas sem alteração', () => {
    const rows = [...ALL, notOk('L', 'loading')];
    expect(filterSupportResistance(rows, false, false)).toEqual(rows);
  });

  it('Suporte mantém exatamente as paridades contadas no percentual de Suporte', () => {
    const out = filterSupportResistance(ALL, true, false);
    expect(syms(out)).toEqual(['SUPUSDT', 'KITEUSDT']);
    expect(out.every(isSupportCandidate)).toBe(true);
    expect(out.length).toBe(supportResistanceShare(ALL).supportCount);
  });

  it('Resistência mantém exatamente as paridades contadas no percentual de Resistência', () => {
    const out = filterSupportResistance(ALL, false, true);
    expect(syms(out)).toEqual(['BCHUSDT', 'RES2USDT']);
    expect(out.every(isResistanceCandidate)).toBe(true);
    expect(out.length).toBe(supportResistanceShare(ALL).resistanceCount);
  });

  it('os dois ligados mantêm Suporte ou Resistência (OU)', () => {
    const out = filterSupportResistance(ALL, true, true);
    expect(syms(out)).toEqual(['SUPUSDT', 'KITEUSDT', 'BCHUSDT', 'RES2USDT']);
  });

  it('linhas não ok nunca entram', () => {
    const rows = [support, resistance, notOk('L', 'loading'), notOk('U', 'unavailable'), notOk('E', 'error')];
    expect(syms(filterSupportResistance(rows, true, true))).toEqual(['SUPUSDT', 'BCHUSDT']);
  });

  it('não altera as linhas recebidas', () => {
    const rows = [...ALL];
    const copy = JSON.stringify(rows);
    filterSupportResistance(rows, true, true);
    expect(JSON.stringify(rows)).toBe(copy);
  });

  it('combina com a busca por paridade com lógica E', () => {
    const out = filterSupportResistance(filterRows(ALL, 'kite'), true, false);
    expect(syms(out)).toEqual(['KITEUSDT']);
    expect(filterSupportResistance(filterRows(ALL, 'bch'), true, false)).toEqual([]);
  });
});

describe('spec 0072: renderer', () => {
  it('tipa os botões como HTMLButtonElement e mantém os estados', () => {
    expect(renderer).toContain("const supportBox = $<HTMLButtonElement>('#market-support');");
    expect(renderer).toContain("const resistanceBox = $<HTMLButtonElement>('#market-resistance');");
    expect(renderer).toContain('let supportOnly = false;');
    expect(renderer).toContain('let resistanceOnly = false;');
  });

  it('cada clique alterna o próprio filtro e redesenha', () => {
    expect(renderer).toContain('supportOnly = !supportOnly;');
    expect(renderer).toContain('resistanceOnly = !resistanceOnly;');
    expect(renderer).toContain('supportBox.addEventListener(\'click\'');
    expect(renderer).toContain('resistanceBox.addEventListener(\'click\'');
    expect(renderer).toContain("supportBox.setAttribute('aria-pressed', String(supportOnly));");
    expect(renderer).toContain("resistanceBox.classList.toggle('active', resistanceOnly);");
    expect(renderer).toContain('syncSupportResistanceButtons();');
  });

  it('aplica o filtro depois dos demais e inclui os novos estados em filterActive', () => {
    expect(renderer).toContain('const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);');
    expect(renderer).toContain('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);');
    expect(renderer).toContain('|| overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;');
  });

  it('as dicas ganham a ação de clique quando há dados', () => {
    expect(SR_FILTER_HINT).toBe(' · clique para filtrar a tabela');
    expect(renderer).toContain("const hint = share.total === 0 ? '' : SR_FILTER_HINT;");
    expect(renderer).toContain('setTip(supportBox, supportShareTooltip(share) + hint);');
    expect(renderer).toContain('setTip(resistanceBox, resistanceShareTooltip(share) + hint);');
    expect(renderer).toContain('renderSupportResistance(snap.rows);');
  });
});
