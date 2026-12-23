import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { findRepeatedZoneRuns, findSequentialZoneRuns, zoneHighlights } from '../app/shared/zone-highlights.js';
import { hasRepeatedZones, hasSequentialZones } from '../app/shared/repeated-zones.js';

const root = path.resolve(__dirname, '..');
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('realce de Zonas Repetidas 5x no Detalhe', () => {
  it('realça as 10 entradas do trecho alternado (spec 0032)', () => {
    expect(zoneHighlights([2, 3, 2, 3, 2, 3, 2, 3, 2, 3])).toEqual({ repeated: range(0, 9), sequential: [], sequentialUp: [], sequentialDown: [] });
  });

  it('realça só o trecho, mantendo as zonas de fora', () => {
    const h = zoneHighlights([6, 5, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 7]);
    expect(h.repeated).toEqual(range(2, 11));
  });

  it('realça o trecho inteiro quando a alternância passa de 10 (spec 0062)', () => {
    expect(zoneHighlights([7, 8, 7, 8, 7, 8, 7, 8, 7, 8, 7, 8]).repeated).toEqual(range(0, 11));
  });

  it('realça vários trechos separados', () => {
    const p = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5];
    expect(zoneHighlights(p).repeated).toEqual(range(0, 19));
    expect(findRepeatedZoneRuns(p)).toEqual([[0, 9], [10, 19]]);
    const q = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 4, 8, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6];
    expect(zoneHighlights(q).repeated).toEqual([...range(0, 9), ...range(12, 21)]);
  });

  it('não realça com só 3 ou 4 repetições nem com zonas não vizinhas', () => {
    expect(zoneHighlights([2, 3, 2, 3, 2, 3]).repeated).toEqual([]);
    expect(zoneHighlights([2, 3, 2, 3, 2, 3, 2, 3]).repeated).toEqual([]);
    expect(zoneHighlights([2, 4, 2, 4, 2, 4, 2, 4]).repeated).toEqual([]);
  });
});

describe('realce de 5 Zonas Sequenciais no Detalhe', () => {
  it('realça o trecho monotônico', () => {
    expect(zoneHighlights([1, 2, 3, 4, 5])).toEqual({ repeated: [], sequential: range(0, 4), sequentialUp: range(0, 4), sequentialDown: [] });
  });

  it('realça trechos com saltos que cobrem 5 zonas implícitas, até o fim da sequência (spec 0065)', () => {
    expect(zoneHighlights([1, 4]).sequential).toEqual([]);
    expect(zoneHighlights([1, 5]).sequential).toEqual([0, 1]);
    expect(zoneHighlights([2, 4, 6]).sequential).toEqual([0, 1, 2]);
    expect(zoneHighlights([1, 3, 5, 7]).sequential).toEqual([0, 1, 2, 3]); // Z1, Z3, [Z4], Z5 já cobre 5 zonas; Z7 continua
    expect(zoneHighlights([1, 2, 3, 5, 7]).sequential).toEqual(range(0, 4)); // continua depois de Z5, até Z7
  });

  it('realça todas as zonas do trecho quando ele tem mais de 5 (spec 0065)', () => {
    expect(zoneHighlights([2, 3, 4, 5, 6, 7]).sequential).toEqual(range(0, 5));
  });

  it('realça só o trecho válido e deixa de fora o que as inversões quebram', () => {
    // Z1 Z3 Z2 quebra; depois Z2 Z4 Z6 cobre 5 zonas com saltos implícitos, e Z7 continua (spec 0065).
    expect(zoneHighlights([1, 3, 2, 4, 6, 7]).sequential).toEqual([2, 3, 4, 5]);
    // Z1 Z3 Z2 quebra; depois Z2 Z3 Z4 Z6 cobre 5 zonas, e Z7 continua.
    expect(zoneHighlights([1, 3, 2, 3, 4, 6, 7]).sequential).toEqual([2, 3, 4, 5, 6]);
  });

  it('realça vários trechos separados', () => {
    const p = [1, 2, 3, 4, 5, 3, 8, 4];
    // subida 1..5 (posições 0..4); descida 5, 3 cobre só 3 zonas; subida 3, 8 cobre 6; descida 8, 4 cobre 5 (spec 0037)
    expect(zoneHighlights(p).sequential).toEqual(range(0, 7));
    expect(findSequentialZoneRuns(p)).toEqual([[0, 4], [5, 6], [6, 7]]);
  });

  it('inclui o ponto de inversão quando ele pertence aos dois trechos válidos', () => {
    const p = [1, 5, 1];
    expect(findSequentialZoneRuns(p)).toEqual([[0, 1], [1, 2]]);
    expect(zoneHighlights(p).sequential).toEqual([0, 1, 2]); // os dois saltos cobrem 5 zonas (spec 0037)
  });

  it('não realça trechos que cobrem só 4 zonas', () => {
    expect(zoneHighlights([1, 2, 3, 4]).sequential).toEqual([]);
    expect(zoneHighlights([8, 5, 8]).sequential).toEqual([]);
    expect(zoneHighlights([8, 4, 8]).sequential).toEqual([0, 1, 2]); // cada salto Z8 → Z4 e Z4 → Z8 cobre 5 zonas (spec 0037)
  });
});

