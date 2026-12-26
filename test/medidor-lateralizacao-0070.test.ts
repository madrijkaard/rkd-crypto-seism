import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { GAUGE_ARC, OVERBOUGHT_ICON, OVERSOLD_ICON } from '../app/shared/overbought-oversold-icons';

// Spec 0070: ícone de Lateralização passa a ser o medidor com agulha central branca.
// Spec 0092: o botão de Lateralização foi removido junto com o seu ícone; os medidores de Sobrecomprado e Sobrevendido continuam.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

describe('spec 0070: medidor com seta central na Lateralização (botão removido pela spec 0092)', () => {
  it('o ícone da Lateralização saiu com o botão', () => {
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-share.ts'))).toBe(false);
    expect(renderer).not.toContain('LATERAL_ICON');
  });

  it('o arco dos medidores de Sobrecomprado e Sobrevendido continua', () => {
    expect(OVERBOUGHT_ICON).toContain(GAUGE_ARC);
    expect(OVERSOLD_ICON).toContain(GAUGE_ARC);
    expect(GAUGE_ARC).toContain('stroke="#ef5350"');
    expect(GAUGE_ARC).toContain('stroke="#ffffff"');
    expect(GAUGE_ARC).toContain('stroke="#26a69a"');
  });

  it('não usa id, defs nem gradiente, sem risco de colisão entre os medidores', () => {
    for (const svg of [OVERBOUGHT_ICON, OVERSOLD_ICON]) {
      expect(svg).not.toMatch(/\sid="/);
      expect(svg).not.toContain('<defs');
      expect(svg).not.toContain('linearGradient');
    }
  });

  it('Sobrecomprado e Sobrevendido continuam com as agulhas para a direita e para a esquerda', () => {
    expect(OVERBOUGHT_ICON).toContain('<polygon points="12,17.6 19.2,14.4 12,19.6" fill="#26a69a"/>');
    expect(OVERSOLD_ICON).toContain('<polygon points="12,17.6 4.8,18.2 12,19.6" fill="#ef5350"/>');
  });
});
