// Spec 0073; spec 0118: a tela "Volatilidade por Acumulação" foi removida; o módulo reúne os utilitários da tela "Criptos em Sobrecompra ou Sobrevenda".
import type { MonitorRow } from './monitor-types';
import { collapseConsecutive } from './repeated-zones.js';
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
