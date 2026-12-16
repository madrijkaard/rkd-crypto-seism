import type { Candle } from '../candles/candle';
import type { MonitorRow } from './monitor-types';

/** Atividade das 8 zonas medida pelo corpo dos candles, em pontos de preço. */
export interface ZoneActivity {
  /** Soma, em pontos, da parte dos corpos (verdes e vermelhos) que caiu em cada zona. Índice 0 = Z1 ... 7 = Z8. */
  sums: number[];
  /** 3 zonas mais ativas (1..8), da maior para a menor soma; empate: zona de menor número. */
  mostActive: number[];
  /** 2 zonas menos ativas (1..8), da menor para a maior soma; empate: zona de menor número; nunca repete as mais ativas. */
  leastActive: number[];
}

export const ZONE_COUNT = 8;

/**
 * Soma, por zona, o corpo de cada candle da janela em pontos de preço.
 * Janela: os últimos lookback = min(candleCount, candles.length) candles, inclusive o mais recente (igual a analyzeZones).
 * Só conta o corpo (open..close); pavios são ignorados e doji contribui 0.
 */
export function zoneBodySums(candles: readonly Candle[], limits: readonly number[], candleCount = candles.length): number[] {
  const sums = new Array<number>(ZONE_COUNT).fill(0);
  if (limits.length !== ZONE_COUNT + 1) return sums;
  const lookback = Math.min(candleCount, candles.length);
  for (let k = candles.length - lookback; k < candles.length; k++) {
    const c = candles[k];
    const bodyLow = Math.min(c.open, c.close);
    const bodyHigh = Math.max(c.open, c.close);
    if (!(bodyHigh > bodyLow)) continue;
    for (let z = 0; z < ZONE_COUNT; z++) {
      const interLow = Math.max(bodyLow, limits[z]);
      const interHigh = Math.min(bodyHigh, limits[z + 1]);
      if (interHigh > interLow) sums[z] += interHigh - interLow;
    }
  }
  return sums;
}

/** Ranking das somas: 3 mais ativas (decrescente) e 2 menos ativas (crescente), sem repetição. */
export function rankZoneActivity(sums: readonly number[]): { mostActive: number[]; leastActive: number[] } {
  const idx = sums.map((_, i) => i);
  const most = [...idx].sort((a, b) => sums[b] - sums[a] || a - b).slice(0, 3);
  const mostSet = new Set(most);
  const least = [...idx]
    .sort((a, b) => sums[a] - sums[b] || a - b)
    .filter((i) => !mostSet.has(i))
    .slice(0, 2);
  return { mostActive: most.map((i) => i + 1), leastActive: least.map((i) => i + 1) };
}

/** Atividade das zonas: somas em pontos e ranking. */
export function zoneBodyActivity(candles: readonly Candle[], limits: readonly number[], candleCount = candles.length): ZoneActivity {
  const sums = zoneBodySums(candles, limits, candleCount);
  return { sums, ...rankZoneActivity(sums) };
}

/** Texto exibido na tabela: [4, 5, 3] => "Z4, Z5, Z3". */
export function formatZoneList(zones: readonly number[] | undefined): string {
  return zones && zones.length ? zones.map((z) => 'Z' + z).join(', ') : '—';
}

/** Chave da lista renderizada como selos: [4, 5, 3] => "4,5,3"; lista ausente ou vazia => "". */
export function zoneListRenderKey(zones: readonly number[] | undefined): string {
  return zones && zones.length ? zones.join(',') : '';
}

/** Formata a soma em pontos com precisão útil para preços grandes e pequenos. */
export function formatPoints(v: number): string {
  if (v === 0) return '0';
  const abs = Math.abs(v);
  if (abs >= 1) return v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return Number(v.toPrecision(4)).toLocaleString('pt-BR', { maximumSignificantDigits: 4 });
}

/** Dica da célula: soma em pontos de cada zona listada, na ordem exibida. */
export function zoneListTooltip(zones: readonly number[] | undefined, sums: readonly number[] | undefined): string {
  if (!zones || !zones.length || !sums) return '';
  return zones.map((z) => 'Z' + z + ': ' + formatPoints(sums[z - 1] ?? 0)).join(' · ') + ' (pontos de corpo)';
}

/** Quantidade de zonas esperadas na coluna "3 Mais Ativas". */
export const ADJACENT_TOP_ZONES = 3;

/**
 * true quando as 3 zonas mais ativas são vizinhas imediatas: exatamente 3 zonas distintas de 1..8
 * cuja maior menos a menor é 2 (bloco contíguo, ex.: Z3, Z4, Z5), em qualquer ordem.
 * Ex.: [5, 3, 4], [8, 6, 7], [4, 3, 5], [6, 7, 5]. Não atende: [5, 3, 2], [1, 8, 2], repetidas ou menos de 3.
 */
export function hasAdjacentTopZones(zones: readonly number[] | undefined | null): boolean {
  if (!zones || zones.length !== ADJACENT_TOP_ZONES) return false;
  for (const z of zones) {
    if (!Number.isInteger(z) || z < 1 || z > ZONE_COUNT) return false;
  }
  if (new Set(zones).size !== ADJACENT_TOP_ZONES) return false;
  return Math.max(...zones) - Math.min(...zones) === ADJACENT_TOP_ZONES - 1;
}

/** true somente para linhas ok cujas 3 zonas mais ativas (coluna "3 Mais Ativas") são vizinhas imediatas. */
export function matchesAdjacentTopZones(row: MonitorRow): boolean {
  return row.status === 'ok' && hasAdjacentTopZones(row.mostActiveZones);
}

/** Com enabled = false devolve cópia de todas as linhas; com true, só as linhas ok com 3 mais ativas vizinhas. Preserva a ordem. */
export function filterAdjacentTopZones(rows: readonly MonitorRow[], enabled: boolean): MonitorRow[] {
  return enabled ? rows.filter(matchesAdjacentTopZones) : [...rows];
}
