import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ACCUMULATION_ICON } from '../app/shared/accumulation-icon';
import { EXPECTATION_RESERVOIR_ICON as icon } from '../app/shared/expectation-reservoir-icon';
import { EXPECTATION_LEVEL_COUNT, expectationReservoirEntries, expectationReservoirMeta } from '../app/shared/expectation-reservoir';
import { layoutReservoir, reservoirMeta } from '../app/shared/reservoir-layout';
import type { MonitorRow } from '../app/shared/monitor-types';

// Spec 0126: novo ícone e cabeçalho simplificado da "Acumulação em 2 Zonas mais Ativas".

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');

const all = (s: string, re: RegExp) => s.match(re) ?? [];
const at = new Date(2026, 11, 31, 18, 43, 15).getTime();

describe('spec 0126: ícone', () => {
  it('muda somente as linhas paralelas e o identificador do gradiente do ícone de 3 zonas', () => {
    const restored = icon
      .split('stroke="#4dabff"').join('stroke="#f0b90b"')
      .split('expectation-band-0126').join('lateral-band-0043');
    expect(restored).toBe(ACCUMULATION_ICON);
    expect(icon).toMatch(/^<svg [^>]*width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">/);
  });

  it('pinta de azul somente as duas linhas paralelas', () => {
    const lines = all(icon, /<line [^>]*>/g);
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toContain('stroke="#4dabff"');
    expect(all(icon, /#4dabff/g)).toHaveLength(2);
  });

  it('mantém a faixa translúcida âmbar do ícone original', () => {
    const stops = all(icon, /<stop [^>]*>/g);
    expect(stops).toEqual([
      '<stop offset="0" stop-color="#f0b90b" stop-opacity="0.55"/>',
      '<stop offset="0.5" stop-color="#f0b90b" stop-opacity="0.10"/>',
      '<stop offset="1" stop-color="#f0b90b" stop-opacity="0.55"/>',
    ]);
    expect(stops).toEqual(all(ACCUMULATION_ICON, /<stop [^>]*>/g));
  });

  it('mantém o ziguezague e os pontos claros', () => {
    expect(all(icon, /<polyline [^>]*>/g)).toEqual(all(ACCUMULATION_ICON, /<polyline [^>]*>/g));
    expect(icon).toMatch(/<polyline [^>]*stroke="#d1d4dc"/);
    expect(icon).toContain('<g fill="#d1d4dc">');
    expect(all(icon, /<circle [^>]*>/g)).toEqual(all(ACCUMULATION_ICON, /<circle [^>]*>/g));
    expect(all(icon, /<circle [^>]*>/g)).toHaveLength(7);
  });

  it('mantém o ícone de 3 zonas âmbar e separa os gradientes dos dois ícones', () => {
    const original = all(ACCUMULATION_ICON, /<line [^>]*>/g);
    expect(original).toHaveLength(2);
    for (const line of original) expect(line).toContain('stroke="#f0b90b"');
    expect(ACCUMULATION_ICON).not.toContain('#4dabff');

    const id = (s: string) => s.match(/<linearGradient id="([^"]+)"/)?.[1];
    expect(id(ACCUMULATION_ICON)).toBe('lateral-band-0043');
    expect(id(icon)).toBe('expectation-band-0126');
    for (const s of [ACCUMULATION_ICON, icon]) expect(s).toContain('fill="url(#' + id(s) + ')"');
    expect(icon).not.toContain('lateral-band-0043');
  });

  it('remove a bola de cristal e insere cada ícone somente no seu botão', () => {
    for (const old of ['expectation-crystal', 'radialGradient', '#c4b5fd', '#6366f1', '#1e1b4b']) {
      expect(icon).not.toContain(old);
    }
    expect(renderer).toContain("const expectationIcon = $<HTMLSpanElement>('#market-expectation-icon');");
    expect(all(renderer, /expectationIcon\.innerHTML\s*=/g)).toHaveLength(1);
    expect(renderer).toContain('expectationIcon.innerHTML = EXPECTATION_RESERVOIR_ICON;');
    expect(html).toContain('<span id="market-expectation-icon" class="signal-share-icon"></span><span id="market-expectation-pct" class="signal-share-pct"><span class="accumulation-count-top">—</span><span class="accumulation-count-separator"> / </span><span class="accumulation-count-bottom">—</span></span></button>');

    const start = html.indexOf('id="expectation-reservoir-modal"');
    const head = html.slice(start, html.indexOf('id="expectation-reservoir-body"'));
    expect(head).toContain('Acumulação em 2 Zonas mais Ativas');
    expect(head).toContain('<span id="expectation-reservoir-meta" class="reservoir-meta"></span>');
    expect(head).not.toContain('<svg');
  });
});

describe('spec 0126: cabeçalho', () => {
  it('mostra tempo gráfico, paridades e último ciclo, sem contagem por compartimento', () => {
    const meta = expectationReservoirMeta('15m', 77, at);
    expect(meta).toBe('15m · 77 paridades · último ciclo ' + new Date(at).toLocaleTimeString());
    expect(meta).not.toMatch(/[()]|acima|no meio|abaixo|cripto/);
  });

  it('usa singular somente para 1 e omite o último ciclo quando ele não existe', () => {
    expect(expectationReservoirMeta('15m', 0)).toBe('15m · 0 paridades');
    expect(expectationReservoirMeta('1h', 1)).toBe('1h · 1 paridade');
    expect(expectationReservoirMeta('15m', 2)).toBe('15m · 2 paridades');
    for (const n of [0, 1, 2, 77]) {
      expect(expectationReservoirMeta('15m', n)).toBe(reservoirMeta('15m', n));
      expect(expectationReservoirMeta('15m', n, at)).toBe(reservoirMeta('15m', n, at));
    }
  });

  it('o renderer monta o cabeçalho com o total da tela', () => {
    expect(all(renderer, /expectationReservoirMeta\(/g)).toHaveLength(1);
    expect(renderer).toContain('expectationReservoirMeta(snap.timeframe, entries.length, snap.lastCycleAt)');
    expect(renderer).toContain('if (expectationMetaEl.textContent !== meta) expectationMetaEl.textContent = meta;');
  });

  it('mantém as contagens laterais de cada compartimento', () => {
    const row = (symbol: string, zone: number) =>
      ({ symbol, status: 'ok', zone, mostActiveZones: [4, 5, 1] }) as MonitorRow;
    const rows = [
      row('SOLUSDT', 7), row('ADAUSDT', 2), row('ADA2USDT', 3),
      row('LINKUSDT', 4), row('XRPUSDT', 8), row('ZECUSDT', 2),
    ];
    const entries = expectationReservoirEntries(rows);
    expect(entries).toHaveLength(6);
    const layout = layoutReservoir(entries, { width: 900, height: 600 }, EXPECTATION_LEVEL_COUNT, 84);
    expect(layout.counts).toEqual([3, 1, 2]);
    expect(expectationReservoirMeta('15m', entries.length)).toBe('15m · 6 paridades');
    expect(renderer).toContain('const el = expectationCountEls.get(level)!;');
    expect(renderer).toContain('const text = String(layout.counts[level - 1]);');
  });
});
