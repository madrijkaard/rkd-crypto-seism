import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('título da barra de cima', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'static', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '..', 'static', 'styles.css'), 'utf8');
  const brand = html.match(/<div class="brand">([\s\S]*?)<\/div>/)?.[1] ?? '';

  it('mostra "Crypto Seism" no lado superior esquerdo', () => {
    expect(brand.trim()).toBe('Crypto Seism');
  });

  it('não mostra mais "Crypto Seismograph"', () => {
    expect(html).not.toContain('Crypto Seismograph');
  });

  it('não mostra mais o texto "zonas logarítmicas"', () => {
    expect(html).not.toMatch(/zonas logar/i);
    expect(html).not.toContain('class="sub"');
    expect(css).not.toContain('.brand .sub');
  });
});
