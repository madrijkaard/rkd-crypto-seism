import type { AppConfig } from '../config/app-config';
import type { Candle } from '../candles/candle';
import type { CandleSource } from '../candles/candle-source';
import { CandleSourceError } from '../candles/candle-source';
import { CandleWindow } from '../candles/candle-window';
import type { Logger } from '../logging/logger';
import { analyzeZones } from '../zones/zones';
import { zoneBodyActivity } from '../shared/zone-activity';
import type { MonitorRow } from '../shared/monitor-types';
import { runPool } from './pool';
import {
  BTC_PANORAMA_COLUMNS,
  BTC_PANORAMA_SYMBOL,
  BTC_PANORAMA_UNAVAILABLE_TIP,
  btcPanoramaDataFromRow,
  type BtcPanoramaColumn,
  type BtcPanoramaData,
  type BtcPanoramaSnapshot,
} from '../shared/btc-panorama';

type RequestFn = <T>(fn: (signal?: AbortSignal) => Promise<T>, signal: AbortSignal | undefined) => Promise<T>;

export interface BtcPanoramaHost {
  config: AppConfig;
  source: CandleSource;
  logger: Logger;
  now: () => number;
  /** Requisição pela trava de limite compartilhada com o monitor principal. */
  request: RequestFn;
  emit: () => void;
  pausedUntil: () => number;
  /** Tempo gráfico atual do monitor principal. */
  timeframe: () => string;
  /** Linha do BTCUSDT no monitor principal, quando ele está em symbols. */
  btcRow: () => MonitorRow | undefined;
  /** Janela de candles do BTCUSDT no monitor principal. */
  btcWindow: () => Candle[] | undefined;
  /** Lista de paridades negociáveis conhecida pelo monitor principal. */
  tradable: () => Set<string> | null | undefined;
  lastCycleAt: () => number | undefined;
  mainLoading: () => boolean;
}

interface ColumnState {
  timeframe: string;
  label: string;
  window?: CandleWindow;
  data?: BtcPanoramaData;
  updatedAt?: number;
  lastAttemptAt?: number;
  error?: string;
  unavailable?: boolean;
  /** Lacuna detectada com o modal fechado: a recarga fica para a próxima abertura. */
  pendingReload?: boolean;
  inFlight?: boolean;
}

function describeError(err: unknown): string {
  if (err instanceof CandleSourceError) return '[' + err.kind + '] ' + err.message;
  return err instanceof Error ? err.message : String(err);
}

function isAbort(err: unknown): boolean {
  return err instanceof CandleSourceError ? err.kind === 'aborted' : (err as Error)?.name === 'AbortError';
}

/**
 * Spec 0127: candles do BTCUSDT nos tempos gráficos 15m, 30m, 1h e 4h.
 * A coluna do tempo gráfico atual reaproveita o monitor principal quando o BTCUSDT está em symbols.
 * As demais só são buscadas enquanto o modal está aberto.
 */
export class BtcPanoramaMonitor {
  private readonly host: BtcPanoramaHost;
  private readonly columns: ColumnState[];
  private readonly controller = new AbortController();
  private open = false;
  private busy = false;
  private stopped = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** Fim da última atualização do panorama em que pelo menos uma coluna obteve dados. */
  private panoramaUpdatedAt: number | undefined;

  constructor(host: BtcPanoramaHost) {
    this.host = host;
    this.columns = BTC_PANORAMA_COLUMNS.map((c) => ({ timeframe: c.timeframe, label: c.label }));
  }

  isOpen(): boolean {
    return this.open;
  }

  /** Abre ou fecha o panorama. Devolve o estado atual sem esperar a Binance. */
  setOpen(open: boolean): BtcPanoramaSnapshot {
    if (this.stopped) return this.snapshot();
    if (open === this.open) return this.snapshot();
    this.open = open;
    if (open) {
      this.timer = setInterval(() => {
        void this.refresh();
      }, this.host.config.pollIntervalSeconds * 1000);
      void this.refresh(true);
    } else if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    return this.snapshot();
  }

  stop(): void {
    this.stopped = true;
    this.open = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.controller.abort();
  }

  private btcMonitored(): boolean {
    return this.host.config.symbols.includes(BTC_PANORAMA_SYMBOL);
  }

  private isReused(col: ColumnState): boolean {
    return this.btcMonitored() && this.host.timeframe() === col.timeframe;
  }

  private btcUnavailable(): boolean {
    const tradable = this.host.tradable();
    return !!tradable && !tradable.has(BTC_PANORAMA_SYMBOL);
  }

  /** Guarda a janela e o resultado da coluna reaproveitada, para quando ela deixar de ser a atual. */
  private captureReused(): void {
    if (!this.btcMonitored()) return;
    const col = this.columns.find((c) => c.timeframe === this.host.timeframe());
    if (!col) return;
    const data = btcPanoramaDataFromRow(this.host.btcRow());
    const candles = this.host.btcWindow();
    if (!data || !candles || candles.length === 0) return;
    const window = new CandleWindow(this.host.config.candleCount, col.timeframe);
    window.loadInitial(candles);
    col.window = window;
    col.data = data;
    col.updatedAt = this.host.lastCycleAt() ?? this.host.now();
    col.error = undefined;
    col.pendingReload = false;
  }

