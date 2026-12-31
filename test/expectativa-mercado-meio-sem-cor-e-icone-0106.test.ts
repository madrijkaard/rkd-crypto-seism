import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EXPECTATION_RESERVOIR_ICON } from '../app/shared/expectation-reservoir-icon';

// Spec 0106: repartimento do meio da "Acumulação em 2 Zonas mais Ativas" sem cor; ícone substituído pela spec 0126.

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

describe('spec 0106 e 0126: ícone, botão e README', () => {
  it('mantém constante, tamanho 24×24, viewBox e aria-hidden', () => {
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/^<svg [^>]*width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">/);
    expect(EXPECTATION_RESERVOIR_ICON.endsWith('</svg>')).toBe(true);
    expect((EXPECTATION_RESERVOIR_ICON.match(/<svg/g) ?? []).length).toBe(1);
  });

  it('desenha duas linhas paralelas azuis (spec 0126)', () => {
    expect(EXPECTATION_RESERVOIR_ICON.match(/<line [^>]*>/g)).toEqual([
      '<line x1="2" y1="5" x2="22" y2="5" stroke="#4dabff" stroke-width="1.6"/>',
      '<line x1="2" y1="19" x2="22" y2="19" stroke="#4dabff" stroke-width="1.6"/>',
    ]);
  });

  it('mantém a faixa translúcida âmbar e o ziguezague claro', () => {
    expect(EXPECTATION_RESERVOIR_ICON).toContain('<linearGradient id="expectation-band-0126"');
    expect(EXPECTATION_RESERVOIR_ICON).toContain('stop-color="#f0b90b"');
    expect(EXPECTATION_RESERVOIR_ICON).toMatch(/<polyline [^>]*stroke="#d1d4dc"/);
  });

  it('não usa mais o ícone antigo de 3 faixas nem a bola de cristal', () => {
    for (const c of ['#f4f6f8', '#22c55e', '#ef4444', 'expectation-icon-clip-0105', 'expectation-crystal']) {
      expect(EXPECTATION_RESERVOIR_ICON).not.toContain(c);
    }
  });

  it('hover do botão em violeta translúcido, mantendo posição, title e aria-label', () => {
    expect(rule('.expectation-toggle:hover')).toContain('background: rgba(139, 92, 246, 0.16)');
    expect(html).toContain('id="market-expectation" class="signal-share expectation-toggle neutral" title="Acumulação em 2 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 2 Zonas mais Ativas" aria-label="Acumulação em 2 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 2 Zonas mais Ativas"');
    const status = html.slice(html.indexOf('<div id="status-levels"'), html.indexOf('<div class="filter">'));
    const ids = [...status.matchAll(/id="(market-[a-z-]+)"/g)].map((m) => m[1]).filter((id) => !id.endsWith('-icon') && !id.endsWith('-pct'));
    expect(ids[ids.indexOf('market-accumulation') + 1]).toBe('market-expectation');
  });

  it('README descreve o novo ícone e não cita mais fundo branco no meio nem ícone de 3 faixas', () => {
    expect(readme).not.toContain('with a white background and dark high-contrast circles');
    expect(readme).not.toContain('a button with a 3-layer reservoir icon');
    expect(readme).toContain('Since spec 0126, this button uses the same zigzag icon');
    expect(readme).not.toContain('crystal ball icon');
  });
});
