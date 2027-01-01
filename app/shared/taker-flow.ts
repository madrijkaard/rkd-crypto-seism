/**
 * Spec 0129: agressão de compra e venda a mercado no candle em formação.
 * Funções puras, sem DOM. Volumes em moeda de cotação (USDT).
 */

import type { Candle } from '../candles/candle';
import { splitUsdSymbol } from './btc-relative.js';
import { marketCapOf, sortByMarketCap, type MarketCaps } from './market-cap-sort.js';
import type { MonitorRow } from './monitor-types';

export interface TakerFlow {
  openTime: number;
  closeTime: number;
  isClosed: boolean;
  quoteVolume: number;
  takerBuyQuoteVolume: number;
  /** true quando o candle tem os dois volumes válidos. */
  complete: boolean;
}

export const TAKER_FLOW_TITLE = 'Agressão de Compra e Venda a Mercado';
export const TAKER_PAIRS: readonly string[] = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'XRPUSDT', 'SOLUSDT'];
export const TAKER_GROUPS: readonly number[] = [10, 20, 30];

const validVolume = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Copia somente os dados do último candle, sem somar candles anteriores. */
export function summarizeTakerFlow(candle: Candle | undefined): TakerFlow | undefined {
  if (!candle) return undefined;
  const q = candle.quoteVolume;
  const b = candle.takerBuyQuoteVolume;
  const complete = validVolume(q) && validVolume(b) && b <= q;
  return {
    openTime: candle.openTime,
    closeTime: candle.closeTime,
    isClosed: candle.isClosed,
    quoteVolume: complete ? (q as number) : 0,
    takerBuyQuoteVolume: complete ? (b as number) : 0,
    complete,
  };
}

export type TakerState = 'ready' | 'empty' | 'loading' | 'error' | 'unavailable' | 'missing' | 'no-volume' | 'waiting' | 'marketcap-loading' | 'no-marketcap' | 'no-data';

export interface TakerExclusion {
  symbol: string;
  reason: string;
}

export interface TakerPie {
  key: string;
  title: string;
  group: boolean;
  state: TakerState;
  message: string;
  buy: number;
  sell: number;
  total: number;
  buyPct: number;
  sellPct: number;
  considered: string[];
  excluded: TakerExclusion[];
  partial: string;
  cardTip: string;
  buyTip: string;
  sellTip: string;
}

export interface TakerFlowView {
  meta: string;
  referenceOpenTime?: number;
  pies: TakerPie[];
}

const hhmm = (ms: number): string => {
  const d = new Date(ms);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};

const volumeText = (v: number): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' USDT';

const pctText = (v: number): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';

/** Candle de referência: maior openTime entre as linhas ok do snapshot completo. */
export function takerReferenceOpenTime(rows: readonly MonitorRow[]): number | undefined {
  let ref: number | undefined;
  for (const row of rows) {
    if (row.status !== 'ok' || !row.takerFlow) continue;
    if (ref === undefined || row.takerFlow.openTime > ref) ref = row.takerFlow.openTime;
  }
  return ref;
}

export function takerFlowMeta(snap: { timeframe: string; loading: boolean; lastCycleAt?: number } | undefined, reference?: number): string {
  if (!snap) return 'Carregando…';
  let text = reference === undefined ? snap.timeframe + ' · candle atual' : snap.timeframe + ' · candle atual aberto às ' + hhmm(reference);
  if (snap.lastCycleAt !== undefined) text += ' · último ciclo ' + new Date(snap.lastCycleAt).toLocaleTimeString();
  else if (snap.loading) text += ' · carregando…';
  return text;
}

function quotedInUsdt(symbol: string): boolean {
  return splitUsdSymbol(symbol)?.quote === 'USDT';
}

type MemberState = 'ok' | 'loading' | 'error' | 'unavailable' | 'no-volume' | 'waiting';

