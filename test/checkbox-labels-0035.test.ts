import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { filterRepeatedZones, filterSequentialZones } from '../app/shared/repeated-zones';
import { matchesAdjacentTopZones } from '../app/shared/zone-activity';

/** Spec 0058: o filtro da tabela saiu do app; o auxiliar repete a regra antiga para conferir a regra das vizinhas e as combinações. */
const filterAdjacentTopZones = (rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] =>
  enabled ? rows.filter(matchesAdjacentTopZones) : [...rows];
import type { MonitorRow } from '../app/shared/monitor-types';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');
const filter = html.slice(html.indexOf('<div class="filter">'), html.indexOf('<main'));
const labels = Array.from(filter.matchAll(/<label class="check"[^>]*><input id="([^"]+)" type="checkbox" \/> ([^<]*)<\/label>/g)).map(
  (m) => [m[1], m[2].trim()],
);
const titleOf = (id: string) => html.match(new RegExp(`<label class="check" title="([^"]*)"><input id="${id}"`))?.[1] ?? '';

const ok = (symbol: string, p: number[], mostActiveZones?: number[]): MonitorRow => ({
  symbol,
  status: 'ok',
  zone: p[p.length - 1],
  path: p,
  mostActiveZones,
});

describe('spec 0035: novos labels dos checkboxes de filtros', () => {
  it('mostra os labels restantes, na mesma ordem e com os mesmos ids ("Lateralização" e "Sobrecompra/Sobrevenda" viraram ícones nas specs 0043 e 0044)', () => {
    // Spec 0048: "Zona de Acumulação" virou o botão de mola; não há mais check-boxes de filtro.
    expect(labels).toEqual([]);
  });

  it('os textos antigos não aparecem mais como label nem no tooltip da aura', () => {
    for (const old of ['Zonas Repetidas 5x', '5 Zonas Sequenciais', 'Apenas Vizinhos']) {
      expect(labels.map(([, text]) => text)).not.toContain(old);
    }
    expect(renderer).not.toContain("isRepeated ? 'Zonas Repetidas 5x' : ''");
    expect(renderer).not.toContain("isSequential ? '5 Zonas Sequenciais' : ''");
  });

  it('o tooltip da aura no balão de "Detalhe" usa os novos nomes', () => {
    expect(renderer).toContain("isRepeated ? 'Lateralização' : ''");
    expect(renderer).toContain("isSequential ? 'Sobrecompra/Sobrevenda' : ''");
    expect(renderer).toContain("patterns.join(' · ')");
  });

  it('os tooltips dos checkboxes continuam explicando a regra técnica', () => {
    expect(html).not.toContain('repeated-zones-filter');
    expect(html).not.toContain('sequential-zones-filter');
    expect(html).not.toContain('adjacent-zones-filter');
    // Spec 0048; spec 0049: o botão começa com "Calculando…" e o tooltip dinâmico continua explicando a regra técnica.
    expect(html).toMatch(/<button type="button" id="market-accumulation"[^>]*title="Acumulação em 3 Zonas mais Ativas · Calculando… · clique para abrir a Acumulação em 3 Zonas mais Ativas"/);
    expect(read('app', 'shared', 'accumulation-counts.ts')).toContain('accumulationReservoirEntries(rows)');
    expect(read('app', 'shared', 'accumulation-reservoir.ts')).toContain('3 zonas mais ativas vizinhas imediatas');
  });

  it('os checkboxes continuam sem persistência (sem checked no HTML) e o renderer escuta as mudanças', () => {
    expect(filter).not.toMatch(/<input id="(repeated|sequential|adjacent)-zones-filter"[^>]*checked/);
    // Spec 0048: o botão substitui o check-box. Spec 0058: ele abre o reservatório e não tem mais aria-pressed.
    expect(renderer).toContain("'#market-accumulation'");
    expect(html).toContain('id="market-accumulation" class="signal-share accumulation-toggle"');
    expect(html).not.toContain('accumulation-toggle" aria-pressed');
  });
});

describe('spec 0035: regras de filtragem continuam intactas', () => {
  const rows: MonitorRow[] = [
    ok('REPUSDT', [4, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3], [5, 3, 4]), // alterna 5x e 3 mais ativas vizinhas
    ok('REP4USDT', [2, 3, 2, 3, 2, 3, 2, 3, 2], [1, 5, 8]), // só 4x
    ok('SEQUSDT', [1, 2, 3, 4, 5], [1, 5, 8]), // 5 zonas sequenciais
    ok('IMPLUSDT', [2, 4, 6], [8, 6, 7]), // sequencial com implícitas e vizinhas
    ok('NONEUSDT', [5, 5, 4], [1, 4, 8]),
    { symbol: 'LOADUSDT', status: 'loading', path: [2, 3, 2, 3, 2, 3, 2, 3, 2, 3], mostActiveZones: [3, 4, 5] },
  ];
  const syms = (list: readonly MonitorRow[]) => list.map((r) => r.symbol);

  it('"Lateralização" mantém a regra de 5 repetições', () => {
    expect(syms(filterRepeatedZones(rows, true))).toEqual(['REPUSDT']);
    expect(syms(filterRepeatedZones(rows, false))).toEqual(syms(rows));
  });

  it('"Sobrecompra/Sobrevenda" mantém a regra de 5 zonas sequenciais', () => {
    expect(syms(filterSequentialZones(rows, true))).toEqual(['SEQUSDT', 'IMPLUSDT']);
    expect(syms(filterSequentialZones(rows, false))).toEqual(syms(rows));
  });

  it('"Zona de Acumulação" mantém a regra das 3 mais ativas vizinhas', () => {
    expect(syms(filterAdjacentTopZones(rows, true))).toEqual(['REPUSDT', 'IMPLUSDT']);
    expect(syms(filterAdjacentTopZones(rows, false))).toEqual(syms(rows));
  });

  it('a combinação continua por lógica E, independente da ordem', () => {
    const a = filterAdjacentTopZones(filterSequentialZones(filterRepeatedZones(rows, true), true), true);
    expect(syms(a)).toEqual([]);
    expect(syms(filterAdjacentTopZones(filterSequentialZones(rows, true), true))).toEqual(['IMPLUSDT']);
    expect(syms(filterAdjacentTopZones(filterRepeatedZones(rows, true), true))).toEqual(['REPUSDT']);
    expect(syms(filterSequentialZones(filterAdjacentTopZones(rows, true), true))).toEqual(['IMPLUSDT']);
  });
});
