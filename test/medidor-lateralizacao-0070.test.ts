import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { LATERAL_ICON } from '../app/shared/lateral-share';
import { GAUGE_ARC, OVERBOUGHT_ICON, OVERSOLD_ICON } from '../app/shared/overbought-oversold-icons';

// Spec 0070: ícone de Lateralização passa a ser o medidor com agulha central branca.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

describe('spec 0070: medidor com seta central na Lateralização', () => {
  it('é um SVG 24×24 com aria-hidden', () => {
    expect(LATERAL_ICON).toMatch(/^<svg /);
    expect(LATERAL_ICON).toContain('width="24" height="24" viewBox="0 0 24 24"');
    expect(LATERAL_ICON).toContain('aria-hidden="true"');
  });

  it('usa o mesmo arco dos medidores de Sobrecomprado e Sobrevendido', () => {
    expect(LATERAL_ICON).toContain(GAUGE_ARC);
    expect(OVERBOUGHT_ICON).toContain(GAUGE_ARC);
    expect(OVERSOLD_ICON).toContain(GAUGE_ARC);
    expect(GAUGE_ARC).toContain('stroke="#ef5350"');
    expect(GAUGE_ARC).toContain('stroke="#ffffff"');
    expect(GAUGE_ARC).toContain('stroke="#26a69a"');
  });

  it('tem agulha vertical branca apontando para o centro da região branca e pivô branco', () => {
    expect(LATERAL_ICON).toContain('<polygon points="11,18.6 12,10.8 13,18.6" fill="#ffffff"/>');
    expect(LATERAL_ICON).toContain('<circle cx="12" cy="18.6" r="2.3" fill="#ffffff"/>');
  });

  it('não mostra mais a mola', () => {
    expect(LATERAL_ICON).not.toContain('#38bdf8');
    expect(LATERAL_ICON).not.toContain('<rect ');
  });

  it('não usa id, defs nem gradiente, sem risco de colisão entre os três medidores', () => {
    for (const svg of [LATERAL_ICON, OVERBOUGHT_ICON, OVERSOLD_ICON]) {
      expect(svg).not.toMatch(/\sid="/);
      expect(svg).not.toContain('<defs');
      expect(svg).not.toContain('linearGradient');
    }
  });

  it('Sobrecomprado e Sobrevendido continuam com as agulhas para a direita e para a esquerda', () => {
    expect(OVERBOUGHT_ICON).toContain('<polygon points="12,17.6 19.2,14.4 12,19.6" fill="#26a69a"/>');
    expect(OVERSOLD_ICON).toContain('<polygon points="12,17.6 4.8,18.2 12,19.6" fill="#ef5350"/>');
  });

  it('o renderer continua usando LATERAL_ICON no botão de Lateralização', () => {
    expect(renderer).toContain("import { LATERAL_ICON } from '../shared/lateral-share.js';");
    expect(renderer).toContain('lateralIcon.innerHTML = LATERAL_ICON;');
  });
});
