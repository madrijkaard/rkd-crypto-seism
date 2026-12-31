// Spec 0073; spec 0118: a tela "Volatilidade por Acumulação" foi removida; o módulo reúne os utilitários do Plano cartesiano de Zonas e Acumulação.
import type { MonitorRow } from './monitor-types';
import { collapseConsecutive } from './repeated-zones.js';
// Spec 0074: ranking global por marketcap da tabela.
import { sortByMarketCap, MarketCaps } from './market-cap-sort.js';

// Spec 0078: grupos de quantidade de criptos no plano cartesiano.
export type StackChartGroup = 20 | 40 | 60 | 80 | 'all';

export const STACK_CHART_GROUPS: readonly StackChartGroup[] = [20, 40, 60, 80, 'all'];

/** Grupo padrão ao abrir o modal. */
export const STACK_CHART_DEFAULT_GROUP: StackChartGroup = 20;

/** Linhas do grupo ativo no ranking global por marketcap; 'all' devolve todas. */
export function stackChartGroupRows(
  rows: readonly MonitorRow[],
  marketCaps: Readonly<MarketCaps>,
  group: StackChartGroup,
): MonitorRow[] {
  const ordered = sortByMarketCap(rows, marketCaps);
  return group === 'all' ? ordered : ordered.slice(0, group);
}

/** Valor do atributo data-group e do botão. */
export function stackChartGroupKey(group: StackChartGroup): string {
  return group === 'all' ? '100+' : String(group);
}

/** Sufixo do título do modal, ex.: "Top 20 por Marketcap" ou "Todas por Marketcap" (spec 0108). */
export function stackChartGroupTitle(group: StackChartGroup): string {
  return group === 'all' ? 'Todas por Marketcap' : 'Top ' + group + ' por Marketcap';
}

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;

/**
 * Spec 0076: zonas contabilizadas desde o último extremo, na ordem.
 * Spec 0077: todas as zonas percorridas, a mesma sequência do balão do "Detalhe" (sem desconto de duplas repetidas).
 */
export function countedZones(path: readonly number[] | undefined | null): number[] {
  return collapseConsecutive(path).filter(validZone);
}

/** Marcas do eixo Y: 0% a 100%, de 20 em 20. */
export const STACK_CHART_Y_TICKS: readonly number[] = [0, 20, 40, 60, 80, 100];

/** Posição vertical proporcional (0 = topo = 100%, 1 = base = 0%). */
export function stackChartYRatio(pct: number): number {
  return 1 - Math.max(0, Math.min(100, pct)) / 100;
}

/** Mensagem quando não há círculos. */
export function stackChartEmptyMessage(loading: boolean): string {
  return loading ? 'Carregando…' : 'Nenhuma cripto disponível';
}