describe('os dois padrões, nenhum padrão e casos de borda', () => {
  it('marca a mesma zona nos dois padrões quando ela pertence a ambos', () => {
    // 3,4,3,4,3,4,3,4,3,4 é repetidas 5x; a subida Z3, Z4, Z6, Z8 (posições 8..11) é sequencial
    const p = [3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 6, 8];
    const h = zoneHighlights(p);
    expect(h.repeated).toEqual(range(0, 9));
    // a subida começa em Z3 (posição 8): Z3, Z4, Z6 cobre só 4 zonas (|6 − 3| + 1); Z3..Z8 cobre 6 e é o primeiro ponto >= 5 (spec 0037)
    expect(h.sequential).toEqual([8, 9, 10, 11]);
    const q = [3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 5, 6, 7];
    const hq = zoneHighlights(q);
    expect(hq.sequential).toEqual([8, 9, 10, 11, 12]);
    expect(hq.repeated.filter((i) => hq.sequential.includes(i))).toEqual([8, 9]);
  });

  it('devolve listas vazias quando não há nenhum padrão', () => {
    expect(zoneHighlights([1, 3, 2, 4, 3])).toEqual({ repeated: [], sequential: [], sequentialUp: [], sequentialDown: [] });
    expect(zoneHighlights([])).toEqual({ repeated: [], sequential: [], sequentialUp: [], sequentialDown: [] });
    expect(zoneHighlights(undefined)).toEqual({ repeated: [], sequential: [], sequentialUp: [], sequentialDown: [] });
    expect(zoneHighlights(null)).toEqual({ repeated: [], sequential: [], sequentialUp: [], sequentialDown: [] });
    expect(zoneHighlights([4])).toEqual({ repeated: [], sequential: [], sequentialUp: [], sequentialDown: [] });
  });

  it('junta repetições consecutivas e realça todas as posições exibidas correspondentes', () => {
    const p = [2, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3];
    expect(zoneHighlights(p).repeated).toEqual(range(0, 10));
    const q = [1, 1, 3, 5];
    expect(zoneHighlights(q).sequential).toEqual(range(0, 3)); // Z1, Z3, Z5 cobre 5 zonas com implícitas (spec 0037)
    const t = [1, 1, 2, 3, 3, 4, 5, 6, 6];
    expect(zoneHighlights(t).sequential).toEqual(range(0, 8)); // 6 entradas juntadas (até Z6), todas as posições repetidas (spec 0065)
  });

  it('é coerente com os filtros: realce de repetidas sse a linha passa no filtro; aura de sequência sse a linha passa no filtro (spec 0037)', () => {
    const cases: number[][] = [
      [2, 3, 2, 3, 2, 3, 2, 3], [2, 3, 2, 3, 2, 3], [1, 2, 3, 4, 5], [1, 2, 3, 4], [8, 5], [1, 5],
      [1, 3, 2, 4, 6, 7], [3, 4, 3, 4, 3, 4, 3, 4, 6, 8], [1, 3, 5, 4, 6], [], [4], [5, 6, 7, 8],
      [2, 2, 3, 2, 3, 2, 3, 2, 3], [1, 5, 1], [1, 2, 1, 2, 1, 2, 1, 2, 6, 5, 6, 5, 6, 5, 6, 5],
    ];
    // caminhos pseudoaleatórios
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 400; n++) {
      const len = Math.floor(rnd() * 16);
      cases.push(Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8)));
    }
    for (const p of cases) {
      const h = zoneHighlights(p);
      expect(h.repeated.length > 0, 'repeated ' + p.join(',')).toBe(hasRepeatedZones(p));
      // spec 0037: a aura de sequência usa a mesma amplitude com implícitas do filtro
      expect(h.sequential.length > 0, 'sequential ' + p.join(',')).toBe(hasSequentialZones(p));
      for (const i of [...h.repeated, ...h.sequential]) expect(i).toBeLessThan(p.length);
    }
  });
});

describe('aura branca no balão da coluna Detalhe', () => {
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');

  it('define a classe zone-aura com brilho branco', () => {
    const rule = css.match(/\.tt-path \.zone-badge\.zone-aura\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('box-shadow');
    expect(rule).toMatch(/#fff|rgba\(255, 255, 255/);
  });

  it('aplica a classe no balão do Detalhe a partir de zoneHighlights, sem olhar os checkboxes', () => {
    expect(renderer).toContain("from '../shared/zone-highlights.js'");
    expect(renderer).toContain('zoneHighlights(row.path)');
    expect(renderer).toContain("badge.classList.add('zone-aura')");
    const block = renderer.slice(renderer.indexOf('zoneHighlights(row.path)'), renderer.indexOf('tooltip.replaceChildren(title, path)'));
    expect(block).not.toMatch(/repeatedZonesOnly|sequentialZonesOnly/);
  });

  it('não altera o layout do selo: a regra da aura só usa box-shadow', () => {
    const rule = css.match(/\.tt-path \.zone-badge\.zone-aura\s*\{([^}]*)\}/)?.[1] ?? '';
    const props = rule.split(';').map((s) => s.trim().split(':')[0]).filter(Boolean);
    expect(props).toEqual(['box-shadow']);
  });
});
