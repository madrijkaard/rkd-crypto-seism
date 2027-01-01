import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0138: tabela principal compacta e probabilidade somente com os percentuais.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const css = read('static', 'styles.css');
const html = read('static', 'index.html');
const cell = renderer.slice(renderer.indexOf('function updateProbabilityCell'), renderer.indexOf('function createView'));

describe('spec 0138: coluna Probabilidade somente com percentuais', () => {
  it('mostra somente os percentuais num botão nativo, com dica e rótulo acessível', () => {
    expect(cell).toContain("button = document.createElement('button');");
    expect(cell).toContain("button.type = 'button';");
    expect(cell).toContain('button.append(pct);');
    expect(cell).not.toContain('BTC_PANORAMA_ICON');
    expect(cell).not.toContain('signal-share-icon');
    expect(cell).toContain("up.className = 'panorama-share-up';");
    expect(cell).toContain("sep.className = 'panorama-share-separator';");
    expect(cell).toContain("down.className = 'panorama-share-down';");
    expect(cell).toContain('button.title = tip;');
    expect(cell).toContain("button.setAttribute('aria-label'");
    expect(renderer).toContain('openBtcPanorama(symbol, button);');
  });

  it('mantém destaque ao passar o mouse e contorno de foco', () => {
    expect(css).toMatch(/\.row-probability \{[^}]*cursor: pointer;[^}]*\}/);
    expect(css).toContain('.row-probability:hover { background: rgba(77, 171, 255, 0.12); }');
    expect(css).toContain('.row-probability:focus-visible { outline: 1px solid var(--accent); outline-offset: 1px; }');
    expect(css).not.toContain('.row-probability .signal-share-icon');
  });

  it('mantém — na linha do BTCUSDT e o ícone do botão da barra de status', () => {
    expect(cell).toContain("if (row.symbol === 'BTCUSDT')");
    expect(cell).toContain("td.replaceChildren(document.createTextNode('—'));");
    expect(html).toContain('<span id="market-panorama-icon" class="signal-share-icon"></span>');
    expect(renderer).toContain('panoramaIcon.innerHTML = BTC_PANORAMA_ICON;');
  });
});

describe('spec 0138: layout da tabela principal', () => {
  it('distribui as colunas conforme o conteúdo, sem largura mínima de 1500 px', () => {
    expect(css).toContain('table { width: 100%; border-collapse: collapse; }');
    expect(css).toContain('table { table-layout: auto; min-width: 0; --table-pad-x: 6px; }');
    expect(css).not.toContain('1500px');
    expect(html).not.toContain('<colgroup>');
    expect(css).toMatch(/thead th \{[^}]*padding: 8px var\(--table-pad-x\);/);
    expect(css).toMatch(/\ntd \{ padding: 6px var\(--table-pad-x\);/);
  });

  it('mantém as zonas mais ativas e menos ativas numa única linha', () => {
    expect(css).toContain('.table-wrap td.zone-list .zone-badges { flex-wrap: nowrap; white-space: nowrap; }');
    expect(css).toContain('.table-wrap td.zone-list .zone-badge { flex: none; }');
    // A dica do "Detalhe" continua como antes.
    expect(css).toMatch(/\.tt-path \{[^}]*flex-wrap: wrap;/);
  });

  it('mantém logo e código da paridade legíveis e tem modo compacto para janelas estreitas', () => {
    expect(css).toMatch(/\.pair-label \{[^}]*white-space: nowrap;/);
    expect(css).toMatch(/\.pair-logo, \.pair-logo-fallback \{ width: 20px; height: 20px; flex: none;/);
    expect(css).toContain('@media (max-width: 1100px) {');
    expect(css).toContain('.table-wrap table { --table-pad-x: 3px; }');
  });
});

describe('spec 0138: página inteira sem rolagem horizontal', () => {
  it('ajusta a barra superior e as 15 posições da fila do BTCUSDT em janelas estreitas', () => {
    const media = css.slice(css.indexOf('/* Spec 0138: a fila do BTCUSDT'));
    expect(media).toContain('@media (max-width: 1100px) {');
    expect(media).toContain('header.toolbar { gap: 12px; }');
    expect(media).toContain('.toolbar .btc-queue-group { margin-left: 0; flex-shrink: 1; min-width: 0; }');
    expect(media).toContain('.toolbar .btc-queue { width: 692px; grid-template-columns: repeat(15, minmax(0, 1fr)); flex: 0 1 auto; min-width: 0; }');
    expect(html.match(/class="btc-queue-cell"/g)).toHaveLength(15);
    // Telas maiores mantêm a barra original.
    expect(css).toContain('.toolbar { display: flex; align-items: center; gap: 24px; padding: 12px 16px;');
    expect(css).toContain('.btc-queue { display: grid; grid-template-columns: repeat(15, 46px);');
    expect(css).not.toMatch(/(?:html|body)[^{}]*\{[^}]*overflow-x:\s*(?:hidden|clip)/);
  });
});