  /**
   * Atualiza as colunas independentes. Na abertura, só as que foram tentadas há pollIntervalSeconds ou mais.
   * Ignorado com o modal fechado ou se já houver uma rodada em andamento.
   */
  async refresh(onOpen = false): Promise<void> {
    if (this.stopped || !this.open || this.busy) return;
    this.busy = true;
    const intervalMs = this.host.config.pollIntervalSeconds * 1000;
    try {
      const targets = this.columns.filter((col) => {
        if (this.isReused(col)) return false;
        if (!onOpen) return true;
        return col.lastAttemptAt === undefined || this.host.now() - col.lastAttemptAt >= intervalMs;
      });
      let gotData = false;
      await runPool(
        targets,
        Math.min(4, Math.max(1, this.host.config.maxConcurrentRequests)),
        async (col) => {
          if (this.stopped) return;
          if (await this.updateColumn(col)) gotData = true;
        },
        () => this.stopped,
      );
      if (this.stopped) return;
      if (gotData) this.panoramaUpdatedAt = this.host.now();
      this.host.emit();
    } finally {
      this.busy = false;
    }
  }

  /** Atualiza uma coluna independente. true quando obteve dados. */
  private async updateColumn(col: ColumnState): Promise<boolean> {
    col.lastAttemptAt = this.host.now();
    if (this.btcUnavailable()) {
      col.unavailable = true;
      return false;
    }
    const signal = this.controller.signal;
    col.inFlight = true;
    try {
      if (!col.window || col.pendingReload) {
        await this.loadColumn(col, signal);
      } else {
        const received = await this.host.request(
          (sig) => this.host.source.fetchLatest(BTC_PANORAMA_SYMBOL, col.timeframe, 2, sig),
          signal,
        );
        if (this.stopped) return false;
        const result = col.window.apply(received);
        if (result.needsReload) {
          col.pendingReload = true;
          if (!this.open) return false;
          this.host.logger.warn('Panorama BTCUSDT ' + col.timeframe + ': buraco na sequência de candles; refazendo a carga.');
          await this.loadColumn(col, signal);
        }
      }
      if (this.stopped) return false;
      return this.recompute(col);
    } catch (err) {
      if (isAbort(err) || this.stopped) return false;
      if (err instanceof CandleSourceError && err.kind === 'invalid_symbol') {
        col.unavailable = true;
        return false;
      }
      col.error = describeError(err);
      this.host.logger.warn('Panorama BTCUSDT ' + col.timeframe + ': falha na atualização (' + col.error + ').');
      return false;
    } finally {
      col.inFlight = false;
    }
  }

  private async loadColumn(col: ColumnState, signal: AbortSignal): Promise<void> {
    const candles = await this.host.request(
      (sig) => this.host.source.fetchLatest(BTC_PANORAMA_SYMBOL, col.timeframe, this.host.config.candleCount, sig),
      signal,
    );
    if (candles.length === 0) throw new Error('a exchange não devolveu nenhum candle');
    const window = new CandleWindow(this.host.config.candleCount, col.timeframe);
    window.loadInitial(candles);
    col.window = window;
    col.pendingReload = false;
  }

  private recompute(col: ColumnState): boolean {
    const candles = col.window?.list() ?? [];
    const analysis = candles.length ? analyzeZones(candles, this.host.config.candleCount) : undefined;
    if (!analysis) {
      col.error = 'não foi possível calcular as zonas';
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
    col.updatedAt = this.host.now();
    col.error = undefined;
    col.unavailable = false;
    return true;
  }

  snapshot(): BtcPanoramaSnapshot {
    this.captureReused();
    const paused = this.host.pausedUntil() > 0;
    const columns = this.columns.map((col) => this.columnSnapshot(col, paused));
    const snap: BtcPanoramaSnapshot = { columns };
    const times: number[] = [];
    if (this.panoramaUpdatedAt !== undefined) times.push(this.panoramaUpdatedAt);
    const reused = this.columns.find((c) => this.isReused(c));
    const cycle = this.host.lastCycleAt();
    if (reused && btcPanoramaDataFromRow(this.host.btcRow()) && cycle !== undefined) times.push(cycle);
    if (times.length) snap.updatedAt = Math.max(...times);
    return snap;
  }

  private columnSnapshot(col: ColumnState, paused: boolean): BtcPanoramaColumn {
    const out: BtcPanoramaColumn = { timeframe: col.timeframe, label: col.label, status: 'loading' };
    const waiting = paused && !this.isReused(col) && !!col.inFlight;

    if (col.unavailable || this.btcUnavailable()) {
      out.status = 'unavailable';
      out.message = BTC_PANORAMA_UNAVAILABLE_TIP;
      return out;
    }

    if (this.isReused(col)) {
      const row = this.host.btcRow();
      const live = btcPanoramaDataFromRow(row);
      if (live) {
        out.status = 'ok';
        out.data = live;
        if (col.updatedAt !== undefined) out.updatedAt = col.updatedAt;
        return out;
      }
      if (col.data) {
        out.status = 'ok';
        out.data = col.data;
        if (col.updatedAt !== undefined) out.updatedAt = col.updatedAt;
        if (row && (row.status === 'error' || row.status === 'unavailable')) {
          out.stale = true;
          out.message = row.message ?? 'falha na atualização do monitor principal';
        }
        return out;
      }
      if (row && (row.status === 'error' || row.status === 'unavailable')) {
        out.status = row.status === 'unavailable' ? 'unavailable' : 'error';
        out.message = row.status === 'unavailable' ? BTC_PANORAMA_UNAVAILABLE_TIP : (row.message ?? 'falha na carga');
        return out;
      }
      out.status = 'loading';
      return out;
    }

    if (col.data) {
      out.status = 'ok';
      out.data = col.data;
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
    }
    if (waiting) out.waitingLimit = true;
    return out;
  }
}
