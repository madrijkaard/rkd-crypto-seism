import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EXPECTATION_RESERVOIR_ICON } from '../app/shared/expectation-reservoir-icon';

// Spec 0106: repartimento do meio da "Acumulação em 2 Zonas mais Ativas" sem cor e novo ícone de bola de cristal.

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const css = read('static', 'styles.css');
const html = read('static', 'index.html');
const readme = read('README.md');

const rule = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('spec 0106: repartimento do meio sem cor', () => {
  it('faixa do meio fica transparente, com divisória clara sutil', () => {
    const mid = rule('.expectation-band--mid');
    expect(mid).toContain('background: rgba(255, 255, 255, 0.015)');
    expect(mid).not.toContain('#f4f6f8');
    expect(mid).not.toContain('border');
    expect(css).toContain('.reservoir-zone{flex:1;position:relative;border-bottom:1px solid rgba(170,210,255,.10)}');
  });

  it('faixa lateral do meio não tem mais overrides escuros e herda o texto claro padrão', () => {
    expect(css).not.toContain('.expectation-band--mid .expectation-side');
    expect(css).not.toContain('.expectation-band--mid .expectation-name');
    expect(css).not.toContain('.expectation-band--mid .expectation-count');
    expect(rule('.accumulation-reservoir-name')).toContain('color: #e6edf7');
    expect(rule('.reservoir-count')).toContain('color:#c9d6ea');
  });

  it('bolhas do meio são neutras translúcidas, com texto branco e borda da zona', () => {
    const dot = rule('.expectation-dot--mid .expectation-dot-inner');
    expect(dot).toContain('background: radial-gradient(circle at 32% 28%, rgba(255,255,255,.42) 0%, rgba(255,255,255,.12) 18%, rgba(120,190,255,.16) 45%, rgba(20,60,140,.30) 100%)');
    expect(dot).toContain('border-color: var(--expectation-zone-border, rgba(170, 210, 255, 0.75))');
    expect(dot).toContain('color: #ffffff');
    expect(dot).toContain('box-shadow');
  });

  it('repartimentos de cima e de baixo são transparentes e as bolhas não flutuam', () => {
    expect(rule('.expectation-band--top')).toContain('background: transparent');
    expect(rule('.expectation-band--bottom')).toContain('background: transparent');
    expect(css).not.toContain('@keyframes expectation-float');
    expect(rule('.expectation-dot-inner')).toContain('animation: none');
  });
});

describe('spec 0106: ícone de bola de cristal', () => {
  it('mantém constante, tamanho 22×22, viewBox e aria-hidden', () => {
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/^<svg [^>]*width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">/);
    expect(EXPECTATION_RESERVOIR_ICON.endsWith('</svg>')).toBe(true);
    expect((EXPECTATION_RESERVOIR_ICON.match(/<svg/g) ?? []).length).toBe(1);
  });

  it('desenha esfera violeta/índigo com gradiente radial e borda luminosa', () => {
    expect(EXPECTATION_RESERVOIR_ICON).toContain('<radialGradient id="expectation-crystal-sphere-0106"');
    for (const c of ['#c4b5fd', '#6366f1', '#1e1b4b']) expect(EXPECTATION_RESERVOIR_ICON).toContain(c);
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/<circle [^>]*fill="url\(#expectation-crystal-sphere-0106\)"[^>]*stroke="#ddd6fe"/);
  });

  it('tem brilho especular, faísca de 4 pontas, traço de tendência e pedestal', () => {
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/<path d="M6\.3 8\.6[^"]*" fill="none" stroke="#ffffff"/);
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/fill="#fef9c3" stroke="#ffffff"/);
    expect(EXPECTATION_RESERVOIR_ICON).toContain('stroke="#6ee7b7"');
    expect(EXPECTATION_RESERVOIR_ICON).toContain('stroke="#a7f3d0"');
    expect(EXPECTATION_RESERVOIR_ICON).toContain('fill="url(#expectation-crystal-base-0106)"');
    for (const c of ['#94a3b8', '#475569', '#cbd5e1']) expect(EXPECTATION_RESERVOIR_ICON).toContain(c);
  });

  it('não usa mais o ícone antigo de 3 faixas', () => {
    for (const c of ['#f4f6f8', '#22c55e', '#ef4444', 'expectation-icon-clip-0105']) expect(EXPECTATION_RESERVOIR_ICON).not.toContain(c);
  });

  it('hover do botão em violeta translúcido, mantendo posição, title e aria-label', () => {
    expect(rule('.expectation-toggle:hover')).toContain('background: rgba(139, 92, 246, 0.16)');
    expect(html).toContain('id="market-expectation" class="signal-share expectation-toggle neutral" title="Acumulação em 2 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 2 Zonas mais Ativas" aria-label="Acumulação em 2 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 2 Zonas mais Ativas"');
    const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));
    const ids = [...status.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct'));
    expect(ids[ids.indexOf('market-accumulation') + 1]).toBe('market-expectation');
  });

  it('README não cita mais fundo branco no meio nem ícone de 3 faixas', () => {
    expect(readme).not.toContain('with a white background and dark high-contrast circles');
    expect(readme).not.toContain('a button with a 3-layer reservoir icon');
    expect(readme).toContain('crystal ball icon');
  });
});
