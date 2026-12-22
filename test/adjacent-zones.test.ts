import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { hasAdjacentTopZones, matchesAdjacentTopZones } from '../app/shared/zone-activity';
import type { MonitorRow as AdjRow } from '../app/shared/monitor-types';

/** Spec 0058: o filtro da tabela saiu do app; o auxiliar repete a regra antiga para conferir a regra das vizinhas e as combinações. */
const filterAdjacentTopZones = (rows: readonly AdjRow[], enabled: boolean): AdjRow[] =>
  enabled ? rows.filter(matchesAdjacentTopZones) : [...rows];
import { filterRepeatedZones, filterSequentialZones } from '../app/shared/repeated-zones';
import { filterRows } from '../app/shared/table-filter';
import type { MonitorRow } from '../app/shared/monitor-types';

const syms = (r: MonitorRow[]) => r.map((x) => x.symbol);

function permutations<T>(arr: readonly T[]): T[][] {
  if (arr.length <= 1) return [[...arr]];
  return arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p]));
}

describe('detecção de 3 zonas mais ativas vizinhas imediatas', () => {
  it('os quatro exemplos do usuário atendem', () => {
    expect(hasAdjacentTopZones([5, 3, 4])).toBe(true);
    expect(hasAdjacentTopZones([8, 6, 7])).toBe(true);
    expect(hasAdjacentTopZones([4, 3, 5])).toBe(true);
    expect(hasAdjacentTopZones([6, 7, 5])).toBe(true);
  });
  it('a ordem não importa: todas as permutações de cada bloco atendem', () => {
    for (let start = 1; start <= 6; start++) {
      const block = [start, start + 1, start + 2];
      for (const p of permutations(block)) expect(hasAdjacentTopZones(p), p.join(',')).toBe(true);
    }
  });
  it('as pontas Z1, Z2, Z3 e Z6, Z7, Z8 atendem', () => {
    expect(hasAdjacentTopZones([3, 1, 2])).toBe(true);
    expect(hasAdjacentTopZones([7, 8, 6])).toBe(true);
  });
  it('os inválidos citados não atendem', () => {
    expect(hasAdjacentTopZones([5, 3, 2])).toBe(false);
    expect(hasAdjacentTopZones([1, 8, 2])).toBe(false);
  });
  it('blocos com buraco ou espalhados não atendem', () => {
    expect(hasAdjacentTopZones([2, 3, 5])).toBe(false);
    expect(hasAdjacentTopZones([1, 3, 5])).toBe(false);
    expect(hasAdjacentTopZones([1, 4, 8])).toBe(false);
    expect(hasAdjacentTopZones([4, 6, 8])).toBe(false);
  });
  it('zonas repetidas não atendem', () => {
    expect(hasAdjacentTopZones([4, 4, 5])).toBe(false);
    expect(hasAdjacentTopZones([3, 3, 3])).toBe(false);
    expect(hasAdjacentTopZones([5, 4, 5])).toBe(false);
  });
  it('menos ou mais de 3 zonas não atende', () => {
    expect(hasAdjacentTopZones([3, 4])).toBe(false);
    expect(hasAdjacentTopZones([4])).toBe(false);
    expect(hasAdjacentTopZones([])).toBe(false);
    expect(hasAdjacentTopZones([3, 4, 5, 6])).toBe(false);
  });
  it('lista ausente não atende', () => {
    expect(hasAdjacentTopZones(undefined)).toBe(false);
    expect(hasAdjacentTopZones(null)).toBe(false);
  });
  it('zonas fora de 1..8 ou não inteiras não atendem', () => {
    expect(hasAdjacentTopZones([0, 1, 2])).toBe(false);
    expect(hasAdjacentTopZones([8, 9, 7])).toBe(false);
    expect(hasAdjacentTopZones([3.5, 4.5, 5.5])).toBe(false);
    expect(hasAdjacentTopZones([NaN, 4, 5])).toBe(false);
  });
  it('não altera a lista recebida', () => {
    const z = [5, 3, 4];
    hasAdjacentTopZones(z);
    expect(z).toEqual([5, 3, 4]);
  });
});

