import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { collapseConsecutive, filterRepeatedZones, hasRepeatedZones, matchesRepeatedZones } from '../app/shared/repeated-zones';
import type { MonitorRow } from '../app/shared/monitor-types';

const rep = (a: number, b: number, n: number) => Array.from({ length: n }, () => [a, b]).flat();

const ok = (symbol: string, path?: number[]): MonitorRow => ({ symbol, status: 'ok', zone: 3, path });
const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);

describe('detecção de zonas repetidas 5x', () => {
  it('os três exemplos do usuário atendem', () => {
    // Spec 0032: os exemplos originais tinham 4 repetições; agora precisam de 5 (10 entradas).
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3, 2, 3, 2, 3])).toBe(true);
    expect(hasRepeatedZones([5, 6, 5, 6, 5, 6, 5, 6, 5, 6])).toBe(true);
    expect(hasRepeatedZones([7, 8, 7, 8, 7, 8, 7, 8, 7, 8])).toBe(true);
  });
  it('mais de 5 repetições também atendem', () => {
    expect(hasRepeatedZones(rep(2, 3, 6))).toBe(true);
  });
  it('ordem invertida do par atende', () => {
    expect(hasRepeatedZones(rep(3, 2, 5))).toBe(true);
  });
  it('só 3 ou 4 repetições não atende', () => {
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3])).toBe(false);
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3, 2])).toBe(false);
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3, 2, 3])).toBe(false);
    expect(hasRepeatedZones([2, 3, 2, 3, 2, 3, 2, 3, 2])).toBe(false);
  });
  it('zonas não vizinhas (Z2/Z4) não atendem', () => {
    expect(hasRepeatedZones(rep(2, 4, 5))).toBe(false);
    expect(hasRepeatedZones(rep(1, 8, 5))).toBe(false);
  });
  it('junta entradas consecutivas iguais antes de comparar', () => {
    expect(collapseConsecutive([2, 2, 3, 2, 3, 3, 3, 2, 3, 2, 3, 2, 3])).toEqual([2, 3, 2, 3, 2, 3, 2, 3, 2, 3]);
    expect(hasRepeatedZones([2, 2, 3, 2, 3, 3, 3, 2, 3, 2, 3, 2, 3])).toBe(true);
    expect(hasRepeatedZones([2, 2, 2, 2, 2, 2, 2, 2])).toBe(false);
  });
  it('histórico vazio, ausente ou curto não atende', () => {
    expect(hasRepeatedZones([])).toBe(false);
    expect(hasRepeatedZones(undefined)).toBe(false);
    expect(hasRepeatedZones([2, 3])).toBe(false);
  });
  it('padrão no meio do histórico atende', () => {
    expect(hasRepeatedZones([1, 4, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 8, 2])).toBe(true);
    expect(hasRepeatedZones([1, 4, 5, 6, 5, 6, 5, 6, 5, 7, 8])).toBe(false);
  });
  it('alternância entre pares diferentes não atende', () => {
    expect(hasRepeatedZones([2, 3, 2, 3, 4, 3, 4, 3, 4, 3])).toBe(false);
  });
  it('não altera o histórico recebido', () => {
    const p = [2, 2, 3, 2, 3, 2, 3, 2, 3];
    const copy = [...p];
    hasRepeatedZones(p);
    expect(p).toEqual(copy);
  });
});

describe('filtro de linhas por zonas repetidas 5x', () => {
  const rows: MonitorRow[] = [
    ok('ETHUSDT', [2, 3, 2, 3, 2, 3, 2, 3, 2, 3]),
    { symbol: 'XMRUSDT', status: 'unavailable' },
    ok('BTCUSDT', [1, 2, 3, 4]),
    ok('SOLUSDT', rep(7, 8, 5)),
    { symbol: 'AAAUSDT', status: 'loading' },
  ];
  it('desativado devolve todas as linhas', () => {
    expect(syms(filterRepeatedZones(rows, false))).toEqual(syms(rows));
  });
  it('ativado mantém só as linhas ok com o fenômeno, na ordem recebida', () => {
    expect(syms(filterRepeatedZones(rows, true))).toEqual(['ETHUSDT', 'SOLUSDT']);
    expect(matchesRepeatedZones({ symbol: 'ZUSDT', status: 'error', path: rep(2, 3, 5) })).toBe(false);
  });
  it('não altera a lista original', () => {
    const copy = [...rows];
    filterRepeatedZones(rows, true);
    filterRepeatedZones(rows, false);
    expect(rows).toEqual(copy);
  });
});

