import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { activeRepeatedZones, activeSequentialDirection, rowHighlightClass } from '../app/shared/zone-highlights';
import { hasRepeatedZones, matchesRepeatedZones } from '../app/shared/repeated-zones';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');

function ok(p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow {
  return { symbol, status: 'ok', zone: p?.[p.length - 1], path: p };
}
function notOk(status: RowStatus, p: number[]): MonitorRow {
  return { symbol: 'XXXUSDT', status, path: p };
}

describe('spec 0030: "Zonas Repetidas 5x" ativa na zona atual', () => {
  it.each([
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3]],
    [[5, 6, 5, 6, 5, 6, 5, 6, 5, 6]],
    [[7, 8, 7, 8, 7, 8, 7, 8, 7, 8]],
    [[3, 2, 3, 2, 3, 2, 3, 2, 3, 2]],
    [[1, 2, 1, 2, 1, 2, 1, 2, 1, 2]],
  ])('alternância exata de 10 entradas terminando na zona atual %j → true', (p) => {
    expect(activeRepeatedZones(ok(p))).toBe(true);
    expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
  });

  it.each([
    [[5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5]],
    [[7, 8, 7, 8, 7, 8, 7, 8, 7, 8, 7, 8]],
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3]],
  ])('alternância mais longa que 10 entradas terminando na zona atual %j → tarja só com par completo (spec 0063)', (p) => {
    expect(hasRepeatedZones(p)).toBe(true); // o filtro continua listando a paridade
    const complete = p.length % 2 === 0;
    expect(activeRepeatedZones(ok(p))).toBe(complete);
    expect(rowHighlightClass(ok(p))).toBe(complete ? 'row-rep-5x' : '');
  });

  it('alternância mais longa que 10 entradas brutas, mas com 10 entradas juntadas terminando na 10ª → true', () => {
    const p = [4, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 5]; // juntado: 4,5 × 5
    expect(activeRepeatedZones(ok(p))).toBe(true);
    expect(rowHighlightClass(ok(p))).toBe('row-rep-5x');
  });

  it.each<[number[], boolean]>([
    [[2, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 3], true], // juntado: 2,3 × 5 (10ª entrada)
    [[4, 2, 3, 2, 2, 3, 2, 3, 2, 3, 2, 3], true], // juntado: 4 + 2,3 × 5 (a 10ª entrada do trecho)
    [[6, 5, 6, 6, 5, 6, 5, 5, 6, 5, 6, 5, 6], false], // juntado: 6,5 × 5 + 6 (11ª entrada, A parcial sem tarja pela spec 0063)
  ])('repetições consecutivas da mesma zona antes de juntar %j → %s', (p, expected) => {
    expect(activeRepeatedZones(ok(p))).toBe(expected);
  });

  it.each([
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 3]],
    [[5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 6, 6]],
  ])('continuação na mesma zona que completou a alternância %j → true', (p) => {
    expect(activeRepeatedZones(ok(p))).toBe(true);
  });

  it.each([
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4]],
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 1]],
    [[5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 7]],
    [[5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 4]],
    [[2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 3]],
  ])('"Zonas Repetidas 5x" no passado seguida de saída para outra zona %j → false', (p) => {
    expect(hasRepeatedZones(p)).toBe(true); // o fenômeno aconteceu no caminho
    expect(activeRepeatedZones(ok(p))).toBe(false); // mas a zona atual saiu da alternância
  });

  it.each([
    [[2, 3, 2, 3, 2, 3, 2]],
    [[2, 3, 2, 3, 2, 3]],
    [[2, 3]],
    [[2, 4, 2, 4, 2, 4, 2, 4]],
    [[1, 3, 1, 3, 1, 3, 1, 3, 1, 3]],
    [[1, 2, 3, 4, 5]],
    [[6, 5, 4, 3, 2]],
    [[5]],
    [[]],
  ])('caso inválido %j → false', (p) => {
    expect(activeRepeatedZones(ok(p as number[]))).toBe(false);
  });

  it('caminho ausente → false', () => {
    expect(activeRepeatedZones(ok(undefined))).toBe(false);
    expect(rowHighlightClass(ok(undefined))).toBe('');
  });

  it('alternância encerrada seguida de nova "Zonas Repetidas 5x" terminando na zona atual → true', () => {
    expect(activeRepeatedZones(ok([2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6]))).toBe(true);
  });

  it.each(['loading', 'error', 'unavailable'] as const)('linha com status %s → false', (status) => {
    expect(activeRepeatedZones(notOk(status, [2, 3, 2, 3, 2, 3, 2, 3]))).toBe(false);
    expect(rowHighlightClass(notOk(status, [2, 3, 2, 3, 2, 3, 2, 3]))).toBe('');
  });

  it('repetitions < 1 → false', () => {
    expect(activeRepeatedZones(ok([2, 3, 2, 3, 2, 3, 2, 3]), 0)).toBe(false);
  });

  it('não altera o caminho recebido', () => {
    const p = [2, 2, 3, 2, 3, 2, 3, 2, 3];
    activeRepeatedZones(ok(p));
    rowHighlightClass(ok(p));
    expect(p).toEqual([2, 2, 3, 2, 3, 2, 3, 2, 3]);
  });

  it('toda linha com "Zonas Repetidas 5x" ativa passa no filtro "Zonas Repetidas 5x" (mesma regra da spec 0007)', () => {
    const paths = [[2, 3, 2, 3, 2, 3, 2, 3], [5, 6, 5, 6, 5, 6, 5, 6, 7], [2, 3, 2, 3], [2, 4, 2, 4, 2, 4, 2, 4]];
    for (const p of paths) {
      if (activeRepeatedZones(ok(p))) expect(matchesRepeatedZones(ok(p))).toBe(true);
    }
  });
});