describe('filtro de linhas "Apenas Vizinhos"', () => {
  const row = (symbol: string, mostActiveZones?: number[], extra: Partial<MonitorRow> = {}): MonitorRow => ({
    symbol,
    status: 'ok',
    zone: 4,
    mostActiveZones,
    ...extra,
  });
  const rows: MonitorRow[] = [
    row('ADJUSDT', [5, 3, 4]),
    row('GAPUSDT', [5, 3, 2]),
    row('TOPUSDT', [7, 8, 6]),
    { symbol: 'LOADUSDT', status: 'loading', mostActiveZones: [3, 4, 5] },
    { symbol: 'ERRUSDT', status: 'error', mostActiveZones: [3, 4, 5] },
    { symbol: 'UNAVUSDT', status: 'unavailable', mostActiveZones: [3, 4, 5] },
    row('NODATAUSDT', undefined),
    row('FARUSDT', [1, 8, 2]),
  ];
  it('desativado devolve todas as linhas', () => {
    expect(syms(filterAdjacentTopZones(rows, false))).toEqual(syms(rows));
  });
  it('ativado mantém só as linhas ok com vizinhas, na ordem recebida', () => {
    expect(syms(filterAdjacentTopZones(rows, true))).toEqual(['ADJUSDT', 'TOPUSDT']);
  });
  it('linhas carregando, com erro, indisponíveis ou sem dados não passam', () => {
    expect(matchesAdjacentTopZones({ symbol: 'X', status: 'loading', mostActiveZones: [3, 4, 5] })).toBe(false);
    expect(matchesAdjacentTopZones({ symbol: 'X', status: 'error', mostActiveZones: [3, 4, 5] })).toBe(false);
    expect(matchesAdjacentTopZones({ symbol: 'X', status: 'unavailable', mostActiveZones: [3, 4, 5] })).toBe(false);
    expect(matchesAdjacentTopZones({ symbol: 'X', status: 'ok' })).toBe(false);
    expect(matchesAdjacentTopZones({ symbol: 'X', status: 'ok', mostActiveZones: [3, 4, 5] })).toBe(true);
  });
  it('não altera a lista original', () => {
    const copy = rows.map((r) => ({ ...r }));
    filterAdjacentTopZones(rows, true);
    filterAdjacentTopZones(rows, false);
    expect(rows).toEqual(copy);
  });

  describe('interseção com os outros filtros', () => {
    const mix: MonitorRow[] = [
      row('ALLUSDT', [4, 3, 5], { path: [1, 2, 3, 4, 5, 4, 5, 4, 5, 4, 5, 4, 5] }),
      row('ADJSEQUSDT', [6, 7, 5], { path: [3, 4, 5, 6, 7] }),
      row('REPUSDT', [5, 3, 2], { path: [2, 3, 2, 3, 2, 3, 2, 3, 2, 3] }),
      row('ADJONLYUSDT', [8, 6, 7], { path: [1, 2, 1] }),
      row('SEQUSDT', [1, 8, 2], { path: [4, 5, 6, 7, 8] }),
      { symbol: 'LOADUSDT', status: 'loading' },
    ];
    const all = (list: MonitorRow[], text: string, rep: boolean, seq: boolean, adj: boolean) =>
      filterAdjacentTopZones(filterSequentialZones(filterRepeatedZones(filterRows(list, text), rep), seq), adj);

    it('texto + "Apenas Vizinhos"', () => {
      expect(syms(all(mix, 'ADJ', false, false, true))).toEqual(['ADJSEQUSDT', 'ADJONLYUSDT']);
      expect(syms(all(mix, 'ALL', false, false, true))).toEqual(['ALLUSDT']);
    });
    it('"5 Zonas Sequenciais" + "Apenas Vizinhos"', () => {
      expect(syms(all(mix, '', false, true, true))).toEqual(['ALLUSDT', 'ADJSEQUSDT']);
    });
    it('"Zonas Repetidas 5x" + "Apenas Vizinhos"', () => {
      expect(syms(all(mix, '', true, false, true))).toEqual(['ALLUSDT']);
    });
    it('os três checkboxes juntos', () => {
      expect(syms(all(mix, '', true, true, true))).toEqual(['ALLUSDT']);
    });
    it('a ordem de aplicação não muda o resultado', () => {
      const a = filterAdjacentTopZones(filterSequentialZones(filterRepeatedZones(mix, true), true), true);
      const b = filterRepeatedZones(filterAdjacentTopZones(filterSequentialZones(mix, true), true), true);
      const c = filterSequentialZones(filterAdjacentTopZones(filterRepeatedZones(mix, true), true), true);
      expect(syms(a)).toEqual(['ALLUSDT']);
      expect(syms(b)).toEqual(syms(a));
      expect(syms(c)).toEqual(syms(a));
    });
    it('com "Apenas Vizinhos" desmarcado valem só os outros filtros', () => {
      expect(syms(all(mix, '', false, true, false))).toEqual(['ALLUSDT', 'ADJSEQUSDT', 'SEQUSDT']);
      expect(syms(all(mix, '', false, false, false))).toEqual(syms(mix));
    });
  });
});

describe('checkbox "Apenas Vizinhos" na tela', () => {
  const html = readFileSync('static/index.html', 'utf8');
  const renderer = readFileSync('app/renderer/renderer.ts', 'utf8');
  // Spec 0048: o check-box saiu da linha de filtros e virou o botão de mola "Zona de Acumulação" na linha de status.
  it('o check-box saiu da linha de filtros, que mantém a busca, "Ordem por marketcap" e a barra de carregamento', () => {
    const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));
    expect(html).not.toContain('adjacent-zones-filter');
    expect(filter).not.toContain('Zona de Acumulação');
    expect(filter).not.toContain('sequential-zones-filter');
    expect(filter).toContain('id="symbol-filter"');
    expect(filter).toContain('id="marketcap-sort"');
    expect(filter.indexOf('<div class="progress">')).toBeGreaterThan(filter.indexOf('id="marketcap-sort"'));
    // Spec 0058: o botão "Zona de Acumulação" abre o reservatório e não tem mais estado ligado/desligado.
    expect(html).toContain('<button type="button" id="market-accumulation" class="signal-share accumulation-toggle"');
    expect(html).toContain('aria-controls="accumulation-reservoir-modal"');
  });
  // Spec 0058: o botão não filtra mais a tabela; o clique abre o modal do Reservatório de Zona de Acumulação.
  it('o renderer não filtra mais a tabela pela Zona de Acumulação e o clique abre o reservatório', () => {
    expect(renderer).not.toContain('adjacentZonesOnly');
    expect(renderer).not.toContain('filterAdjacentTopZones');
    expect(renderer).toContain("'#market-accumulation'");
    expect(renderer).toContain("accumulationBtn.addEventListener('click', () => openAccumulationReservoir());");
  });
});
