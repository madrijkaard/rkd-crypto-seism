// Spec 0073: plano cartesiano da Acumulação (botão da pilha): contagem de zonas percorridas, pontos e escalas.
import type { MonitorRow } from './monitor-types';
import { collapseConsecutive } from './repeated-zones.js';
import { cryptoLabel } from './reservoir-layout.js';
// Spec 0074: top 30 pelo ranking global por marketcap da tabela.
import { sortByMarketCap, MarketCaps } from './market-cap-sort.js';
// Spec 0110: rótulo do último movimento entre zonas na dica do círculo.
import { movementLabel, type Movement } from './reservoir-movement.js';

/** Quantidade de paridades consideradas no plano cartesiano (spec 0074). */
export const STACK_CHART_TOP_COUNT = 30;

/**
 * As primeiras `count` linhas do ranking global por marketcap, o mesmo da ordem padrão da tabela
 * (sortByMarketCap). A elegibilidade é avaliada depois, então uma linha não elegível não é substituída pela seguinte.
 */
export function stackChartTopRows(
  rows: readonly MonitorRow[],
  marketCaps: Readonly<MarketCaps>,
  count: number = STACK_CHART_TOP_COUNT,
): MonitorRow[] {
  return sortByMarketCap(rows, marketCaps).slice(0, Math.max(0, count));
}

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

/** Spec 0109: metadados do cabeçalho de "Volatilidade por Acumulação": apenas "último ciclo HH:MM:SS", sem tempo gráfico nem contagem de paridades. */
export function stackChartMeta(lastCycleAt?: number): string {
  if (typeof lastCycleAt === 'number' && Number.isFinite(lastCycleAt) && lastCycleAt > 0) {
    return 'último ciclo ' + new Date(lastCycleAt).toLocaleTimeString();
  }
  return '';
}

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;

/**
 * Spec 0076: zonas contabilizadas desde o último extremo, na ordem.
 * Spec 0077: todas as zonas percorridas, a mesma sequência do balão do "Detalhe" (sem desconto de duplas repetidas).
 * Fonte única: zonesTraveled(path) = countedZones(path).length.
 */
export function countedZones(path: readonly number[] | undefined | null): number[] {
  return collapseConsecutive(path).filter(validZone);
}

/**
 * Quantidade de zonas percorridas desde o último extremo. Spec 0077: conta todas as zonas percorridas,
 * como mostradas no balão do "Detalhe".
 */
export function zonesTraveled(path: readonly number[] | undefined | null): number {
  return countedZones(path).length;
}

export interface StackChartPoint {
  symbol: string;
  /** Nome sem USDT. */
  label: string;
  /** Porcentagem da coluna "Acumulação". */
  pct: number;
  /** Zonas percorridas contadas. */
  zones: number;
  /** Spec 0076: zonas contabilizadas, na ordem. */
  countedZones: number[];
  /** Spec 0080: último extremo, para o painel semelhante ao "Detalhe". */
  lastExtreme?: MonitorRow['lastExtreme'];
  /** Spec 0080: candles desde o último extremo. */
  candlesSinceExtreme?: number;
}

/** Linhas ok com sinceExtremePct finito e path com pelo menos uma zona válida; todas as linhas, sem filtros. */
export function stackChartPoints(rows: readonly MonitorRow[]): StackChartPoint[] {
  const out: StackChartPoint[] = [];
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    const pct = row.sinceExtremePct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) continue;
    if (!row.path || !collapseConsecutive(row.path).some(validZone)) continue;
    const counted = countedZones(row.path);
    out.push({
      symbol: row.symbol,
      label: cryptoLabel(row.symbol),
      pct: Math.max(0, Math.min(100, pct)),
      zones: counted.length,
      countedZones: counted,
      lastExtreme: row.lastExtreme,
      candlesSinceExtreme: row.candlesSinceExtreme,
    });
  }
  return out;
}

/** Marcas do eixo Y: 0% a 100%, de 20 em 20. */
export const STACK_CHART_Y_TICKS: readonly number[] = [0, 20, 40, 60, 80, 100];

/** Posição vertical proporcional (0 = topo = 100%, 1 = base = 0%). */
export function stackChartYRatio(pct: number): number {
  return 1 - Math.max(0, Math.min(100, pct)) / 100;
}

