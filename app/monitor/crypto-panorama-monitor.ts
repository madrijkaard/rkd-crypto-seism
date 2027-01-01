// Spec 0137: probabilidade de alta ou baixa de cada cripto da tabela principal.
import type { AppConfig } from '../config/app-config';
import type { Candle } from '../candles/candle';
import type { CandleSource } from '../candles/candle-source';
import { CandleSourceError } from '../candles/candle-source';
import { CandleWindow } from '../candles/candle-window';
import type { Logger } from '../logging/logger';
import { analyzeZones, getZone } from '../zones/zones';
import { zoneBodyActivity } from '../shared/zone-activity';
import type { MonitorRow } from '../shared/monitor-types';
import { runPool } from './pool';
import {
  BTC_PANORAMA_COLUMNS,
  BTC_PANORAMA_SYMBOL,
  btcPanoramaDataFromRow,
  type BtcPanoramaColumn,
  type BtcPanoramaData,
  type BtcPanoramaSnapshot,
} from '../shared/btc-panorama';

type RequestFn = <T>(fn: (signal?: AbortSignal) => Promise<T>, signal: AbortSignal | undefined) => Promise<T>;

export interface CryptoPanoramaHost {
  config: AppConfig;
  source: CandleSource;
  logger: Logger;
  now: () => number;
  request: RequestFn;
  emit: () => void;
  pausedUntil: () => number;
  timeframe: () => string;
  row: (symbol: string) => MonitorRow | undefined;
  window: (symbol: string) => Candle[] | undefined;
  tradable: () => Set<string> | null | undefined;
  lastCycleAt: () => number | undefined;
  mainLoading: () => boolean;
}

/** Intervalo entre atualizações de cada tempo gráfico, em ms. */
export const CRYPTO_PANORAMA_INTERVALS_MS: Readonly<Record<string, number>> = {
  '15m': 60_000,
  '30m': 60_000,
  '1h': 300_000,
  '4h': 900_000,
};

/** Peso de uma requisição de candles na Binance. */
export const KLINE_WEIGHT = 2;

interface ColumnState {
  timeframe: string;
  label: string;
  window?: CandleWindow;
  data?: BtcPanoramaData;
  high?: number;
  low?: number;
  updatedAt?: number;
  nextDueAt: number;
  error?: string;
  unavailable?: boolean;
  pendingReload?: boolean;
  inFlight?: boolean;
}

interface SymbolState {
  symbol: string;
  columns: ColumnState[];
  updatedAt?: number;
}

interface Job {
  symbol: SymbolState;
  column: ColumnState;
  priority: number;
}

function describeError(err: unknown): string {
  if (err instanceof CandleSourceError) return '[' + err.kind + '] ' + err.message;
  return err instanceof Error ? err.message : String(err);
}

function isAbort(err: unknown): boolean {
  return err instanceof CandleSourceError ? err.kind === 'aborted' : (err as Error)?.name === 'AbortError';
}

function unavailableTip(symbol: string): string {
  return symbol + ' não está disponível na Binance';
}

/**
 * Mantém, para cada cripto da tabela exceto o BTCUSDT, os candles de 15min, 30min, 1h e 4h.
 * A coluna do tempo gráfico selecionado reaproveita a tabela principal.
 * As demais seguem a agenda: 15min e 30min a cada 60 s, 1h a cada 5 min e 4h a cada 15 min.
 * A cripto com o modal aberto é atualizada a cada ciclo.
 */
export class CryptoPanoramaMonitor {
  private readonly host: CryptoPanoramaHost;
  private readonly symbols = new Map<string, SymbolState>();
  private readonly controller = new AbortController();
  private openSymbol: string | undefined;
  private started = false;
  private busy = false;
  private stopped = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** Requisições de candles feitas por este monitor desde o início, para acompanhamento. */
  requests = 0;

  constructor(host: CryptoPanoramaHost) {
    this.host = host;
    for (const symbol of host.config.symbols) {
      if (symbol === BTC_PANORAMA_SYMBOL) continue;
      this.symbols.set(symbol, {
        symbol,
        columns: BTC_PANORAMA_COLUMNS.map((c) => ({ timeframe: c.timeframe, label: c.label, nextDueAt: 0 })),
      });
    }
  }

  start(): void {
    if (this.stopped || this.started) return;
    this.started = true;
    this.timer = setInterval(() => {
      void this.refresh();
    }, this.host.config.pollIntervalSeconds * 1000);
    void this.refresh();
  }

  stop(): void {
    this.stopped = true;
    this.started = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.controller.abort();
  }

