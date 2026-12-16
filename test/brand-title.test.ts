import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');

describe('título da barra de cima', () => {
  const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
  const brand = html.match(/<div class="brand">([\s\S]*?)<\/div>/)?.[1] ?? '';

  it('mostra a logo do programa no lado superior esquerdo', () => {
    expect(brand).toMatch(/<img\b[^>]*class="brand-logo"[^>]*\bsrc="\.\/logo\.png"/);
    expect(brand).toContain('alt="Crypto Seism"');
  });

  it('não mostra mais o texto "Crypto Seism" na barra de cima', () => {
    expect(brand.replace(/<[^>]*>/g, '').trim()).toBe('');
    expect(brand.replace(/\balt="[^"]*"/g, '')).not.toContain('Crypto Seism');
  });

  it('tem o arquivo da logo em static/ e ele é igual ao de assets/', () => {
    const logo = path.join(root, 'static', 'logo.png');
    expect(fs.existsSync(logo)).toBe(true);
    expect(fs.readFileSync(logo).equals(fs.readFileSync(path.join(root, 'assets', 'logo.png')))).toBe(true);
  });

  it('dimensiona a logo com altura fixa e proporção preservada', () => {
    expect(css).toMatch(/\.brand-logo\s*\{[^}]*height:\s*(2[8-9]|3[0-2])px[^}]*width:\s*auto/);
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

describe('título da janela', () => {
  const html = fs.readFileSync(path.join(root, 'static', 'index.html'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'app', 'main', 'electron-main.ts'), 'utf8');

  it('usa "Crypto Seism" no <title> da página', () => {
    expect(html.match(/<title>([^<]*)<\/title>/)?.[1]).toBe('Crypto Seism');
  });

  it('usa "Crypto Seism" no título da BrowserWindow', () => {
    expect(main).toMatch(/\btitle:\s*'Crypto Seism'/);
  });

  it('não usa mais "rkd-crypto-seism — Zonas" como título', () => {
    expect(html).not.toContain('rkd-crypto-seism — Zonas');
    expect(main).not.toContain('rkd-crypto-seism — Zonas');
  });

  it('não sobrescreve o título depois de carregar a página', () => {
    expect(main).not.toContain('page-title-updated');
    expect(main).not.toContain('setTitle');
  });
});