// ---- 5 Zonas Sequenciais ----
import { filterSequentialZones, hasSequentialZones, matchesSequentialZones, SEQUENTIAL_ZONES } from '../app/shared/repeated-zones';

describe('detecção de 5 zonas sequenciais (contando zonas implícitas)', () => {
  it('a constante exige 5 zonas', () => {
    expect(SEQUENTIAL_ZONES).toBe(5);
  });
  it('Z1, Z2, Z3, Z4, Z5 atende (exatamente 5 seguidas)', () => {
    expect(hasSequentialZones([1, 2, 3, 4, 5])).toBe(true);
    expect(hasSequentialZones([3, 4, 5, 6, 7])).toBe(true);
    expect(hasSequentialZones([4, 5, 6, 7, 8])).toBe(true);
  });
  it('Z1, Z5 atende (salto com diferença exatamente 4)', () => {
    expect(hasSequentialZones([1, 5])).toBe(true);
    expect(hasSequentialZones([3, 7])).toBe(true);
    expect(hasSequentialZones([4, 8])).toBe(true);
  });
  it('Z8, Z4 atende (descendo)', () => {
    expect(hasSequentialZones([8, 4])).toBe(true);
    expect(hasSequentialZones([5, 4, 3, 2, 1])).toBe(true);
    expect(hasSequentialZones([8, 6, 5, 4])).toBe(true);
  });
  it('Z2, Z4, Z6 atende (saltos com zonas implícitas)', () => {
    expect(hasSequentialZones([2, 4, 6])).toBe(true);
    expect(hasSequentialZones([4, 6, 8])).toBe(true);
    expect(hasSequentialZones([1, 3, 4, 5])).toBe(true);
  });
  it('Z1, Z8 atende', () => {
    expect(hasSequentialZones([1, 8])).toBe(true);
  });
  it('mais de 5 seguidas atende', () => {
    expect(hasSequentialZones([2, 3, 4, 5, 6, 7])).toBe(true);
    expect(hasSequentialZones([8, 7, 6, 5, 4, 3])).toBe(true);
  });
  it('padrão no meio do histórico atende', () => {
    expect(hasSequentialZones([8, 2, 3, 4, 5, 6, 7, 2, 1])).toBe(true);
    expect(hasSequentialZones([1, 6, 5, 4, 3, 2, 7])).toBe(true);
    expect(hasSequentialZones([1, 8, 5, 6, 5])).toBe(true);
  });
  it('Z1, Z4 não atende mais (cobre só 4 zonas, diferença 3)', () => {
    expect(hasSequentialZones([1, 4])).toBe(false);
    expect(hasSequentialZones([1, 2, 3, 4])).toBe(false);
    expect(hasSequentialZones([3, 4, 5, 6])).toBe(false);
    expect(hasSequentialZones([5, 6, 7, 8])).toBe(false);
    expect(hasSequentialZones([4, 3, 2, 1])).toBe(false);
  });
  it('Z8, Z5, Z1, Z3, Z4 e Z5, Z7, Z8 não atendem mais', () => {
    expect(hasSequentialZones([8, 5])).toBe(false);
    expect(hasSequentialZones([1, 3, 4])).toBe(false);
    expect(hasSequentialZones([5, 7, 8])).toBe(false);
    expect(hasSequentialZones([3, 4, 6, 7])).toBe(true); // sobe de 3 a 7: diferença 4
    expect(hasSequentialZones([1, 3, 5, 7])).toBe(true); // sobe de 1 a 7: diferença 6
  });
  it('Z1, Z3 não atende', () => {
    expect(hasSequentialZones([1, 3])).toBe(false);
    expect(hasSequentialZones([3, 4, 5])).toBe(false);
    expect(hasSequentialZones([6, 5, 4])).toBe(false);
  });
  it('ida e volta Z3, Z4, Z5, Z6, Z5 não atende', () => {
    expect(hasSequentialZones([3, 4, 5, 6, 5])).toBe(false);
    expect(hasSequentialZones([3, 4, 5, 4])).toBe(false);
    expect(hasSequentialZones([5, 4, 3, 4])).toBe(false);
  });
  it('Z1, Z2, Z4, Z3, Z5, Z6 não atende (as inversões quebram os trechos)', () => {
    expect(hasSequentialZones([1, 2, 4, 3, 5, 6])).toBe(false);
    expect(hasSequentialZones([1, 3, 5, 4, 6])).toBe(true); // 1 até 5 já cobre 5 zonas
    expect(hasSequentialZones([2, 4, 3, 5])).toBe(false);
    expect(hasSequentialZones([1, 3, 2, 4])).toBe(false);
  });
  it('junta entradas consecutivas iguais antes de comparar', () => {
    expect(hasSequentialZones([3, 3, 4, 5, 5, 5, 6, 7])).toBe(true);
    expect(hasSequentialZones([5, 5, 4, 4, 3, 2, 1, 1])).toBe(true);
    expect(hasSequentialZones([8, 8, 4])).toBe(true);
    expect(hasSequentialZones([3, 3, 4, 5, 5, 5, 6])).toBe(false);
    expect(hasSequentialZones([3, 3, 3, 3])).toBe(false);
  });
  it('histórico vazio ou ausente não atende', () => {
    expect(hasSequentialZones([])).toBe(false);
    expect(hasSequentialZones(undefined)).toBe(false);
    expect(hasSequentialZones([4])).toBe(false);
  });
  it('não altera o histórico recebido', () => {
    const p = [1, 1, 3, 4, 5];
    const copy = [...p];
    hasSequentialZones(p);
    expect(p).toEqual(copy);
  });
});