  /** Informa a cripto cujo modal está aberto, ou undefined quando nenhum modal da tabela está aberto. */
  setOpenSymbol(symbol: string | undefined): void {
    this.openSymbol = symbol && symbol !== BTC_PANORAMA_SYMBOL && this.symbols.has(symbol) ? symbol : undefined;
    if (this.openSymbol) void this.refresh();
  }

  private isReused(col: ColumnState): boolean {
    return this.host.timeframe() === col.timeframe;
  }

  private interval(col: ColumnState): number {
    return CRYPTO_PANORAMA_INTERVALS_MS[col.timeframe] ?? 60_000;
  }

  private unavailable(symbol: string): boolean {
    const tradable = this.host.tradable();
    return !!tradable && !tradable.has(symbol);
  }

  /** Guarda a janela da coluna reaproveitada, para quando ela deixar de ser a atual. */
  private captureReused(st: SymbolState, col: ColumnState): void {
    const data = btcPanoramaDataFromRow(this.host.row(st.symbol));
    const candles = this.host.window(st.symbol);
    if (!data || !candles || candles.length === 0) return;
    const window = new CandleWindow(this.host.config.candleCount, col.timeframe);
    window.loadInitial(candles);
    col.window = window;
    col.data = data;
    col.high = Math.max(...candles.map((c) => c.high));
    col.low = Math.min(...candles.map((c) => c.low));
    col.updatedAt = this.host.lastCycleAt() ?? this.host.now();
    col.error = undefined;
    col.pendingReload = false;
    if (col.nextDueAt === 0) col.nextDueAt = this.host.now() + this.interval(col);
  }

  async refresh(): Promise<void> {
    if (this.stopped || !this.started || this.busy) return;
    if (this.host.mainLoading()) return;
    this.busy = true;
    try {
      const now = this.host.now();
      const jobs: Job[] = [];
      for (const st of this.symbols.values()) {
        if (this.unavailable(st.symbol)) continue;
        const row = this.host.row(st.symbol);
        for (const col of st.columns) {
          if (this.isReused(col)) {
            this.captureReused(st, col);
            continue;
          }
          const open = st.symbol === this.openSymbol;
          let due = !col.window || col.pendingReload || now >= col.nextDueAt || open;
          // Preço atual fora da máxima ou da mínima armazenada: os limites mudaram; atualizar antes da hora.
          if (!due && col.window && row?.status === 'ok' && row.price !== undefined && col.high !== undefined && col.low !== undefined) {
            if (row.price > col.high || row.price < col.low) due = true;
          }
          if (!due) continue;
          jobs.push({ symbol: st, column: col, priority: open ? 0 : !col.window ? 1 : 2 });
        }
      }
      jobs.sort((a, b) => a.priority - b.priority || a.column.nextDueAt - b.column.nextDueAt);
      let changed = false;
      await runPool(
        jobs,
        Math.min(4, Math.max(1, this.host.config.maxConcurrentRequests)),
        async (job) => {
          if (this.stopped) return;
          if (await this.updateColumn(job.symbol, job.column)) changed = true;
        },
        () => this.stopped,
      );
      if (this.stopped) return;
      if (changed || jobs.length) this.host.emit();
    } finally {
      this.busy = false;
    }
  }

  private async updateColumn(st: SymbolState, col: ColumnState): Promise<boolean> {
    const signal = this.controller.signal;
    col.inFlight = true;
    try {
      if (!col.window || col.pendingReload) {
        await this.loadColumn(st, col, signal);
      } else {
        this.requests++;
        const received = await this.host.request(
          (sig) => this.host.source.fetchLatest(st.symbol, col.timeframe, 2, sig),
          signal,
        );
        if (this.stopped) return false;
        const result = col.window.apply(received);
        if (result.needsReload) {
          col.pendingReload = true;
          this.host.logger.warn('Probabilidade ' + st.symbol + ' ' + col.timeframe + ': buraco na sequência de candles; refazendo a carga.');
          await this.loadColumn(st, col, signal);
        }
      }
      if (this.stopped) return false;
      return this.recompute(st, col);
    } catch (err) {
      if (isAbort(err) || this.stopped) return false;
      col.nextDueAt = this.host.now() + this.interval(col);
      if (err instanceof CandleSourceError && err.kind === 'invalid_symbol') {
        col.unavailable = true;
        return false;
      }
      col.error = describeError(err);
      this.host.logger.warn('Probabilidade ' + st.symbol + ' ' + col.timeframe + ': falha na atualização (' + col.error + ').');
      return false;
    } finally {
      col.inFlight = false;
    }
  }

