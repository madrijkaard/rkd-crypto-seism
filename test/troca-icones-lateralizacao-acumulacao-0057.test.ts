import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LATERAL_ICON } from '../app/shared/lateral-share';
import { ACCUMULATION_ICON } from '../app/shared/accumulation-icon';

// Spec 0057: troca das imagens dos botões Lateralização (agora mola) e Zona de Acumulação (agora ziguezague).

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');

describe('troca das imagens', () => {
  it('Lateralização mostra o medidor com agulha central (spec 0070; antes, a mola)', () => {
    // Spec 0070: a Lateralização passa a mostrar o medidor com agulha central branca.
    expect(LATERAL_ICON).toContain('#ef5350');
    expect(LATERAL_ICON).toContain('#26a69a');
    expect(LATERAL_ICON).toContain('#ffffff');
    expect(LATERAL_ICON).not.toContain('#38bdf8');
    expect(LATERAL_ICON).not.toContain('<rect ');
    expect(LATERAL_ICON.match(/<path /g)).toHaveLength(3);
    expect(LATERAL_ICON).toContain('<polygon points="11,18.6 12,10.8 13,18.6" fill="#ffffff"/>');
    expect(LATERAL_ICON).not.toContain('<polyline');
    expect(LATERAL_ICON).not.toContain('#f0b90b');
  });
  it('Zona de Acumulação mostra a seta em ziguezague dentro do canal', () => {
    expect(ACCUMULATION_ICON).toContain('<polyline');
    expect(ACCUMULATION_ICON).toContain('#f0b90b');
    expect(ACCUMULATION_ICON).toContain('#d1d4dc');
    expect((ACCUMULATION_ICON.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(ACCUMULATION_ICON).not.toContain('#38bdf8');
  });
  it('os dois SVGs continuam 24×24 e aria-hidden', () => {
    for (const svg of [LATERAL_ICON, ACCUMULATION_ICON]) {
      expect(svg).toMatch(/^<svg /);
      expect(svg).toContain('width="24" height="24"');
      expect(svg).toContain('aria-hidden="true"');
    }
  });
  it('renderer continua usando cada constante no seu botão', () => {
    expect(renderer).toContain('lateralIcon.innerHTML = LATERAL_ICON;');
    expect(renderer).toContain("$<HTMLSpanElement>('#market-accumulation-icon').innerHTML = ACCUMULATION_ICON;");
    expect(renderer).toContain('filterLateralTwice');
    // Spec 0058: a regra das vizinhas continua, agora no Reservatório de Zona de Acumulação.
    expect(renderer).toContain('accumulationReservoirEntries');
  });
  it('HTML mantém a ordem dos botões e o percentual (spec 0066: sem o 2x da Lateralização)', () => {
    expect(html.indexOf('id="market-lateral"')).toBeLessThan(html.indexOf('id="market-accumulation"'));
    expect(html.indexOf('id="market-accumulation"')).toBeLessThan(html.indexOf('id="market-weather"'));
    expect(html).not.toContain('id="market-lateral-2x"');
    expect(html).toContain('id="market-accumulation-pct"');
  });
});