describe('spec 0030: monitoramento contínuo entre atualizações', () => {
  it('inativa → ativa (amarelo) → saiu (padrão) → voltou a entrar em 5x ativa (amarelo de novo)', () => {
    const updates: Array<[number[], string]> = [
      [[4, 2, 3, 2, 3, 2], ''], // antes de completar 5x
      [[4, 2, 3, 2, 3, 2, 3], ''], // 6 entradas alternadas
      [[4, 2, 3, 2, 3, 2, 3, 2], ''], // 7 entradas alternadas
      [[4, 2, 3, 2, 3, 2, 3, 2, 3], ''], // 8 entradas alternadas (4x): não basta mais (spec 0032)
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2], ''], // 9 entradas alternadas
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3], 'row-rep-5x'], // a zona atual completa "Zonas Repetidas 5x"
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 3], 'row-rep-5x'], // continua na mesma zona
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4], ''], // saiu para outra zona: fundo padrão
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 8], 'row-seq-up'], // Z3..Z8: 6 zonas sequenciais, continua acesa depois da 5ª (spec 0065)
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 8, 7, 8, 7], ''], // saiu da sequência; 5 entradas alternando Z7/Z8
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 8, 7, 8, 7, 8], ''], // 7 entradas alternando Z7/Z8
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 8, 7, 8, 7, 8, 7, 8], ''], // 9 entradas alternando Z7/Z8
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 8, 7, 8, 7, 8, 7, 8, 7, 8], 'row-rep-5x'], // voltou a entrar em 5x ativa
      [[4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 4, 5, 6, 7, 8, 7, 8, 7, 8, 7, 8, 7, 8, 6], ''], // saiu de novo
    ];
    const got = updates.map(([p]) => rowHighlightClass(ok(p)));
    expect(got).toEqual(updates.map(([, cls]) => cls));
  });
});

describe('spec 0030: convivência com o destaque de 5 zonas sequenciais (spec 0029)', () => {
  it('"Zonas Repetidas 5x" ativa → amarelo, sem direção de sequência', () => {
    const row = ok([2, 3, 2, 3, 2, 3, 2, 3, 2, 3]);
    expect(activeRepeatedZones(row)).toBe(true);
    expect(activeSequentialDirection(row)).toBeNull();
    expect(rowHighlightClass(row)).toBe('row-rep-5x');
  });

  it('sequência subindo ativa → verde', () => {
    const row = ok([1, 2, 3, 4, 5]);
    expect(activeRepeatedZones(row)).toBe(false);
    expect(rowHighlightClass(row)).toBe('row-seq-up');
  });

  it('sequência descendo ativa → vermelho', () => {
    const row = ok([6, 5, 4, 3, 2]);
    expect(activeRepeatedZones(row)).toBe(false);
    expect(rowHighlightClass(row)).toBe('row-seq-down');
  });

  it('sem padrão ativo na zona atual → fundo padrão', () => {
    expect(rowHighlightClass(ok([1, 2, 3, 4, 5, 4]))).toBe('');
    expect(rowHighlightClass(ok([2, 3, 2, 3, 2, 3, 2, 3, 4]))).toBe('');
    expect(rowHighlightClass(ok([3]))).toBe('');
  });

  it('nenhuma linha recebe ao mesmo tempo amarelo e verde/vermelho (varredura de caminhos)', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let n = 0; n < 3000; n++) {
      const len = Math.floor(rnd() * 14);
      const p = Array.from({ length: len }, () => 1 + Math.floor(rnd() * 8));
      const row = ok(p);
      const rep = activeRepeatedZones(row);
      const dir = activeSequentialDirection(row);
      expect(rep && dir !== null).toBe(false);
      const cls = rowHighlightClass(row);
      expect(cls).toBe(rep ? 'row-rep-5x' : dir === 'up' ? 'row-seq-up' : dir === 'down' ? 'row-seq-down' : '');
    }
  });
});

describe('spec 0030: classes na linha da tabela e estilo', () => {
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');

  it('o renderer importa rowHighlightClass com sufixo .js', () => {
    expect(renderer).toContain("import { rowHighlightClass, zoneHighlights, type ZoneHighlights } from '../shared/zone-highlights.js';");
  });

  it('updateView aplica a classe de destaque e reescreve a classe a cada atualização', () => {
    const body = renderer.slice(renderer.indexOf('function updateView('), renderer.indexOf('function setSignal('));
    expect(body).toContain('const highlight = rowHighlightClass(row);');
    expect(body).toContain("v.tr.className = 'row-' + row.status + (highlight ? ' ' + highlight : '');");
  });

  it('o destaque não depende dos checkboxes "Zonas Repetidas 5x" e "5 Zonas Sequenciais"', () => {
    const body = renderer.slice(renderer.indexOf('function updateView('), renderer.indexOf('function setSignal('));
    expect(body).not.toContain('repeatedZonesOnly');
    expect(body).not.toContain('sequentialZonesOnly');
  });

  it('o CSS pinta o fundo em amarelo translúcido, com faixa amarela e hover mais forte', () => {
    expect(css).toMatch(/--yellow: #f0b90b;/);
    expect(css).toMatch(
      /tbody tr\.row-rep-5x \{ background: rgba\(240, 185, 11, 0\.16\); box-shadow: inset 3px 0 0 var\(--yellow\); \}/,
    );
    expect(css).toMatch(/tbody tr\.row-rep-5x:hover \{ background: rgba\(240, 185, 11, 0\.26\); \}/);
  });
});