  private async loadColumn(st: SymbolState, col: ColumnState, signal: AbortSignal): Promise<void> {
    this.requests++;
    const candles = await this.host.request(
      (sig) => this.host.source.fetchLatest(st.symbol, col.timeframe, this.host.config.candleCount, sig),
      signal,
    );
    if (candles.length === 0) throw new Error('a exchange não devolveu nenhum candle');
    const window = new CandleWindow(this.host.config.candleCount, col.timeframe);
    window.loadInitial(candles);
    col.window = window;
    col.pendingReload = false;
  }

  private recompute(st: SymbolState, col: ColumnState): boolean {
    const candles = col.window?.list() ?? [];
    const analysis = candles.length ? analyzeZones(candles, this.host.config.candleCount) : undefined;
    if (!analysis) {
      col.error = 'não foi possível calcular as zonas';
      col.nextDueAt = this.host.now() + this.interval(col);
      return false;
    }
    const act = zoneBodyActivity(candles, analysis.limits, this.host.config.candleCount);
    col.data = {
      price: analysis.currentClose,
      zone: analysis.currentZone,
      limits: analysis.limits,
      zoneActivity: act.sums,
      mostActiveZones: act.mostActive,
      leastActiveZones: act.leastActive,
    };
    col.high = analysis.priceMax;
    col.low = analysis.priceMin;
    col.updatedAt = this.host.now();
    col.nextDueAt = col.updatedAt + this.interval(col);
    col.error = undefined;
    col.unavailable = false;
    st.updatedAt = col.updatedAt;
    return true;
  }

  snapshot(): Record<string, BtcPanoramaSnapshot> {
    const out: Record<string, BtcPanoramaSnapshot> = {};
    const paused = this.host.pausedUntil() > 0;
    for (const st of this.symbols.values()) {
      out[st.symbol] = this.symbolSnapshot(st, paused);
    }
    return out;
  }

  private symbolSnapshot(st: SymbolState, paused: boolean): BtcPanoramaSnapshot {
    const row = this.host.row(st.symbol);
    const livePrice = row?.status === 'ok' ? row.price : undefined;
    const columns = st.columns.map((col) => this.columnSnapshot(st, col, paused, livePrice));
    const snap: BtcPanoramaSnapshot = { columns };
    const times = st.columns.map((c) => c.updatedAt).filter((t): t is number => t !== undefined);
    if (times.length) snap.updatedAt = Math.max(...times);
    return snap;
  }

  /** Aplica o preço atual da tabela aos limites já conhecidos do tempo gráfico. */
  private withLivePrice(data: BtcPanoramaData, livePrice: number | undefined): BtcPanoramaData {
    if (livePrice === undefined || livePrice === data.price) return data;
    return { ...data, price: livePrice, zone: getZone(livePrice, data.limits) };
  }

  private columnSnapshot(st: SymbolState, col: ColumnState, paused: boolean, livePrice: number | undefined): BtcPanoramaColumn {
    const out: BtcPanoramaColumn = { timeframe: col.timeframe, label: col.label, status: 'loading' };
    if (col.unavailable || this.unavailable(st.symbol)) {
      out.status = 'unavailable';
      out.message = unavailableTip(st.symbol);
      return out;
    }
    const row = this.host.row(st.symbol);

    if (this.isReused(col)) {
      const live = btcPanoramaDataFromRow(row);
      if (live) {
        out.status = 'ok';
        out.data = live;
        if (col.updatedAt !== undefined) out.updatedAt = col.updatedAt;
        return out;
      }
      if (row && (row.status === 'error' || row.status === 'unavailable')) {
        if (col.data) {
          out.status = 'ok';
          out.data = col.data;
          out.stale = true;
          out.message = row.message ?? 'falha na atualização do monitor principal';
          if (col.updatedAt !== undefined) out.updatedAt = col.updatedAt;
          return out;
        }
        out.status = row.status === 'unavailable' ? 'unavailable' : 'error';
        out.message = row.status === 'unavailable' ? unavailableTip(st.symbol) : (row.message ?? 'falha na carga');
        return out;
      }
      if (col.data) {
        out.status = 'ok';
        out.data = col.data;
        if (col.updatedAt !== undefined) out.updatedAt = col.updatedAt;
        return out;
      }
      out.status = 'loading';
      return out;
    }

    if (col.data) {
      out.status = 'ok';
      out.data = this.withLivePrice(col.data, livePrice);
      if (col.updatedAt !== undefined) out.updatedAt = col.updatedAt;
      if (col.error) {
        out.stale = true;
        out.message = col.error;
      }
    } else if (col.error) {
      out.status = 'error';
      out.message = col.error;
    } else {
      out.status = 'loading';
      if (paused && col.inFlight) out.waitingLimit = true;
    }
    return out;
  }
}
