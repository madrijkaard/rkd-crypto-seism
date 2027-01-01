import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BTC_PANORAMA_ICON } from '../app/shared/btc-panorama-icon';
import {
  btcPanoramaCells,
  btcPanoramaColumnMessage,
  btcPanoramaMeta,
  btcPanoramaTooltip,
  type BtcPanoramaData,
} from '../app/shared/btc-panorama';

// Spec 0127: botão e modal do panorama do BTCUSDT por tempo gráfico.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const preload = read('app', 'main', 'preload.ts');
const main = read('app', 'main', 'electron-main.ts');

const data: BtcPanoramaData = {
  price: 91250.1,
  zone: 5,
  limits: [80000, 82000, 84000, 86000, 88000, 90000, 92000, 94000, 96000],
  zoneActivity: [10, 20, 30, 40, 1234.5, 50, 60, 70],
  mostActiveZones: [5, 6, 7],
  leastActiveZones: [1, 2],
};

describe('spec 0127: botão', () => {
  it('fica imediatamente à esquerda da Previsão do Tempo, com percentuais de alta e de baixa', () => {
    const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));
    const ids = [...status.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct'));
    expect(ids).toHaveLength(9);
    expect(ids[ids.indexOf('market-layers') + 1]).toBe('market-panorama');
    expect(ids.indexOf('market-panorama')).toBeGreaterThan(-1);
    expect(ids[ids.indexOf('market-panorama') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
    const btn = html.slice(html.indexOf('<button type="button" id="market-panorama"'), html.indexOf('</button>', html.indexOf('id="market-panorama"')));
    expect(btn).toContain('class="signal-share panorama-toggle"');
    expect(btn).toContain('title="Probabilidade de Alta ou Baixa · Calculando… · clique para abrir"');
    expect(btn).toContain('aria-label="Probabilidade de Alta ou Baixa · Calculando… · clique para abrir"');
    expect(btn).toContain('aria-haspopup="dialog"');
    expect(btn).toContain('aria-controls="btc-panorama-modal"');
    expect(btn).toContain('id="market-panorama-icon"');
    expect(btn).toContain('id="market-panorama-pct"');
  });

  it('usa o ícone de grade com pontos azul, branco e laranja', () => {
    expect(BTC_PANORAMA_ICON).toContain('width="24" height="24"');
    expect(BTC_PANORAMA_ICON).toContain('stroke="#d1d4dc"');
    expect(BTC_PANORAMA_ICON).toContain('fill="#4dabff"');
    expect(BTC_PANORAMA_ICON).toContain('fill="#ffffff"');
    expect(BTC_PANORAMA_ICON).toContain('fill="#ff9f1c"');
    expect(renderer).toContain('panoramaIcon.innerHTML = BTC_PANORAMA_ICON;');
    expect(css).toContain('.panorama-toggle:hover { background: rgba(77, 171, 255, 0.12); }');
  });
});

describe('spec 0127: modal e grade', () => {
  it('tem o título, o cabeçalho e o fechamento do modal', () => {
    expect(html).toContain('id="btc-panorama-backdrop" class="reservoir-backdrop" hidden');
    expect(html).toContain('id="btc-panorama-modal" class="reservoir-modal" role="dialog" aria-modal="true" aria-labelledby="btc-panorama-title"');
    expect(html).toContain('<h2 id="btc-panorama-title">Probabilidade de Alta ou Baixa</h2>');
    expect(html).toContain('id="btc-panorama-meta"');
    expect(html).toContain('id="btc-panorama-close"');
    expect(btcPanoramaMeta()).toBe('BTCUSDT');
    const at = new Date(2026, 11, 31, 18, 43, 15).getTime();
    expect(btcPanoramaMeta(at)).toBe('BTCUSDT · último ciclo ' + new Date(at).toLocaleTimeString());
  });

  it('monta Z8 no topo, Z1 embaixo e as colunas 15min, 30min, 1h e 4h', () => {
    expect(renderer).toContain("for (let zone = 8; zone >= 1; zone--)");
    expect(renderer).toContain("corner.textContent = 'Zona'");
    expect(renderer).toContain('BTC_PANORAMA_COLUMNS');
    expect(renderer).toContain("grid.setAttribute('role', 'table')");
    expect(renderer).toContain("cell.dataset.zone = String(zone)");
    expect(renderer).toContain('cell.dataset.timeframe = col.timeframe');
    expect(css).toContain('grid-template-columns: 64px repeat(4, minmax(120px, 1fr))');
    expect(css).toContain('grid-template-rows: repeat(8, minmax(36px, 1fr))');
  });

  it('reserva dois espaços por célula, com as cores e posições definidas', () => {
    expect(renderer).toContain("left.className = 'btc-panorama-slot btc-panorama-slot--left'");
    expect(renderer).toContain("right.className = 'btc-panorama-slot btc-panorama-slot--right'");
    expect(css).toContain('.btc-panorama-slot { width: 28px; height: 28px;');
    expect(css).toContain('.btc-panorama-circle--most { background: #4dabff; }');
    expect(css).toContain('.btc-panorama-circle--least { background: #ff9f1c; }');
    expect(css).toContain('.btc-panorama-circle--price { background: #ffffff; }');
    const cells = btcPanoramaCells(data);
    expect(cells).toHaveLength(8);
    expect(cells[4]).toMatchObject({ zone: 5, left: 'most', leftRank: 1, price: true });
    expect(cells[0]).toMatchObject({ zone: 1, left: 'least', price: false });
    expect(cells[2]).toMatchObject({ zone: 3, price: false });
    expect(cells[2].left).toBeUndefined();
  });

  it('coloca o branco à direita também quando o preço está numa zona menos ativa', () => {
    const cells = btcPanoramaCells({ ...data, zone: 2 });
    expect(cells[1]).toMatchObject({ zone: 2, left: 'least', leftRank: 2, price: true });
  });

  it('descreve cada círculo e mostra a legenda', () => {
    expect(btcPanoramaTooltip(data, '15min', 5, 'most', 1)).toBe(
      'BTCUSDT · 15min · Z5 · Mais ativa (1ª de 3) · atividade 1.234,5 pontos · faixa 88.000,00 – 90.000,00',
    );
    expect(btcPanoramaTooltip(data, '1h', 1, 'least', 1)).toContain('Menos ativa (1ª de 2)');
    expect(btcPanoramaTooltip(data, '4h', 5, 'price')).toContain('Preço atual 91.250,10');
    expect(renderer).toContain("'3 zonas mais ativas'");
    expect(renderer).toContain("'2 zonas menos ativas'");
    expect(renderer).toContain("'Preço atual'");
  });

  it('mostra as mensagens de estado de cada coluna', () => {
    const base = { timeframe: '30m', label: '30min' };
    expect(btcPanoramaColumnMessage({ ...base, status: 'loading' }).text).toBe('Carregando…');
    expect(btcPanoramaColumnMessage({ ...base, status: 'error', message: 'falhou' })).toEqual({ text: 'Erro', tip: 'falhou' });
    expect(btcPanoramaColumnMessage({ ...base, status: 'unavailable' }).text).toBe('Indisponível');
    expect(btcPanoramaColumnMessage({ ...base, status: 'ok', stale: true, message: 'falhou', data }).text).toBe('Desatualizado');
    expect(btcPanoramaColumnMessage({ ...base, status: 'ok', waitingLimit: true, data }).text).toBe('Aguardando limite');
    expect(btcPanoramaColumnMessage({ ...base, status: 'ok', data: { ...data, zone: -1 } }).text).toBe('Preço fora das zonas');
  });

  it('abre e fecha pelo botão, pelo ×, pelo fundo e por Escape, e avisa o processo principal', () => {
    expect(renderer).toContain("panoramaBtn.addEventListener('click', () => openBtcPanorama('BTCUSDT', panoramaBtn));");
    expect(renderer).toContain("panoramaCloseBtn.addEventListener('click', () => closeBtcPanorama());");
    expect(renderer).toContain('if (ev.target === panoramaBackdrop) closeBtcPanorama();');
    expect(renderer).toContain("if (btcPanoramaOpen && ev.key === 'Escape')");
    expect(renderer).toContain('.setBtcPanoramaOpen(true)');
    expect(renderer).toContain('window.seism.setBtcPanoramaOpen(false)');
    expect(renderer).toContain('Não foi possível carregar o panorama do BTCUSDT'.slice(0, 0) + 'BTC_PANORAMA_IPC_ERROR');
    expect(preload).toContain("setBtcPanorama: 'monitor:set-btc-panorama'");
    expect(preload).toContain('setBtcPanoramaOpen:');
    expect(main).toContain('IPC.setBtcPanorama');
    expect(main).toContain("typeof open !== 'boolean'");
    expect(main).toContain('did-start-loading');
  });
});
