import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BTC_PANORAMA_TITLE, BTC_PANORAMA_BUTTON_TIP, btcPanoramaMeta } from '../app/shared/btc-panorama';
import { btcPanoramaProbability, btcPanoramaProbabilityTooltip } from '../app/shared/btc-panorama-probability';

// Spec 0133: novo título da tela de probabilidades e ícone de início.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

function button(id: string): string {
  const pos = html.indexOf('id="' + id + '"');
  expect(pos).toBeGreaterThanOrEqual(0);
  const open = html.lastIndexOf('<button', pos);
  return html.slice(open, html.indexOf('</button>', pos) + '</button>'.length);
}

describe('spec 0133: novo título da tela', () => {
  it('usa "Probabilidade de Alta ou Baixa" como título do modal e mantém o subtítulo', () => {
    expect(html).toContain('<h2 id="btc-panorama-title">Probabilidade de Alta ou Baixa</h2>');
    expect(html).toContain('id="btc-panorama-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="btc-panorama-title"');
    expect(html).toContain('id="btc-panorama-meta"');
    expect(btcPanoramaMeta()).toBe('BTCUSDT');
    const at = new Date(2026, 11, 31, 21, 57, 1).getTime();
    expect(btcPanoramaMeta(at)).toMatch(/^BTCUSDT · último ciclo /);
  });

  it('usa o novo nome na dica e nos nomes acessíveis do botão e da grade', () => {
    const initial = 'Probabilidade de Alta ou Baixa · Calculando… · clique para abrir';
    const btn = button('market-panorama');
    expect(btn).toContain('title="' + initial + '"');
    expect(btn).toContain('aria-label="' + initial + '"');
    expect(BTC_PANORAMA_TITLE).toBe('Probabilidade de Alta ou Baixa');
    expect(BTC_PANORAMA_BUTTON_TIP).toBe('Probabilidade de Alta ou Baixa · clique para abrir');
    expect(btcPanoramaProbabilityTooltip(btcPanoramaProbability(undefined)).split('\n')[0]).toBe('Probabilidade de Alta ou Baixa');
    expect(renderer).toContain("grid.setAttribute('aria-label', 'Probabilidade de Alta ou Baixa: BTCUSDT por zona e tempo gráfico');");
    expect(html).not.toContain('Panorama do BTCUSDT por Tempo Gráfico');
  });
});

describe('spec 0133: ícone de início na linha de filtros', () => {
  it('mostra somente o ícone de casa, com dica e nome acessível, entre o filtro e o carregamento', () => {
    const btn = button('marketcap-sort');
    const inner = btn.slice(btn.indexOf('>') + 1, btn.lastIndexOf('</button>'));
    expect(inner.startsWith('<svg ')).toBe(true);
    expect(inner.endsWith('</svg>')).toBe(true);
    expect(inner.replace(/<[^>]+>/g, '')).toBe('');
    expect(inner.match(/<svg /g)).toHaveLength(1);
    expect(inner).toContain('stroke="currentColor"');
    expect(inner).toContain('aria-hidden="true"');
    expect(btn).toContain('type="button" class="sort-btn" aria-pressed="false" disabled');
    const tip = 'Início — ordem por marketcap. Ordena da maior para a menor capitalização de mercado';
    expect(btn).toContain('title="' + tip + '"');
    expect(btn).toContain('aria-label="' + tip + '"');
    const pos = html.indexOf('id="marketcap-sort"');
    expect(pos).toBeGreaterThan(html.indexOf('id="symbol-filter"'));
    expect(pos).toBeLessThan(html.indexOf('<div class="progress">'));
    expect(html).not.toContain('>Ordem por marketcap<');
  });

  it('é quadrado, mantém a altura anterior e centraliza o ícone', () => {
    const start = css.indexOf('#marketcap-sort {');
    const rule = css.slice(start, css.indexOf('}', start));
    for (const declaration of [
      'display: inline-flex;',
      'align-items: center;',
      'justify-content: center;',
      'flex: none;',
      'padding: 0;',
      'height: calc(1.4em + 12px);',
      'width: calc(1.4em + 12px);',
    ]) expect(rule).toContain(declaration);
    expect(css).toContain('#marketcap-sort svg { display: block; }');
    expect(css).toContain('#marketcap-sort:focus-visible { outline: 1px solid var(--accent); outline-offset: 1px; }');
    expect(css).toContain('#marketcap-sort:hover:not(:disabled) { color: var(--text); }');
    expect(css).toContain('#marketcap-sort.active { color: var(--text); border-color: var(--accent); }');
    expect(css).toContain('#marketcap-sort:disabled { cursor: default; }');
  });

  it('mantém o comportamento de restaurar a ordem por marketcap e atualiza as duas dicas', () => {
    expect(renderer).toMatch(/marketCapSortBtn\.addEventListener\('click', \(\) => \{\s*sortKey = undefined;\s*render\(\);\s*\}\);/);
    expect(renderer).toContain('marketCapSortBtn.disabled = !available;');
    expect(renderer).toContain("marketCapSortBtn.classList.toggle('active', sortKey === undefined && available);");
    expect(renderer).toContain("'Início — ordem por marketcap. Ordena da maior para a menor capitalização de mercado (padrão ao abrir o app)'");
    expect(renderer).toContain("'Início — ordem por marketcap. Marketcap indisponível (a busca na CoinMarketCap não retornou dados)'");
    expect(renderer).toMatch(/setTip\(\s*marketCapSortBtn,/);
  });

  it('documenta as alterações no README', () => {
    const readme = read('README.md');
    expect(readme).toContain('opens the "Probabilidade de Alta ou Baixa" modal');
    expect(readme).toContain('shows only a house icon');
    expect(readme).toContain('Início — ordem por marketcap');
  });
});