describe('rótulo do checkbox de 5 zonas sequenciais', () => {
  it('não tem mais o check-box "Sobrecompra/Sobrevenda" nem os botões que o substituíram (spec 0130)', () => {
    const html = readFileSync('static/index.html', 'utf8');
    // Spec 0044 e 0130: o check-box "Sobrecompra/Sobrevenda" e os botões que o substituíram foram removidos.
    expect(html).not.toContain('sequential-zones-filter');
    expect(html).not.toContain('id="market-overbought"');
    expect(html).not.toContain('id="market-oversold"');
    expect(html).not.toContain('4 Zonas Sequenciais');
    expect(html).not.toContain('Sequ\u00eanciais');
  });
});

describe('filtro de linhas por 5 zonas sequenciais e interseção', () => {
  const rows: MonitorRow[] = [
    ok('SEQUSDT', [3, 4, 5, 6, 7]),
    ok('REPUSDT', [2, 3, 2, 3, 2, 3, 2, 3, 2, 3]),
    ok('BOTHUSDT', [1, 2, 3, 4, 5, 4, 5, 4, 5, 4, 5, 4, 5]),
    ok('FOURUSDT', [3, 4, 5, 6]), // cobria 4 zonas: atendia antes, não atende mais
    ok('NONEUSDT', [1, 2, 1]),
    { symbol: 'ERRUSDT', status: 'error', path: [3, 4, 5, 6, 7] },
    { symbol: 'AAAUSDT', status: 'loading' },
  ];
  it('desativado devolve todas as linhas', () => {
    expect(syms(filterSequentialZones(rows, false))).toEqual(syms(rows));
  });
  it('ativado mantém só as linhas ok com a sequência de 5 zonas, na ordem recebida', () => {
    expect(syms(filterSequentialZones(rows, true))).toEqual(['SEQUSDT', 'BOTHUSDT']);
    expect(matchesSequentialZones({ symbol: 'X', status: 'unavailable', path: [3, 4, 5, 6, 7] })).toBe(false);
  });
  it('linha que cobria só 4 zonas não passa mais', () => {
    expect(hasSequentialZones(rows[3].path, 4)).toBe(true);
    expect(hasSequentialZones(rows[3].path)).toBe(false);
  });
  it('interseção com zonas repetidas dá o mesmo resultado em qualquer ordem', () => {
    const a = filterSequentialZones(filterRepeatedZones(rows, true), true);
    const b = filterRepeatedZones(filterSequentialZones(rows, true), true);
    expect(syms(a)).toEqual(['BOTHUSDT']);
    expect(syms(b)).toEqual(['BOTHUSDT']);
    expect(hasRepeatedZones(rows[2].path)).toBe(true);
    expect(hasSequentialZones(rows[2].path)).toBe(true);
  });
  it('com um dos filtros desativado vale só o outro', () => {
    expect(syms(filterSequentialZones(filterRepeatedZones(rows, true), false))).toEqual(['REPUSDT', 'BOTHUSDT']);
    expect(syms(filterRepeatedZones(filterSequentialZones(rows, true), false))).toEqual(['SEQUSDT', 'BOTHUSDT']);
  });
  it('não altera a lista original', () => {
    const copy = rows.map((r) => ({ ...r }));
    filterSequentialZones(rows, true);
    filterSequentialZones(rows, false);
    expect(rows).toEqual(copy);
  });
});