function memberState(row: MonitorRow, reference: number | undefined): MemberState {
  if (row.status === 'loading') return 'loading';
  if (row.status === 'error') return 'error';
  if (row.status === 'unavailable') return 'unavailable';
  const f = row.takerFlow;
  if (!quotedInUsdt(row.symbol) || !f || !f.complete) return 'no-volume';
  if (f.isClosed || reference === undefined || f.openTime !== reference) return 'waiting';
  return 'ok';
}

const REASONS: Record<Exclude<MemberState, 'ok'>, string> = {
  loading: 'carregando',
  error: 'erro ao carregar dados',
  unavailable: 'indisponível',
  'no-volume': 'dados de volume indisponíveis',
  waiting: 'aguardando o candle atual',
};

function blank(key: string, title: string, group: boolean, state: TakerState, message: string, tip = message): TakerPie {
  return {
    key, title, group, state, message,
    buy: 0, sell: 0, total: 0, buyPct: 0, sellPct: 0,
    considered: [], excluded: [], partial: '',
    cardTip: tip, buyTip: tip, sellTip: tip,
  };
}

function context(title: string, timeframe: string, reference: number | undefined): string {
  return title + ' · ' + timeframe + (reference === undefined ? '' : ' · candle atual aberto às ' + hhmm(reference));
}

function finish(
  pie: TakerPie,
  timeframe: string,
  reference: number | undefined,
): TakerPie {
  const head = context(pie.title, timeframe, reference);
  if (pie.total <= 0) {
    pie.state = 'empty';
    pie.message = 'Sem negócios ainda';
    pie.cardTip = head + ' · Sem negócios ainda · Total: 0,00 USDT';
    pie.buyTip = pie.cardTip;
    pie.sellTip = pie.cardTip;
    return pie;
  }
  pie.state = 'ready';
  pie.buyPct = Math.round((pie.buy / pie.total) * 100);
  pie.sellPct = 100 - pie.buyPct;
  const buyPct = (pie.buy / pie.total) * 100;
  const sellPct = (pie.sell / pie.total) * 100;
  pie.buyTip = head + ' · Compra a mercado: ' + volumeText(pie.buy) + ' (' + pctText(buyPct) + ') · Total: ' + volumeText(pie.total);
  pie.sellTip = head + ' · Venda a mercado: ' + volumeText(pie.sell) + ' (' + pctText(sellPct) + ') · Total: ' + volumeText(pie.total);
  pie.cardTip = head + ' · Compra a mercado: ' + volumeText(pie.buy) + ' (' + pctText(buyPct) + ') · Venda a mercado: ' + volumeText(pie.sell) + ' (' + pctText(sellPct) + ') · Total: ' + volumeText(pie.total);
  return pie;
}

function pairPie(symbol: string, rows: readonly MonitorRow[], reference: number | undefined, timeframe: string, hasSnapshot: boolean): TakerPie {
  if (!hasSnapshot) return blank(symbol, symbol, false, 'loading', 'Carregando…');
  const row = rows.find((r) => r.symbol === symbol);
  if (!row) return blank(symbol, symbol, false, 'missing', 'Paridade fora do monitoramento');
  const st = memberState(row, reference);
  if (st === 'loading') return blank(symbol, symbol, false, 'loading', 'Carregando…');
  if (st === 'error') return blank(symbol, symbol, false, 'error', 'Erro ao carregar dados', row.message ? 'Erro ao carregar dados: ' + row.message : 'Erro ao carregar dados');
  if (st === 'unavailable') return blank(symbol, symbol, false, 'unavailable', 'Indisponível', row.message ? 'Indisponível: ' + row.message : 'Indisponível');
  if (st === 'no-volume') {
    return blank(symbol, symbol, false, 'no-volume', 'Dados de volume indisponíveis', quotedInUsdt(symbol) ? 'Dados de volume indisponíveis' : 'Paridade não cotada em USDT');
  }
  if (st === 'waiting') return blank(symbol, symbol, false, 'waiting', 'Aguardando o candle atual…', 'Os dados desta paridade são de um candle anterior; aguardando a próxima atualização');
  const f = row.takerFlow!;
  const pie = blank(symbol, symbol, false, 'ready', '');
  pie.buy = f.takerBuyQuoteVolume;
  pie.total = f.quoteVolume;
  pie.sell = pie.total - pie.buy;
  pie.considered = [symbol];
  return finish(pie, timeframe, reference);
}

