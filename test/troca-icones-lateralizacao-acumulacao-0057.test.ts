import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ACCUMULATION_ICON } from '../app/shared/accumulation-icon';

// Spec 0057: troca das imagens dos botões Lateralização (agora mola) e Zona de Acumulação (agora ziguezague).
// Spec 0092: o botão de Lateralização foi removido; a Zona de Acumulação mantém a seta em ziguezague.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');

describe('troca das imagens', () => {
  it('o ícone da Lateralização saiu com o botão (spec 0092)', () => {
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-share.ts'))).toBe(false);
    expect(html).not.toContain('market-lateral');
  });
  it('Zona de Acumulação mostra a seta em ziguezague dentro do canal', () => {
    expect(ACCUMULATION_ICON).toContain('<polyline');
    expect(ACCUMULATION_ICON).toContain('#f0b90b');
    expect(ACCUMULATION_ICON).toContain('#d1d4dc');
    expect((ACCUMULATION_ICON.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(ACCUMULATION_ICON).not.toContain('#38bdf8');
  });
  it('o SVG da Zona de Acumulação continua 24×24 e aria-hidden', () => {
    expect(ACCUMULATION_ICON).toMatch(/^<svg /);
    expect(ACCUMULATION_ICON).toContain('width="24" height="24"');
    expect(ACCUMULATION_ICON).toContain('aria-hidden="true"');
  });
  it('renderer continua usando a constante no botão da Zona de Acumulação', () => {
    expect(renderer).not.toContain('LATERAL_ICON');
    expect(renderer).toContain("$<HTMLSpanElement>('#market-accumulation-icon').innerHTML = ACCUMULATION_ICON;");
    expect(renderer).not.toContain('filterLateralTwice');
    // Spec 0058: a regra das vizinhas continua, agora no Reservatório de Zona de Acumulação.
    expect(renderer).toContain('accumulationReservoirEntries');
  });
  it('HTML mantém a Zona de Acumulação antes da previsão do tempo e o percentual', () => {
    expect(html.indexOf('id="market-overbought"')).toBeLessThan(html.indexOf('id="market-accumulation"'));
    expect(html.indexOf('id="market-accumulation"')).toBeLessThan(html.indexOf('id="market-weather"'));
    expect(html).not.toContain('id="market-lateral-2x"');
    expect(html).toContain('id="market-accumulation-pct"');
  });
});
