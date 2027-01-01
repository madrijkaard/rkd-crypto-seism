import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0042: coluna "#" com a numeração das linhas exibidas, à esquerda de "Par",
// e texto de status sem "N ok", "N indisponíveis" e "N candles".

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));

describe('spec 0042: coluna de numeração "#"', () => {
  it('coloca o cabeçalho "#" antes de "Par", sem ordenação', () => {
    const idx = head.indexOf('<th class="col-index num"');
    const symbol = head.indexOf('<th data-key="symbol"');
    expect(idx).toBeGreaterThan(-1);
    expect(symbol).toBeGreaterThan(idx);
    const tag = head.slice(idx, head.indexOf('>', idx));
    expect(tag).not.toContain('data-key');
    expect(tag).not.toContain('sortable');
    expect(head).toMatch(/<th class="col-index num"[^>]*>#<\/th>/);
  });

  it('o cabeçalho passa a ter 13 colunas e as chaves de ordenação não mudam', () => {
    expect(head.match(/<th[ >]/g)).toHaveLength(13);
    const keys = Array.from(head.matchAll(/data-key="([^"]+)"/g)).map((m) => m[1]);
    expect(keys).toEqual(['symbol', 'dailyChange', 'btcChange', 'zone', 'zoneVariation', 'mostActive', 'leastActive', 'lastExtreme', 'sinceExtreme', 'signal']);
  });

  it('cada linha tem 13 células, com a numeração como primeira', () => {
    expect(renderer).toContain('Array.from({ length: 13 }');
    expect(renderer).toContain('const [idx, sym, change, btc, zone, zoneVar, most, least, extreme, since, signal, eye, probability] = cells;');
    expect(renderer).toContain("idx.className = 'col-index num';");
    expect(renderer).toContain('return { tr, index: idx, symbol: sym,');
    expect(renderer).toContain('index: HTMLTableCellElement;');
  });

  it('a linha "Nenhuma paridade encontrada" ocupa as 13 colunas', () => {
    expect(renderer).toContain('td.colSpan = 13;');
    expect(renderer).not.toContain('td.colSpan = 11;');
  });

  it('CSS estiliza a coluna "#" de forma discreta', () => {
    expect(css).toMatch(/th\.col-index,\s*td\.col-index\s*\{[^}]*color:\s*var\(--muted\)/);
    expect(css).toMatch(/th\.col-index,\s*td\.col-index\s*\{[^}]*text-align:\s*right/);
  });
});

describe('spec 0042: numeração das linhas exibidas', () => {
  const start = renderer.indexOf('if (!noResults) {');
  const block = renderer.slice(start, renderer.indexOf('}', renderer.indexOf('});', start)) + 1);

  it('preenche a coluna "#" das linhas visíveis (spec 0098: posição original por marketcap)', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toContain('visible.forEach((row, i) => {');
    expect(block).toContain('views.get(row.symbol)!.index');
    expect(block).toContain('String(marketCapRanks.get(row.symbol) ?? i + 1)');
    expect(block).not.toContain('const text = String(i + 1);');
  });

  it('roda depois de montar visible e a cada desenho, fora do bloco que só roda quando a ordem muda', () => {
    const visibleAt = renderer.indexOf('const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);');
    const reorderAt = renderer.indexOf("if (order.join('|') !== currentOrder.join('|')) {");
    expect(start).toBeGreaterThan(visibleAt);
    expect(start).toBeGreaterThan(reorderAt);
    const between = renderer.slice(reorderAt, start);
    // o bloco de reordenação termina antes da numeração
    expect(between).toContain('currentOrder = order;');
  });
});

describe('spec 0042: texto de status simplificado', () => {
  it('não mostra mais "N ok", "N indisponíveis" e "N candles"', () => {
    expect(renderer).not.toContain("ok + ' ok'");
    expect(renderer).not.toContain("unav + ' indisponíveis'");
    expect(renderer).not.toContain("snap.candleCount + ' candles");
    expect(renderer).not.toContain("const parts = [ok + ' ok', unav + ' indisponíveis'];");
  });

  it('mantém atualização, último ciclo e os avisos de exceção', () => {
    expect(renderer).toContain("parts.push('atualização a cada ' + snap.pollIntervalSeconds + ' s');");
    expect(renderer).toContain("if (snap.lastCycleAt) parts.push('último ciclo ' + new Date(snap.lastCycleAt).toLocaleTimeString());");
    expect(renderer).toContain("if (err) parts.push(err + ' com erro');");
    expect(renderer).toContain("if (snap.pausedUntil) parts.push('⏸ pausa por limite da exchange até '");
    expect(renderer).toContain("statusLabel.textContent = parts.join(' · ');");
    expect(renderer).toContain("statusLabel.textContent = 'Erro na tela: ' + String(err);");
  });

  it('"último ciclo" só entra quando existe horário, então antes do primeiro ciclo fica só a atualização', () => {
    const upd = renderer.indexOf("parts.push('atualização a cada '");
    const last = renderer.indexOf("if (snap.lastCycleAt) parts.push('último ciclo '");
    expect(upd).toBeGreaterThan(-1);
    expect(last).toBeGreaterThan(upd);
  });
});
