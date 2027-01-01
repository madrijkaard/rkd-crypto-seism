import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0107: o botão de previsão do tempo (#market-weather) passa a ser o último elemento da linha de status.

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

const levelsStart = html.indexOf('<div id="status-levels" class="status-levels">');
const levels = html.slice(levelsStart, html.indexOf('<div class="filter">', levelsStart));
const ids = [...levels.matchAll(/id="(market-[a-z-]+)"/g)]
  .map((m) => m[1])
  .filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct') && !id.endsWith('-2x'));

const ORDER = [
  'market-bull',
  'market-bear',
  'market-support',
  'market-resistance',
  'market-oversold',
  'market-overbought',
  'market-accumulation',
  'market-expectation',
  'market-layers',
  'market-panorama',
  'market-taker',
  'market-weather',
];

describe('spec 0107: botão de previsão do tempo na última posição', () => {
  it('a linha de status tem os 11 elementos na ordem exata', () => {
    expect(levelsStart).toBeGreaterThan(-1);
    expect(ids).toEqual(ORDER);
    expect(ids).toHaveLength(12);
  });

  it('#market-weather é o último elemento, imediatamente após #market-panorama (spec 0127)', () => {
    expect(ids[ids.indexOf('market-layers') + 1]).toBe('market-panorama');
    expect(ids[ids.indexOf('market-panorama') + 1]).toBe('market-taker');
    expect(ids[ids.indexOf('market-taker') + 1]).toBe('market-weather');
    expect(ids[ids.length - 1]).toBe('market-weather');
    expect(ids.indexOf('market-weather')).toBe(ids.indexOf('market-taker') + 1);
    // Não há nenhum outro elemento depois da previsão do tempo dentro de #status-levels.
    const weatherEnd = levels.indexOf('</button>', levels.indexOf('id="market-weather"')) + '</button>'.length;
    expect(levels.slice(weatherEnd).replace(/<!--[\s\S]*?-->/g, '').replace(/<\/div>/g, '').trim()).toBe('');
  });

  it('os demais indicadores mantêm a ordem relativa anterior', () => {
    expect(ids.filter((id) => id !== 'market-weather' && id !== 'market-panorama' && id !== 'market-taker')).toEqual(ORDER.slice(0, 9));
    expect(ids[ids.indexOf('market-accumulation') + 1]).toBe('market-expectation');
  });

  it('#market-weather preserva atributos, ícone e percentual', () => {
    expect(levels).toContain(
      '<button type="button" id="market-weather" class="weather weather-toggle" title="Calculando…" aria-label="Calculando…" aria-haspopup="dialog" aria-controls="reservoir-modal">',
    );
    const start = levels.indexOf('<button type="button" id="market-weather"');
    const btn = levels.slice(start, levels.indexOf('</button>', start));
    expect(btn).toContain('type="button"');
    expect(btn).toContain('class="weather weather-toggle"');
    expect(btn).toContain('aria-haspopup="dialog"');
    expect(btn).toContain('aria-controls="reservoir-modal"');
    expect(btn).toContain('<span id="market-weather-icon">');
    expect(btn).toContain('<span id="market-weather-pct">');
    expect(html.match(/id="market-weather"/g)).toHaveLength(1);
  });

  it('o comentário HTML registra a nova ordem da spec 0107', () => {
    expect(html).toContain('Spec 0107: botão de previsão do tempo movido para a última posição');
  });

  it('README não diz mais que outros botões ficam à direita da previsão do tempo', () => {
    expect(readme).not.toContain('sits immediately to the right of the market weather button');
    expect(readme).not.toContain('sits immediately to the left of the market weather button');
  });
});
