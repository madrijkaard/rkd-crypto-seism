import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0071: ordem Sobrevendido, Lateralização e Sobrecomprado na linha de status.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');
const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));

const button = (id: string) => {
  const start = html.indexOf('<button type="button" id="' + id + '"');
  return html.slice(start, html.indexOf('</button>', start) + '</button>'.length);
};

describe('spec 0071: ordem Sobrevendido, Lateralização e Sobrecomprado', () => {
  it('os 10 itens ficam na ordem Touro, Urso, Suporte, Resistência, Sobrevendido, Lateralização, Sobrecomprado, Zona de Acumulação e tempo', () => {
    const ids = [...status.matchAll(/id="(market-[a-z]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      'market-bull',
      'market-bear',
      'market-support',
      'market-resistance',
      'market-oversold',
      'market-lateral',
      'market-overbought',
      'market-accumulation',
      'market-stack',
      'market-layers',
      'market-weather',
    ]);
  });

  it('a Lateralização fica entre Sobrevendido e Sobrecomprado', () => {
    const oversold = status.indexOf('id="market-oversold"');
    const lateral = status.indexOf('id="market-lateral"');
    const overbought = status.indexOf('id="market-overbought"');
    expect(lateral).toBeGreaterThan(oversold);
    expect(overbought).toBeGreaterThan(lateral);
  });

  it('cada botão mantém classes, estado, ícone, percentual e textos', () => {
    const oversold = button('market-oversold');
    expect(oversold).toContain('class="signal-share direction-toggle oversold-toggle" aria-pressed="false"');
    expect(oversold).toContain('title="Sobrevendido: pelo menos 1 ocorrência de sobrevenda no Detalhe · clique para filtrar a tabela"');
    expect(oversold).toContain('<span id="market-oversold-icon" class="signal-share-icon"></span><span id="market-oversold-pct" class="signal-share-pct">—</span>');

    const lateral = button('market-lateral');
    expect(lateral).toContain('class="signal-share lateral-toggle" aria-pressed="false"');
    expect(lateral).toContain('title="Lateralização: pelo menos 1 ocorrência de caminho alternando 5 vezes entre 2 zonas vizinhas · clique para filtrar a tabela"');
    expect(lateral).toContain('<span id="market-lateral-icon" class="signal-share-icon"></span><span id="market-lateral-pct" class="signal-share-pct">—</span>');

    const overbought = button('market-overbought');
    expect(overbought).toContain('class="signal-share direction-toggle overbought-toggle" aria-pressed="false"');
    expect(overbought).toContain('title="Sobrecomprado: pelo menos 1 ocorrência de sobrecompra no Detalhe · clique para filtrar a tabela"');
    expect(overbought).toContain('<span id="market-overbought-icon" class="signal-share-icon"></span><span id="market-overbought-pct" class="signal-share-pct">—</span>');
  });

  it('o renderer continua encontrando os três botões por id', () => {
    expect(renderer).toContain("$<HTMLButtonElement>('#market-lateral')");
    expect(renderer).toContain("$<HTMLButtonElement>('#market-overbought')");
    expect(renderer).toContain("$<HTMLButtonElement>('#market-oversold')");
  });
});
