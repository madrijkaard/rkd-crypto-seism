// Spec 0073: plano cartesiano da Acumulação (botão da pilha): contagem de zonas percorridas, pontos e escalas.
import type { MonitorRow } from './monitor-types';
import { collapseConsecutive } from './repeated-zones.js';
import { cryptoLabel } from './reservoir-layout.js';
// Spec 0074: top 30 pelo ranking global por marketcap da tabela.
import { sortByMarketCap, MarketCaps } from './market-cap-sort.js';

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

const validZone = (z: unknown): z is number => typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;

/**
 * Spec 0076: zonas contabilizadas desde o último extremo, na ordem, com as mesmas regras de contagem
 * (specs 0073 e 0075). Fonte única: zonesTraveled(path) = countedZones(path).length.
 */
export function countedZones(path: readonly number[] | undefined | null): number[] {
  const seq = collapseConsecutive(path).filter(validZone);
  const out: number[] = [];
  let i = 0;
  while (i < seq.length) {
    const a = seq[i];
    const b = seq[i + 1];
    const lateral =
      i + 3 < seq.length && seq[i + 2] === a && seq[i + 3] === b && Math.abs(a - b) === 1;
    if (lateral) {
      out.push(a, b);
      // Spec 0075: avança só por duplas completas (A, B); o A solto seguinte fica para a contagem normal.
      let k = 2;
      while (i + 2 * k + 1 < seq.length && seq[i + 2 * k] === a && seq[i + 2 * k + 1] === b) k++;
      i = i + 2 * k;
    } else {
      out.push(seq[i]);
      i += 1;
    }
  }
  return out;
}

/**
 * Quantidade de zonas percorridas desde o último extremo, contando cada lateralização (dupla de zonas vizinhas
 * que se repete: A, B, A, B...) apenas pela primeira dupla (= 2). Spec 0075: só as repetições completas
 * consecutivas (A, B) são ignoradas; uma zona A solta depois delas (no fim ou antes de outra zona) é contada (+1).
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

/** Dica do círculo, ex.: "BTCUSDT · Acumulação 12,5% · 4 zonas percorridas". */
export function stackChartPointTooltip(p: StackChartPoint): string {
  const pct = p.pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return p.symbol + ' · Acumulação ' + pct + '% · ' + p.zones + (p.zones === 1 ? ' zona percorrida' : ' zonas percorridas');
}

/** Mensagem quando não há círculos. */
export function stackChartEmptyMessage(loading: boolean): string {
  return loading ? 'Carregando…' : 'Nenhuma cripto disponível';
}
