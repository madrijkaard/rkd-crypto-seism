import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0070: ícone de Lateralização passa a ser o medidor com agulha central branca.
// Spec 0092: o botão de Lateralização foi removido junto com o seu ícone; os medidores de Sobrecomprado e Sobrevendido foram removidos pela spec 0130.

const root = path.resolve(__dirname, '..');
const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

describe('spec 0070: medidor com seta central na Lateralização (botão removido pela spec 0092)', () => {
  it('o ícone da Lateralização saiu com o botão', () => {
    expect(fs.existsSync(path.join(root, 'app', 'shared', 'lateral-share.ts'))).toBe(false);
    expect(renderer).not.toContain('LATERAL_ICON');
  });

});