/** Até N maiores por marketcap entre as linhas do snapshot, independentemente do estado da linha. */
export function takerMarketCapGroup(rows: readonly MonitorRow[], marketCaps: Readonly<MarketCaps>, count: number): MonitorRow[] {
  const ordered = sortByMarketCap(rows, marketCaps).filter((row) => marketCapOf(marketCaps, row.symbol) !== undefined);
  const seen = new Set<string>();
  const out: MonitorRow[] = [];
  for (const row of ordered) {
    if (seen.has(row.symbol)) continue;
    seen.add(row.symbol);
    out.push(row);
    if (out.length >= count) break;
  }
  return out;
}

function groupPie(
  n: number,
  rows: readonly MonitorRow[],
  marketCaps: Readonly<MarketCaps>,
  marketCapsLoaded: boolean,
  reference: number | undefined,
  timeframe: string,
): TakerPie {
  const key = 'top' + n;
  const title = 'Top ' + n + ' por marketcap';
  if (!marketCapsLoaded) return blank(key, title, true, 'marketcap-loading', 'Carregando marketcap…');
  const anyCap = rows.some((r) => marketCapOf(marketCaps, r.symbol) !== undefined);
  if (!anyCap) return blank(key, title, true, 'no-marketcap', 'Sem marketcap', 'Marketcap indisponível na CoinMarketCap; reinicie o app para tentar novamente');

  const members = takerMarketCapGroup(rows, marketCaps, n);
  const pie = blank(key, title, true, 'ready', '');
  const states = members.map((row) => ({ row, st: memberState(row, reference) }));
  for (const { row, st } of states) {
    if (st === 'ok') {
      const f = row.takerFlow!;
      pie.buy += f.takerBuyQuoteVolume;
      pie.total += f.quoteVolume;
      pie.considered.push(row.symbol);
    } else {
      pie.excluded.push({ symbol: row.symbol, reason: REASONS[st] });
    }
  }
  pie.sell = pie.total - pie.buy;
  const partial = pie.considered.length < n;
  if (partial) pie.partial = 'Parcial · ' + pie.considered.length + '/' + n + ' criptos';

  if (pie.considered.length === 0) {
    const loading = states.some((x) => x.st === 'loading');
    const out = blank(key, title, true, loading ? 'loading' : 'no-data', loading ? 'Carregando…' : 'Dados indisponíveis');
    return out;
  }
  finish(pie, timeframe, reference);
  pie.cardTip += ' · ' + pie.considered.length + ' criptos consideradas: ' + pie.considered.join(', ');
  if (pie.excluded.length > 0) {
    pie.cardTip += ' · fora: ' + pie.excluded.map((e) => e.symbol + ' (' + e.reason + ')').join(', ');
  }
  if (members.length < n) pie.cardTip += ' · somente ' + members.length + ' criptos com marketcap';
  return pie;
}

export function buildTakerFlowView(
  snap: { timeframe: string; loading: boolean; lastCycleAt?: number; rows: readonly MonitorRow[] } | undefined,
  marketCaps: Readonly<MarketCaps>,
  marketCapsLoaded: boolean,
): TakerFlowView {
  const rows = snap?.rows ?? [];
  const reference = snap ? takerReferenceOpenTime(rows) : undefined;
  const timeframe = snap?.timeframe ?? '';
  const pies: TakerPie[] = TAKER_PAIRS.map((s) => pairPie(s, rows, reference, timeframe, snap !== undefined));
  for (const n of TAKER_GROUPS) pies.push(groupPie(n, rows, marketCaps, marketCapsLoaded, reference, timeframe));
  return { meta: takerFlowMeta(snap, reference), referenceOpenTime: reference, pies };
}
