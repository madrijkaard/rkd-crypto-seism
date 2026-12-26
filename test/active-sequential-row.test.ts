import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { activeSequentialDirection } from '../app/shared/zone-highlights';
import { hasSequentialZones, matchesSequentialZones } from '../app/shared/repeated-zones';
import type { MonitorRow, RowStatus } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');

function ok(p: number[] | undefined, symbol = 'AAAUSDT'): MonitorRow {
  return { symbol, status: 'ok', zone: p?.[p.length - 1], path: p };
}
function notOk(status: RowStatus, p: number[]): MonitorRow {
  return { symbol: 'XXXUSDT', status, path: p };
}

describe('spec 0029: direção da sequência de 5 zonas ativa na zona atual', () => {
  it.each([
    [[1, 2, 3, 4, 5]],
    [[7, 6, 5, 4, 3, 4, 5, 6, 8]],
  ])('sequência subindo terminando na zona atual %j → up', (p) => {
    expect(activeSequentialDirection(ok(p))).toBe('up');
  });

  it.each([
    [[6, 5, 4, 3, 2]],
    [[1, 2, 3, 4, 5, 4, 3, 2, 1]],
  ])('sequência descendo terminando na zona atual %j → down', (p) => {
    expect(activeSequentialDirection(ok(p))).toBe('down');
  });

  it.each([
    [[1, 2, 3, 4, 5, 4]],
    [[7, 6, 5, 4, 3, 4]],
    [[1, 2, 3, 4, 5, 2]],
    [[1, 5, 4, 3]],
  ])('sequência de 5 zonas no passado seguida de inversão na zona atual %j → null', (p) => {
    expect(hasSequentialZones(p)).toBe(true); // a sequência existiu no caminho
    expect(activeSequentialDirection(ok(p))).toBeNull(); // mas a zona atual não faz mais parte dela
  });

  it.each([
    [[1, 2, 3, 4, 5, 5], 'up'],
    [[1, 2, 3, 4, 5, 5, 5], 'up'],
    [[6, 5, 4, 3, 2, 2], 'down'],
  ] as const)('repetição consecutiva na zona atual %j → %s', (p, dir) => {
    expect(activeSequentialDirection(ok([...p]))).toBe(dir);
  });

  it.each([[[1, 2, 3, 4]], [[1, 4]], [[8, 5]], [[5]], [[]], [[3, 7, 6, 5, 4]]])(
    'sequência incompleta %j → null',
    (p) => {
      expect(activeSequentialDirection(ok(p as number[]))).toBeNull();
    },
  );

  it('caminho ausente → null', () => {
    expect(activeSequentialDirection(ok(undefined))).toBeNull();
  });

  it('sequência encerrada que inicia outra válida na direção oposta terminando na zona atual', () => {
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 4, 3, 2, 1]))).toBe('down');
    expect(activeSequentialDirection(ok([6, 5, 4, 3, 2, 3, 4, 5, 6]))).toBe('up');
  });

  it.each(['loading', 'error', 'unavailable'] as const)('linha com status %s → null', (status) => {
    expect(activeSequentialDirection(notOk(status, [1, 2, 3, 4, 5]))).toBeNull();
    expect(activeSequentialDirection(notOk(status, [6, 5, 4, 3, 2]))).toBeNull();
  });

  it('inversão por salto que cobre 5 zonas implícitas ativa o destaque na zona atual (spec 0037)', () => {
    // Z5 → Z1 desce 4 zonas de uma vez: Z5, [Z4], [Z3], [Z2], Z1 cobre 5 zonas e termina na zona atual.
    expect(activeSequentialDirection(ok([1, 2, 3, 4, 5, 1]))).toBe('down');
  });

  it('spec 0037: a zona atual ativa o destaque só quando é o ponto em que a sequência cobre 5 zonas, contando as implícitas', () => {
    const expected: Array<[number[], string | null]> = [
      [[2, 4, 6], 'up'], // |6 − 2| + 1 = 5
      [[3, 1, 2, 5, 6], 'up'], // subida 1, 2, 5 já cobriu 5 zonas; Z6 continua a sequência (spec 0065)
      [[1, 5], 'up'],
      [[2, 3, 4, 5, 6, 7], 'up'], // spec 0065: continua depois da 5ª zona
      [[8, 6, 4], 'down'],
      [[2, 7, 5, 3], 'down'],
      [[8, 4], 'down'],
    ];
    for (const [p, dir] of expected) expect(activeSequentialDirection(ok(p)), p.join(',')).toBe(dir);
  });

  it('não altera o caminho recebido', () => {
    const p = [1, 2, 3, 4, 5, 5];
    activeSequentialDirection(ok(p));
    expect(p).toEqual([1, 2, 3, 4, 5, 5]);
  });

  it('toda linha com direção ativa passa no filtro "5 Zonas Sequenciais" (mesma regra da spec 0017)', () => {
    const paths = [[1, 2, 3, 4, 5], [2, 4, 6], [8, 6, 4], [1, 2, 3, 4, 5, 4], [1, 2, 3, 4], [3, 1, 2, 5, 6]];
    for (const p of paths) {
      if (activeSequentialDirection(ok(p)) !== null) expect(matchesSequentialZones(ok(p))).toBe(true);
    }
  });
});

describe('spec 0029: classes na linha da tabela e estilo', () => {
  const renderer = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8');

  it('o renderer importa a classe de destaque (spec 0030) com sufixo .js', () => {
    expect(renderer).toContain("import { rowHighlightClass, zoneHighlights, type ZoneHighlights } from '../shared/zone-highlights.js';");
  });

  it('updateView aplica row-seq-up / row-seq-down conforme a direção ativa e reescreve a classe a cada atualização', () => {
    const body = renderer.slice(renderer.indexOf('function updateView('), renderer.indexOf('function setSignal('));
    expect(body).toContain('const highlight = rowHighlightClass(row);');
    expect(body).toContain(
      "v.tr.className = 'row-' + row.status + (highlight ? ' ' + highlight : '');",
    );
  });

  it('o destaque não depende do checkbox "5 Zonas Sequenciais"', () => {
    const body = renderer.slice(renderer.indexOf('function updateView('), renderer.indexOf('function setSignal('));
    expect(body).not.toContain('sequentialZonesOnly');
  });

  it('o CSS pinta o fundo em azul e laranja translúcidos, com hover mais forte', () => {
    expect(css).toMatch(/tbody tr\.row-seq-up \{ background: rgba\(77, 171, 255, 0\.16\); box-shadow: inset 3px 0 0 #4dabff; \}/);
    expect(css).toMatch(/tbody tr\.row-seq-down \{ background: rgba\(255, 159, 28, 0\.16\); box-shadow: inset 3px 0 0 #ff9f1c; \}/);
    expect(css).toMatch(/tbody tr\.row-seq-up:hover \{ background: rgba\(77, 171, 255, 0\.26\); \}/);
    expect(css).toMatch(/tbody tr\.row-seq-down:hover \{ background: rgba\(255, 159, 28, 0\.26\); \}/);
  });
});
