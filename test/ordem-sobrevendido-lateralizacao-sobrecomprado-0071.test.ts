import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0071: ordem Sobrevendido, Lateralização e Sobrecomprado na linha de status.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));

describe('spec 0071: ordem Sobrevendido, Lateralização e Sobrecomprado', () => {
  it('os 10 itens ficam na ordem Touro, Urso, Suporte, Resistência, Acumulação em 3 Zonas, Acumulação em 2 Zonas, camadas, Panorama do BTCUSDT, Agressão de Compra e Venda a Mercado e tempo', () => {
    const ids = [...status.matchAll(/id="(market-[a-z]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull',
      'market-bear',
      'market-support',
      'market-resistance',
      'market-accumulation',
      'market-expectation',
      'market-layers',
      'market-panorama',
      'market-taker',
      'market-weather',
    ]);
  });

  it('a Lateralização saiu (spec 0092) e Acumulação em 3 Zonas fica logo depois de Resistência (spec 0130)', () => {
    expect(status).not.toContain('market-lateral');
    const ids = [...status.matchAll(/id="(market-[a-z]+)"/g)].map((m) => m[1]);
    expect(ids.indexOf('market-accumulation')).toBe(ids.indexOf('market-resistance') + 1);
  });

  it('o renderer continua sem o botão de Lateralização', () => {
    expect(renderer).not.toContain('#market-lateral');
  });
});