export interface StackChartXScale {
  start: number;
  end: number;
  step: number;
  ticks: number[];
}

const NICE_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

function niceStep(range: number): number {
  const raw = range / 6;
  for (const s of NICE_STEPS) if (s >= raw) return s;
  return NICE_STEPS[NICE_STEPS.length - 1];
}

function ticksBetween(start: number, end: number, step: number): number[] {
  const ticks: number[] = [];
  for (let t = start; t <= end + 1e-9; t += step) ticks.push(t);
  return ticks;
}

/** Escala proporcional do eixo X a partir das contagens do snapshot atual. */
export function stackChartXScale(values: readonly number[]): StackChartXScale {
  if (values.length === 0) return { start: 0, end: 1, step: 1, ticks: [0, 1] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    const start = Math.max(0, min - 1);
    const end = max + 1;
    return { start, end, step: 1, ticks: ticksBetween(start, end, 1) };
  }
  const step = niceStep(max - min);
  const start = Math.max(0, Math.floor(min / step) * step);
  const end = Math.ceil(max / step) * step;
  return { start, end, step, ticks: ticksBetween(start, end, step) };
}

/** Posição horizontal proporcional (0 = início, 1 = fim). */
export function stackChartXRatio(value: number, scale: StackChartXScale): number {
  if (scale.end === scale.start) return 0.5;
  return Math.max(0, Math.min(1, (value - scale.start) / (scale.end - scale.start)));
}

// Spec 0085; spec 0086: contorno externo neon laranja; spec 0087: de 20 a 80 zonas percorridas, entre 0% e 40% de Acumulação.
export const STACK_CHART_HIGHLIGHT_FROM = 20;
export const STACK_CHART_HIGHLIGHT_TO = 80;
// Spec 0088: contorno externo neon azul de 0 a 20 zonas percorridas, entre 40% e 100% de Acumulação.
export const STACK_CHART_UP_HIGHLIGHT_FROM = 0;
export const STACK_CHART_UP_HIGHLIGHT_TO = 20;

export interface StackChartHighlightX {
  /** Posição horizontal da borda esquerda, de 0 a 1. */
  left: number;
  /** Largura, de 0 a 1. */
  width: number;
}

/**
 * Posição horizontal recortada do intervalo [20, 80] na escala dinâmica do eixo X.
 * Devolve undefined quando nenhuma parte do intervalo está visível.
 */
export function stackChartHighlightX(
  scale: StackChartXScale,
  from: number = STACK_CHART_HIGHLIGHT_FROM,
  to: number = STACK_CHART_HIGHLIGHT_TO,
): StackChartHighlightX | undefined {
  const span = scale.end - scale.start;
  if (!(span > 0)) return undefined;
  const left = Math.max(0, (from - scale.start) / span);
  const right = Math.min(1, (to - scale.start) / span);
  if (right <= left) return undefined;
  return { left, width: right - left };
}

/** Spec 0111: lado da proximidade de sinal ('buy' = a 1 zona de sinal de compra; 'sell' = a 1 zona de sinal de venda). */
export type StackChartNearSignal = 'buy' | 'sell';

/** Dica do círculo, ex.: "BTCUSDT · Acumulação 12,5% · 4 zonas percorridas". */
export function stackChartPointTooltip(p: StackChartPoint, movement?: Movement, nearSignal?: StackChartNearSignal): string {
  const pct = p.pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const base = p.symbol + ' · Acumulação ' + pct + '% · ' + p.zones + (p.zones === 1 ? ' zona percorrida' : ' zonas percorridas');
  // Spec 0110: acrescenta o rótulo do último movimento entre zonas quando informado.
  const withMovement = movement === undefined ? base : base + ' · ' + movementLabel(movement);
  // Spec 0111: acrescenta a proximidade de sinal quando a cripto está a 1 zona de sinal de compra ou venda.
  if (nearSignal === 'buy') return withMovement + ' · A 1 zona de sinal de compra';
  if (nearSignal === 'sell') return withMovement + ' · A 1 zona de sinal de venda';
  return withMovement;
}

/** Mensagem quando não há círculos. */
export function stackChartEmptyMessage(loading: boolean): string {
  return loading ? 'Carregando…' : 'Nenhuma cripto disponível';
}
