import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0041: os 5 ícones de percentuais na linha de status, na ordem
// compra (Touro), venda (Urso), Suporte, Resistência e previsão do tempo.

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

const toolbar = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));
const status = html.slice(html.indexOf('<div class="status">'), html.indexOf('<div class="filter">'));

// Spec 0043: Lateralização entrou entre Resistência e a previsão do tempo.
// Spec 0044: Sobrecomprado e Sobrevendido entraram entre a Lateralização e a previsão do tempo.
// Spec 0048: Zona de Acumulação (mola) entrou à esquerda da previsão do tempo, e a Lateralização foi para a esquerda dela.
const IDS = ['market-bull', 'market-bear', 'market-support', 'market-resistance', 'market-oversold', 'market-overbought', 'market-accumulation', 'market-weather'];

describe('spec 0041: os 5 ícones na linha de status', () => {
  it('coloca os 5 ícones em #status-levels, dentro de .status, depois de #status-label', () => {
    const start = html.indexOf('<div class="status">');
    expect(start).toBeGreaterThan(-1);
    const label = status.indexOf('id="status-label"');
    const levelsStart = status.indexOf('<div id="status-levels" class="status-levels">');
    const levelsEnd = status.indexOf('</div>', levelsStart);
    expect(label).toBeGreaterThan(-1);
    expect(levelsStart).toBeGreaterThan(label);
    const levels = status.slice(levelsStart, levelsEnd);
    for (const id of IDS) expect(levels).toContain('id="' + id + '"');
  });

  it('mantém a ordem exata: compra, venda, Suporte, Resistência, Lateralização, previsão do tempo', () => {
    const pos = IDS.map((id) => status.indexOf('id="' + id + '"'));
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    for (let i = 1; i < pos.length; i++) expect(pos[i]).toBeGreaterThan(pos[i - 1]);
  });

  it('cada id aparece uma única vez, com o filho -icon (e -pct, exceto os botões sem percentual da spec 0044)', () => {
    for (const id of IDS) {
      expect(html.match(new RegExp('id="' + id + '"', 'g'))).toHaveLength(1);
      expect(html).toContain('id="' + id + '-icon"');
      // Spec 0068 e 0069: todos os indicadores com percentual, inclusive a Lateralização.
      expect(html).toContain('id="' + id + '-pct"');
    }
  });

  it('preserva classe, role, title e aria-label de cada ícone', () => {
    // Spec 0116: Touro e Urso passaram a ser botões alternáveis.
    for (const [id, cls, kind] of [['market-bull', 'bull-toggle', 'compra'], ['market-bear', 'bear-toggle', 'venda']]) {
      const tip = 'Calculando… · Filtrar criptos com sinal de ' + kind;
      expect(status).toContain(
        '<button type="button" id="' + id + '" class="signal-share signal-toggle ' + cls + '" aria-pressed="false" aria-controls="rows" title="' + tip + '" aria-label="' + tip + '">',
      );
    }
    expect(status).toContain(
      '<button type="button" id="market-weather" class="weather weather-toggle" title="Calculando…" aria-label="Calculando…" aria-haspopup="dialog" aria-controls="reservoir-modal">',
    );
  });

  it('a barra de cima não contém mais os 5 ícones nem o bloco .market-signals', () => {
    for (const id of IDS) expect(toolbar).not.toContain('id="' + id + '"');
    expect(html).not.toContain('class="market-signals"');
  });

  it('CSS: remove .market-signals e mantém .status e .status-levels', () => {
    expect(css).not.toMatch(/\.market-signals\s*\{/);
    expect(css).toMatch(/\.status\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.status\s*\{[^}]*align-items:\s*center/);
    expect(css).toMatch(/\.status-levels\s*\{[^}]*margin-left:\s*auto/);
    expect(css).toMatch(/\.status-levels\s*\{[^}]*gap:\s*16px/);
  });

  it('CSS: o percentual do tempo mantém 13 px na linha de status', () => {
    expect(css).toMatch(/\.status-levels\s+\.signal-share-pct\s*\{[^}]*font-size:\s*13px/);
    expect(css).toMatch(/\.status-levels\s+#market-weather-pct\s*\{[^}]*font-size:\s*13px/);
  });

  it('renderer continua buscando os ícones por id e chamando os cálculos com snap.rows', () => {
    for (const id of IDS) expect(renderer).toContain("'#" + id + "'");
    expect(renderer).toContain("'#status-label'");
    expect(renderer).toContain('renderSignalShare(snap.rows);');
    expect(renderer).toContain('renderSupportResistance(snap.rows);');
    expect(renderer).toContain('renderWeather(snap.rows);');
    expect(renderer).toContain('bullIcon.innerHTML = SIGNAL_ICONS.bull;');
    expect(renderer).toContain('bearIcon.innerHTML = SIGNAL_ICONS.bear;');
    expect(renderer).toContain('supportIcon.innerHTML = SUPPORT_RESISTANCE_ICONS.support;');
    expect(renderer).toContain('resistanceIcon.innerHTML = SUPPORT_RESISTANCE_ICONS.resistance;');
  });

  it('renderer mantém a montagem do texto de status (simplificado pela spec 0042)', () => {
    expect(renderer).toContain("parts.push('atualização a cada ' + snap.pollIntervalSeconds + ' s');");
    expect(renderer).toContain("statusLabel.textContent = parts.join(' · ');");
  });
});
