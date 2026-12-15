import type { AppConfig } from '../config/app-config';
import type { Candle } from '../candles/candle';
import { formatTime } from '../candles/candle';
import type { CandleSource } from '../candles/candle-source';
import { CandleSourceError } from '../candles/candle-source';
import { CandleWindow, WindowEvent } from '../candles/candle-window';
import type { Logger } from '../logging/logger';

export type ExtractionState = 'idle' | 'loading' | 'updating' | 'error' | 'stopped';

export interface ExtractorStatus {
  state: ExtractionState;
  /** Horário em que a carga inicial foi concluída (ms). */
  loadedAt?: number;
  /** Horário da última busca concluída com sucesso (ms). */
  lastUpdateAt?: number;
  lastError?: string;
}

export interface ExtractorDeps {
  config: AppConfig;
  source: CandleSource;
  logger: Logger;
  now?: () => number;
}

function ohlc(c: Candle): string {
  return `abertura=${c.open} máxima=${c.high} mínima=${c.low} fechamento=${c.close}`;
}

function describe(c: Candle): string {
  return `candle ${formatTime(c.openTime)} (${c.isClosed ? 'fechado' : 'em aberto'}): ${ohlc(c)}`;
}

function errorMessage(err: unknown): string {
  if (err instanceof CandleSourceError) return `[${err.kind}] ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}

/**
 * Orquestra carga inicial, atualização periódica e janela deslizante.
 * Independente do Electron, para poder ser testado e rodado em Node puro.
 */
export class Extractor {
  readonly window: CandleWindow;
  private readonly config: AppConfig;
  private readonly source: CandleSource;
  private readonly logger: Logger;
  private readonly now: () => number;

  private timer: NodeJS.Timeout | undefined;
  private inFlight: AbortController | undefined;
  private busy = false;
  private stopped = false;
  private initialLoaded = false;
  private status: ExtractorStatus = { state: 'idle' };

  constructor(deps: ExtractorDeps) {
    this.config = deps.config;
    this.source = deps.source;
    this.logger = deps.logger;
    this.now = deps.now ?? (() => Date.now());
    this.window = new CandleWindow(deps.config.candleCount, deps.config.timeframe);
  }

  getStatus(): ExtractorStatus {
    return { ...this.status };
  }

  isInitialLoaded(): boolean {
    return this.initialLoaded;
  }

  /** Faz a carga inicial e inicia o temporizador periódico. */
  async start(): Promise<void> {
    this.stopped = false;
    this.logger.info(
      `Iniciando extração: exchange=${this.config.exchange} paridade=${this.config.symbol} período=${this.config.timeframe} candles=${this.config.candleCount} frequência=${this.config.pollIntervalSeconds}s`,
    );
    await this.runExclusive(() => this.loadInitial('carga inicial'));
    if (this.stopped) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.config.pollIntervalSeconds * 1000);
  }

  /** Um disparo do temporizador. Ignorado se a busca anterior ainda não terminou. */
  async tick(): Promise<void> {
    if (this.stopped) return;
    if (this.busy) {
      this.logger.warn('Ciclo ignorado: a busca anterior ainda não terminou.');
      return;
    }
    await this.runExclusive(async () => {
      if (!this.initialLoaded) {
        await this.loadInitial('nova tentativa de carga inicial');
        return;
      }
      await this.poll();
    });
  }

  /** Para o temporizador e cancela qualquer requisição em andamento. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.inFlight?.abort();
    this.status = { ...this.status, state: 'stopped' };
    this.logger.info('Extração encerrada: temporizador parado e requisições em andamento canceladas.');
  }

  private async runExclusive(fn: () => Promise<void>): Promise<void> {
    this.busy = true;
    try {
      await fn();
    } finally {
      this.busy = false;
    }
  }

  private async fetch(limit: number): Promise<Candle[]> {
    const controller = new AbortController();
    this.inFlight = controller;
    try {
      return await this.source.fetchLatest(this.config.symbol, this.config.timeframe, limit, controller.signal);
    } finally {
      if (this.inFlight === controller) this.inFlight = undefined;
    }
  }

  private async loadInitial(label: string): Promise<void> {
    this.status = { ...this.status, state: 'loading' };
    try {
      const candles = await this.fetch(this.config.candleCount);
      if (this.stopped) return;
      if (candles.length === 0) throw new Error('a exchange não devolveu nenhum candle');
      this.window.loadInitial(candles);
      this.initialLoaded = true;
      const loadedAt = this.now();
      this.status = { state: 'updating', loadedAt, lastUpdateAt: loadedAt };
      const list = this.window.list();
      const first = list[0];
      const last = list[list.length - 1];
      this.logger.info(
        `${label} concluída em ${formatTime(loadedAt)}: ${list.length} candles de ${this.config.symbol} ${this.config.timeframe} (${formatTime(first.openTime)} até ${formatTime(last.openTime)}).`,
      );
      if (list.length < this.config.candleCount) {
        this.logger.warn(`A exchange devolveu menos candles (${list.length}) que o configurado (${this.config.candleCount}).`);
      }
      this.logger.info(`Candle atual — ${describe(last)}`);
    } catch (err) {
      this.handleError(label, err);
    }
  }

  private async poll(): Promise<void> {
    try {
      const received = await this.fetch(2);
      if (this.stopped) return;
      const result = this.window.apply(received);
      if (result.needsReload) {
        const gap = result.events.find((e) => e.type === 'gap');
        this.logger.warn(
          `Buraco na sequência detectado (candle recebido abre em ${gap ? formatTime(gap.candle.openTime) : '?'}). Refazendo a carga inicial completa.`,
        );
        this.initialLoaded = false;
        await this.loadInitial('recarga após buraco');
        return;
      }
      const at = this.now();
      this.status = { ...this.status, state: 'updating', lastUpdateAt: at };
      this.logCycle(result.events, at);
    } catch (err) {
      this.handleError('atualização periódica', err);
    }
  }

  private logCycle(events: WindowEvent[], at: number): void {
    const current = this.window.current();
    if (!current) return;
    this.logger.info(`Ciclo ${formatTime(at)} — candle atual ${describe(current)} | janela: ${this.window.size}/${this.config.candleCount}`);
    for (const e of events) {
      if (e.type === 'added') {
        this.logger.info(`Rotação: novo candle ${formatTime(e.candle.openTime)} entrou na janela.`);
      } else if (e.type === 'removed' && e.removed) {
        this.logger.info(`Rotação: candle mais antigo ${formatTime(e.removed.openTime)} saiu da janela.`);
      }
    }
  }

  private handleError(context: string, err: unknown): void {
    if (this.stopped && err instanceof CandleSourceError && err.kind === 'aborted') return;
    const message = errorMessage(err);
    this.status = { ...this.status, state: 'error', lastError: message };
    const next = this.initialLoaded ? 'a sessão foi mantida; nova tentativa no próximo ciclo' : 'carga inicial pendente; nova tentativa no próximo ciclo';
    this.logger.error(`Falha na ${context}: ${message}. Estado mantido (${next}).`);
  }
}
