import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { zoneListRenderKey } from '../app/shared/zone-activity';
import { ZONE_COLORS, zoneColor } from '../app/shared/zone-colors';

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app/renderer/renderer.ts'), 'utf8');
const css = fs.readFileSync(path.join(root, 'static/styles.css'), 'utf8');

describe('selos coloridos das colunas de atividade', () => {
  it('gera a chave da lista na ordem exibida', () => {
    expect(zoneListRenderKey([4, 5, 3])).toBe('4,5,3');
    expect(zoneListRenderKey([8, 1])).toBe('8,1');
    expect(zoneListRenderKey([])).toBe('');
    expect(zoneListRenderKey(undefined)).toBe('');
  });

  it('desenha as duas colunas com o mesmo selo da coluna "Zona" e do "Detalhe"', () => {
    expect(renderer).toContain('setZoneList(v.most, row.mostActiveZones)');
    expect(renderer).toContain('setZoneList(v.least, row.leastActiveZones)');
    const fn = renderer.slice(renderer.indexOf('function setZoneList'), renderer.indexOf('function updateView'));
    expect(fn).toContain('zoneBadge(z)');
    expect(fn).toContain("'zone-badges'");
    expect(fn).not.toContain('innerHTML');
    const badge = renderer.slice(renderer.indexOf('function zoneBadge'), renderer.indexOf('function createView'));
    expect(badge).toContain("span.className = 'zone-badge'");
    expect(badge).toContain('zoneColor(zone)');
    expect(renderer).toContain('zoneBadge(z) : document.createTextNode');
    expect(renderer).toContain('row.path.forEach((z, i) => {');
    expect(renderer).toContain('const badge = zoneBadge(z);');
    expect(renderer).toContain('path.appendChild(badge);');
  });

  it('limpa a chave quando a linha sai do status ok', () => {
    expect(renderer).toContain("v.most.dataset.zones = ''");
    expect(renderer).toContain("v.least.dataset.zones = ''");
    expect(renderer).toContain("setText(td, row.status === 'loading' ? '…' : '—')");
  });

  it('mantém a dica com os pontos de cada zona', () => {
    expect(renderer).toContain('v.most.title = zoneListTooltip(row.mostActiveZones, row.zoneActivity)');
    expect(renderer).toContain('v.least.title = zoneListTooltip(row.leastActiveZones, row.zoneActivity)');
  });

  it('espaça os selos como o caminho do "Detalhe" e mantém o estilo do selo', () => {
    const rule = css.match(/\.zone-badges \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('gap: 3px');
    expect(rule).toContain('inline-flex');
    expect(css.match(/\.tt-path \{[^}]*\}/)?.[0]).toContain('gap: 3px');
    const badge = css.match(/\n\.zone-badge \{[^}]*\}/)?.[0] ?? '';
    expect(badge).toContain('color: #fff');
    expect(badge).toContain('border-radius: 3px');
  });

  it('tem uma cor distinta para cada zona de 1 a 8', () => {
    const colors = [1, 2, 3, 4, 5, 6, 7, 8].map(zoneColor);
    expect(new Set(colors).size).toBe(8);
    expect(Object.keys(ZONE_COLORS)).toHaveLength(8);
    expect(zoneColor(4)).toBe('rgb(120, 160, 0)');
  });
});
