import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { TAKER_FLOW_ICON } from '../app/shared/taker-flow-icon';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');

const button = (id: string): string => {
  const at = html.indexOf('id="' + id + '"');
  expect(at, id).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<button', at), html.indexOf('</button>', at) + '</button>'.length);
};

describe('spec 0129: botão', () => {
  it('fica imediatamente à esquerda da Previsão do Tempo, sem número', () => {
    const start = html.indexOf('<div id="status-levels"');
    const levels = html.slice(start, html.indexOf('</div>', start));
    const ids = [...levels.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(10);
    expect(ids[ids.indexOf('market-panorama') + 1]).toBe('market-taker');
    expect(ids[ids.indexOf('market-taker') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
    const b = button('market-taker');
    const tip = 'Agressão de Compra e Venda a Mercado · clique para abrir';
    expect(b).toContain('title="' + tip + '"');
    expect(b).toContain('aria-label="' + tip + '"');
    expect(b).toContain('aria-haspopup="dialog"');
    expect(b).toContain('aria-controls="taker-flow-modal"');
    expect(b).toContain('id="market-taker-icon"');
    expect(b).not.toContain('market-taker-pct');
  });

  it('usa uma pizza fixa verde e vermelha', () => {
    expect(TAKER_FLOW_ICON).toContain('width="24" height="24"');
    expect(TAKER_FLOW_ICON).toContain('viewBox="0 0 24 24"');
    expect(TAKER_FLOW_ICON).toContain('aria-hidden="true"');
    expect(TAKER_FLOW_ICON).toContain('#26a69a');
    expect(TAKER_FLOW_ICON).toContain('#ef5350');
    expect(renderer).toContain('takerIcon.innerHTML = TAKER_FLOW_ICON;');
    expect(css).toContain('.taker-flow-toggle:hover { background: rgba(77, 171, 255, 0.12); }');
  });
});

describe('spec 0129: modal', () => {
  it('tem o título confirmado, o ícone do botão e os controles de fechamento', () => {
    expect(html).toContain('id="taker-flow-backdrop"');
    expect(html).toContain('id="taker-flow-modal"');
    expect(html).toContain('<h2 id="taker-flow-title">Agressão de Compra e Venda a Mercado</h2>');
    expect(html).toContain('id="taker-flow-head-icon"');
    expect(html).toContain('id="taker-flow-meta"');
    expect(html).toContain('id="taker-flow-close"');
    expect(html).toContain('aria-labelledby="taker-flow-title"');
    expect(renderer).toContain("takerBtn.addEventListener('click', () => openTakerFlow());");
    expect(renderer).toContain("takerCloseBtn.addEventListener('click', () => closeTakerFlow());");
    expect(renderer).toContain('if (ev.target === takerBackdrop) closeTakerFlow();');
    expect(renderer).toContain("if (takerFlowOpen && ev.key === 'Escape')");
    expect(renderer).toContain('takerBtn.focus();');
  });

  it('monta a grade 4×2 com as oito pizzas na ordem definida e a legenda', () => {
    expect(renderer).toContain("const keys = [...TAKER_PAIRS, ...TAKER_GROUPS.map((n) => 'top' + n)];");
    expect(read('app', 'shared', 'taker-flow.ts')).toContain("['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'XRPUSDT', 'SOLUSDT']");
    expect(read('app', 'shared', 'taker-flow.ts')).toContain('[10, 20, 30]');
    expect(renderer).toContain('Compra a mercado');
    expect(renderer).toContain('Venda a mercado');
    expect(renderer).toContain('Volumes em USDT desde a abertura do candle atual · grupos entre as criptos monitoradas');
    expect(css).toContain('grid-template-columns: repeat(4, minmax(0, 1fr));');
    expect(css).toContain('@media (max-width: 900px)');
    expect(css).toContain('@media (max-width: 520px)');
    expect(css).toContain('#taker-flow-modal { width: min(1200px, 92vw); height: auto; max-height: 88vh; }');
    expect(css).toContain('.taker-flow-pie { width: 168px;');
  });

  it('desenha pizzas SVG com compra verde e venda vermelha', () => {
    expect(renderer).toContain('fill="#26a69a"');
    expect(renderer).toContain('fill="#ef5350"');
    expect(renderer).toContain('fill="#2a2e39"');
    expect(renderer).toContain('role="img"');
    expect(renderer).toContain("% compra");
    expect(renderer).toContain("% venda");
    expect(css).toContain('.taker-flow-buy { color: #26a69a; }');
    expect(css).toContain('.taker-flow-sell { color: #ef5350; }');
  });

  it('atualiza somente com o modal aberto e quando o marketcap chega', () => {
    expect(renderer).toContain('if (takerFlowOpen) renderTakerFlow();');
    expect(renderer).toContain('let marketCapsLoaded = false;');
    expect(renderer).toContain('marketCapsLoaded = true;');
    const shared = read('app', 'shared', 'taker-flow.ts');
    for (const text of ['Sem negócios ainda', 'Aguardando o candle atual…', 'Carregando marketcap…', 'Sem marketcap', 'Parcial · ']) {
      expect(shared, text).toContain(text);
    }
  });

  it('documenta a nova tela no README', () => {
    const readme = read('README.md');
    expect(readme).toContain('| Market buy and sell aggression modal |');
    expect(readme).toContain('Agressão de Compra e Venda a Mercado');
    expect(readme).toContain('immediately to the left of the market weather button');
  });
});
