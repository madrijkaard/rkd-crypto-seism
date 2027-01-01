import type { AppConfig } from '../config/app-config';
import type { Candle } from '../candles/candle';
import type { CandleSource } from '../candles/candle-source';
import { CandleSourceError } from '../candles/candle-source';
import { CandleWindow } from '../candles/candle-window';
import type { Logger } from '../logging/logger';
import { analyzeZones, sinceExtremePercent, ZoneAnalysis } from '../zones/zones';
import type { MonitorRow, MonitorSnapshot, RowStatus } from '../shared/monitor-types';
import { zoneBodyActivity } from '../shared/zone-activity';
import { BTC_REFERENCE_SYMBOL, btcPairFor, changePct, isBtcReference, resolveBtcChange, splitUsdSymbol } from '../shared/btc-relative';
import { runPool } from './pool';
import { BtcPanoramaMonitor } from './btc-panorama-monitor';
import { CryptoPanoramaMonitor } from './crypto-panorama-monitor';
import type { BtcPanoramaSnapshot } from '../shared/btc-panorama';
import { defaultSleep, RateGate, Sleep } from './rate-gate';

export interface ZoneMonitorDeps {
  config: AppConfig;
  source: CandleSource;
  logger: Logger;
  now?: () => number;
  sleep?: Sleep;
  /** Tentativas por requisição quando a exchange responde 429/418. Padrão 3. */
  maxRateLimitRetries?: number;
}

interface SymbolState {
  symbol: string;
  status: RowStatus;
  message?: string;
  window?: CandleWindow;
  analysis?: ZoneAnalysis;
}

/** Pausa padrão quando a exchange responde 429/418 sem Retry-After. */
export const DEFAULT_RATE_LIMIT_PAUSE_SECONDS = 60;

function isAbort(err: unknown): boolean {
  return err instanceof CandleSourceError ? err.kind === 'aborted' : (err as Error)?.name === 'AbortError';
}

function describeError(err: unknown): string {
  if (err instanceof CandleSourceError) return `[${err.kind}] ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}

/**
 * Monitor de zonas para várias paridades: carga inicial com progresso, polling periódico com janela
 * deslizante por paridade, variação do dia e troca de tempo gráfico. Independente do Electron.
 */
export class ZoneMonitor {
  private readonly config: AppConfig;
  private readonly source: CandleSource;
  private readonly logger: Logger;
  private readonly now: () => number;
  private readonly gate: RateGate;
  private readonly maxRetries: number;

  private timeframe: string;
  private states = new Map<string, SymbolState>();
  private readonly daily = new Map<string, Candle>();
  /** undefined = ainda não consultado; null = consulta falhou (segue sem a lista). */
  private tradable: Set<string> | null | undefined;
  /** Paridade monitorada → par real contra o BTC (ex.: ETHUSDT → ETHBTC), quando existe e há como obter o preço. */
  private btcPairs = new Map<string, string>();
  /** Último preço conhecido dos pares contra o BTC (e do BTCUSDT quando ele não está na lista). */
  private readonly btcPrices = new Map<string, number>();
  private generation = 0;
  private controller: AbortController | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private loading = false;
  private cycleBusy = false;
  private stopped = false;
  private done = 0;
  private lastCycleAt: number | undefined;
  private readonly listeners = new Set<() => void>();
  /** Spec 0127: panorama do BTCUSDT nos quatro tempos gráficos. */
  private readonly panorama: BtcPanoramaMonitor;
  /** Spec 0137: panorama de cada cripto da tabela, exceto o BTCUSDT. */
  private readonly cryptoPanorama: CryptoPanoramaMonitor;

  constructor(deps: ZoneMonitorDeps) {
    this.config = deps.config;
    this.source = deps.source;
    this.logger = deps.logger;
    this.now = deps.now ?? (() => Date.now());
    this.gate = new RateGate(this.now, deps.sleep ?? defaultSleep);
    this.maxRetries = deps.maxRateLimitRetries ?? 3;
    this.timeframe = deps.config.timeframe;
    this.resetStates();
    this.panorama = new BtcPanoramaMonitor({
      config: this.config,
      source: this.source,
      logger: this.logger,
      now: this.now,
      request: (fn, signal) => this.request(fn, signal),
      emit: () => this.emit(),
      pausedUntil: () => this.gate.pausedUntil(),
      timeframe: () => this.timeframe,
      btcRow: () => {
        const st = this.states.get('BTCUSDT');
        return st ? this.toRow(st) : undefined;
      },
      btcWindow: () => this.states.get('BTCUSDT')?.window?.list(),
      tradable: () => this.tradable,
      lastCycleAt: () => this.lastCycleAt,
      mainLoading: () => this.loading,
    });
    this.cryptoPanorama = new CryptoPanoramaMonitor({
      config: this.config,
      source: this.source,
      logger: this.logger,
      now: this.now,
      request: (fn, signal) => this.request(fn, signal),
      emit: () => this.emit(),
      pausedUntil: () => this.gate.pausedUntil(),
      timeframe: () => this.timeframe,
      row: (symbol) => {
        const st = this.states.get(symbol);
        return st ? this.toRow(st) : undefined;
      },
      window: (symbol) => this.states.get(symbol)?.window?.list(),
      tradable: () => this.tradable,
      lastCycleAt: () => this.lastCycleAt,
      mainLoading: () => this.loading,
    });
  }

  /** Spec 0137: inicia a busca dos tempos gráficos das demais criptos, somente no aplicativo Electron. */
  startCryptoPanorama(): void {
    if (this.stopped) return;
    this.cryptoPanorama.start();
  }

  /** Spec 0137: informa a cripto cujo modal está aberto na tabela, ou undefined. */
  setCryptoPanoramaOpen(symbol: string | undefined): void {
    this.cryptoPanorama.setOpenSymbol(symbol);
  }

  /** Spec 0132: inicia a busca contínua do panorama do BTCUSDT, somente no aplicativo Electron. */
  startBtcPanorama(): void {
    if (this.stopped) return;
    this.panorama.start();
  }

  /** Spec 0127: abre ou fecha o panorama do BTCUSDT e devolve o estado atual, sem esperar a Binance. */
  setBtcPanoramaOpen(open: boolean): BtcPanoramaSnapshot {
    return this.panorama.setOpen(open);
  }

  /** Recebe um aviso a cada mudança de estado (progresso, ciclo concluído, troca de tempo gráfico). */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getTimeframe(): string {
    return this.timeframe;
  }

  isLoading(): boolean {
    return this.loading;
  }

  /** Carga inicial no tempo gráfico padrão e início do monitoramento periódico. */
  async start(): Promise<void> {
    this.stopped = false;
    await this.load(this.config.timeframe);
  }

  /** Troca o tempo gráfico: cancela o que estiver em andamento e recarrega todas as paridades. */
  async setTimeframe(timeframe: string): Promise<void> {
    if (!this.config.timeframes.includes(timeframe)) {
      throw new Error(`Tempo gráfico "${timeframe}" não está entre os configurados (${this.config.timeframes.join(', ')}).`);
    }
    this.logger.info(`Troca de tempo gráfico: ${this.timeframe} → ${timeframe}. Recarregando ${this.config.symbols.length} paridades.`);
    await this.load(timeframe);
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.generation++;
    this.clearTimer();
    this.controller?.abort();
    this.panorama.stop();
    this.cryptoPanorama.stop();
    this.logger.info('Monitor de zonas encerrado: temporizador parado e requisições canceladas.');
  }

  getSnapshot(): MonitorSnapshot {
    const rows = this.config.symbols.map((s) => this.toRow(this.states.get(s)!));
    this.applyBtcChange(rows);
    const pausedUntil = this.gate.pausedUntil();
    const snap: MonitorSnapshot = {
      timeframe: this.timeframe,
      timeframes: [...this.config.timeframes],
      candleCount: this.config.candleCount,
      pollIntervalSeconds: this.config.pollIntervalSeconds,
      loading: this.loading,
      progress: { done: this.done, total: this.config.symbols.length },
      rows,
    };
    if (this.lastCycleAt !== undefined) snap.lastCycleAt = this.lastCycleAt;
    if (pausedUntil) snap.pausedUntil = pausedUntil;
    snap.btcPanorama = this.panorama.snapshot();
    snap.cryptoPanoramas = this.cryptoPanorama.snapshot();
    return snap;
  }

  /** Janela atual de uma paridade (cópia), para inspeção e testes. */
  windowOf(symbol: string): Candle[] | undefined {
    return this.states.get(symbol)?.window?.list();
  }

  /** Um ciclo de atualização de todas as paridades. Ignorado se já houver um ciclo ou carga em andamento. */
  async pollOnce(): Promise<void> {
    if (this.stopped || this.loading || this.cycleBusy) return;
    this.cycleBusy = true;
    const gen = this.generation;
    const signal = this.controller?.signal;
    const started = this.now();
    let rotations = 0;
    let failures = 0;
    let reloads = 0;
    try {
      const targets = this.config.symbols.filter((s) => {
        const st = this.states.get(s)!.status;
        return st === 'ok' || st === 'error';
      });
      await runPool(targets, this.config.maxConcurrentRequests, async (symbol) => {
        if (gen !== this.generation) return;
        const st = this.states.get(symbol)!;
        if (st.status === 'error' || !st.window) {
          await this.loadSymbol(st, gen, signal);
          return;
        }
        try {
          const received = await this.request(
            (sig) => this.source.fetchLatest(symbol, this.timeframe, 2, sig),
            signal,
          );
          if (gen !== this.generation) return;
          const result = st.window.apply(received);
          if (result.needsReload) {
            reloads++;
            this.logger.warn(`${symbol}: buraco na sequência de candles; refazendo a carga desta paridade.`);
            await this.loadSymbol(st, gen, signal);
            return;
          }
          rotations += result.events.filter((e) => e.type === 'removed').length;
          await this.ensureDaily(symbol, signal);
          await this.ensurePairDaily(symbol, signal);
          if (gen !== this.generation) return;
          this.recompute(st);
        } catch (err) {
          if (isAbort(err) || gen !== this.generation) return;
          failures++;
          this.logger.warn(`${symbol}: falha na atualização (${describeError(err)}); dados anteriores mantidos.`);
        }
      }, () => gen !== this.generation);
      if (gen !== this.generation) return;
      await this.refreshBtcPrices(gen, signal);
      if (gen !== this.generation) return;
      this.lastCycleAt = this.now();
      this.logger.info(
        `Ciclo ${this.timeframe}: ${targets.length} paridades em ${this.now() - started} ms; rotações=${rotations} recargas=${reloads} falhas=${failures}.`,
      );
      this.emit();
    } finally {
      this.cycleBusy = false;
    }
  }

  // ---------------------------------------------------------------------------

  private resetStates(): void {
    this.states = new Map(this.config.symbols.map((s) => [s, { symbol: s, status: 'loading' as RowStatus }]));
  }

  private clearTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private emit(): void {
    for (const l of this.listeners) {
      try {
        l();
      } catch (err) {
        this.logger.error(`Falha num ouvinte do monitor: ${describeError(err)}`);
      }
    }
  }

  private async load(timeframe: string): Promise<void> {
    const gen = ++this.generation;
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.clearTimer();
    this.timeframe = timeframe;
    this.loading = true;
    this.done = 0;
    this.lastCycleAt = undefined;
    this.resetStates();
    this.emit();
    const started = this.now();
    this.logger.info(
      `Carga inicial: ${this.config.symbols.length} paridades, ${this.config.candleCount} candles de ${timeframe}, até ${this.config.maxConcurrentRequests} requisições simultâneas.`,
    );

    if (this.tradable === undefined && this.source.listTradableSymbols) {
      try {
        this.tradable = await this.request((sig) => this.source.listTradableSymbols!(sig), controller.signal);
        this.logger.info(`Exchange informou ${this.tradable.size} paridades em negociação no mercado à vista.`);
      } catch (err) {
        if (gen !== this.generation) return;
        this.tradable = null;
        this.logger.warn(`Não foi possível obter a lista de paridades negociáveis (${describeError(err)}); paridades inexistentes serão detectadas pela resposta de candles.`);
      }
    }
    if (gen !== this.generation) return;
    this.computeBtcPairs();

    await runPool(
      this.config.symbols,
      this.config.maxConcurrentRequests,
      async (symbol) => {
        if (gen !== this.generation) return;
        await this.loadSymbol(this.states.get(symbol)!, gen, controller.signal);
        if (gen !== this.generation) return;
        this.done++;
        this.emit();
      },
      () => gen !== this.generation,
    );
    if (gen !== this.generation) return;
    await this.refreshBtcPrices(gen, controller.signal);
    if (gen !== this.generation) return;

    this.loading = false;
    const byStatus = (s: RowStatus) => [...this.states.values()].filter((x) => x.status === s).map((x) => x.symbol);
    const unavailable = byStatus('unavailable');
    const errors = byStatus('error');
    this.logger.info(
      `Carga inicial (${timeframe}) concluída em ${this.now() - started} ms: ${byStatus('ok').length} ok, ${unavailable.length} indisponíveis${unavailable.length ? ` (${unavailable.join(', ')})` : ''}, ${errors.length} com erro${errors.length ? ` (${errors.join(', ')})` : ''}.`,
    );
    this.emit();
    if (!this.stopped) {
      this.timer = setInterval(() => {
        void this.pollOnce();
      }, this.config.pollIntervalSeconds * 1000);
    }
  }

  /** Carga completa de uma paridade (janela + candle diário). Nunca lança. */
  private async loadSymbol(st: SymbolState, gen: number, signal: AbortSignal | undefined): Promise<void> {
    const symbol = st.symbol;
    if (this.tradable && !this.tradable.has(symbol)) {
      st.status = 'unavailable';
      st.message = 'paridade não negociada no mercado à vista da exchange';
      return;
    }
    try {
      const candles = await this.request(
        (sig) => this.source.fetchLatest(symbol, this.timeframe, this.config.candleCount, sig),
        signal,
      );
      if (gen !== this.generation) return;
      if (candles.length === 0) throw new Error('a exchange não devolveu nenhum candle');
      const window = new CandleWindow(this.config.candleCount, this.timeframe);
      window.loadInitial(candles);
      st.window = window;
      await this.ensureDaily(symbol, signal);
      await this.ensurePairDaily(symbol, signal);
      if (gen !== this.generation) return;
      st.status = 'ok';
      st.message = undefined;
      this.recompute(st);
    } catch (err) {
      if (isAbort(err) || gen !== this.generation) return;
      if (err instanceof CandleSourceError && err.kind === 'invalid_symbol') {
        st.status = 'unavailable';
        st.message = 'paridade inexistente na exchange';
        st.window = undefined;
        st.analysis = undefined;
        return;
      }
      st.status = 'error';
      st.message = describeError(err);
      st.window = undefined;
      st.analysis = undefined;
      this.logger.warn(`${symbol}: falha na carga (${st.message}); nova tentativa no próximo ciclo.`);
    }
  }

  /** Busca o candle diário se ainda não houver um ou se o dia dele já terminou. Falhas não impedem o resto. */
  private async ensureDaily(symbol: string, signal: AbortSignal | undefined): Promise<void> {
    if (!this.source.fetchDailyCandle) return;
    const current = this.daily.get(symbol);
    if (current && this.now() <= current.closeTime) return;
    try {
      const d = await this.request((sig) => this.source.fetchDailyCandle!(symbol, this.config.dailyChangeTimeZone, sig), signal);
      this.daily.set(symbol, d);
    } catch (err) {
      if (isAbort(err)) throw err;
      this.logger.warn(`${symbol}: não foi possível obter o candle diário (${describeError(err)}).`);
    }
  }

  /** Descobre, pela lista de paridades negociáveis já obtida, quais paridades têm par real contra o BTC. */
  private computeBtcPairs(): void {
    this.btcPairs = new Map();
    if (!this.source.fetchPrices) return;
    for (const symbol of this.config.symbols) {
      const pair = btcPairFor(symbol, this.tradable);
      if (pair) this.btcPairs.set(symbol, pair);
    }
    const synthetic = this.config.symbols.filter((s) => splitUsdSymbol(s) && !isBtcReference(s) && !this.btcPairs.has(s)).length;
    this.logger.info(`Variação vs BTC: ${this.btcPairs.size} paridades com par real contra o BTC, ${synthetic} calculadas a partir de XXXUSDT/BTCUSDT.`);
  }

  /** true quando o BTCUSDT não está na lista mas é necessário como referência do cálculo sintético. */
  private needsExternalBtcReference(): boolean {
    if (this.config.symbols.includes(BTC_REFERENCE_SYMBOL)) return false;
    return this.config.symbols.some((s) => splitUsdSymbol(s) && !isBtcReference(s));
  }

  /** Candle diário do par real contra o BTC (mesma regra de cache/fuso da variação do dia). */
  private async ensurePairDaily(symbol: string, signal: AbortSignal | undefined): Promise<void> {
    const pair = this.btcPairs.get(symbol);
    if (pair) await this.ensureDaily(pair, signal);
  }

  /**
   * Uma única requisição por ciclo com o preço atual de todos os pares reais contra o BTC (e do BTCUSDT,
   * quando ele não é monitorado). Falha não interrompe o ciclo: ficam os últimos preços conhecidos.
   */
  private async refreshBtcPrices(gen: number, signal: AbortSignal | undefined): Promise<void> {
    if (!this.source.fetchPrices) return;
    const wanted = new Set<string>();
    for (const symbol of this.config.symbols) {
      const pair = this.btcPairs.get(symbol);
      if (pair && this.states.get(symbol)?.status === 'ok') wanted.add(pair);
    }
    try {
      if (this.needsExternalBtcReference()) {
        await this.ensureDaily(BTC_REFERENCE_SYMBOL, signal);
        if (gen !== this.generation) return;
        wanted.add(BTC_REFERENCE_SYMBOL);
      }
      if (wanted.size === 0) return;
      const prices = await this.request((sig) => this.source.fetchPrices!([...wanted], sig), signal);
      if (gen !== this.generation) return;
      for (const [s, p] of prices) this.btcPrices.set(s, p);
    } catch (err) {
      if (isAbort(err) || gen !== this.generation) return;
      this.logger.warn(`Não foi possível atualizar os preços dos pares contra o BTC (${describeError(err)}); mantidos os últimos conhecidos.`);
    }
  }

  /** Preenche a coluna "Variação vs BTC" de cada linha (par real quando há dados, senão sintético). */
  private applyBtcChange(rows: MonitorRow[]): void {
    const btcRow = rows.find((r) => r.symbol === BTC_REFERENCE_SYMBOL);
    const btcChangePct = btcRow
      ? btcRow.status === 'ok' ? btcRow.dailyChangePct : undefined
      : changePct(this.daily.get(BTC_REFERENCE_SYMBOL)?.open, this.btcPrices.get(BTC_REFERENCE_SYMBOL));
    for (const row of rows) {
      if (row.status !== 'ok') continue;
      const pair = this.btcPairs.get(row.symbol);
      const pairChangePct = pair ? changePct(this.daily.get(pair)?.open, this.btcPrices.get(pair)) : undefined;
      const r = resolveBtcChange({ symbol: row.symbol, assetChangePct: row.dailyChangePct, btcChangePct, pair, pairChangePct });
      if (r.pct !== undefined) row.btcChangePct = r.pct;
      if (r.source) row.btcChangeSource = r.source;
      if (r.pair) row.btcPair = r.pair;
    }
  }

  /** Requisição passando pela trava de limite: espera pausas e repete após 429/418. */
  private async request<T>(fn: (signal?: AbortSignal) => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.gate.wait(signal);
      } catch (err) {
        throw new CandleSourceError('aborted', 'requisição cancelada durante a pausa de limite', { cause: err });
      }
      if (signal?.aborted) throw new CandleSourceError('aborted', 'requisição cancelada');
      try {
        return await fn(signal);
      } catch (err) {
        const limited = err instanceof CandleSourceError && (err.kind === 'rate_limit' || err.kind === 'banned');
        if (!limited || attempt >= this.maxRetries) throw err;
        const seconds = (err as CandleSourceError).retryAfterSeconds ?? DEFAULT_RATE_LIMIT_PAUSE_SECONDS;
        this.gate.pause(seconds);
        this.logger.warn(`Limite de requisições da exchange (${describeError(err)}). Pausando todas as requisições por ${seconds} s (tentativa ${attempt}/${this.maxRetries}).`);
        this.emit();
      }
    }
  }

  private recompute(st: SymbolState): void {
    st.analysis = st.window ? analyzeZones(st.window.list(), this.config.candleCount) : undefined;
  }

  private toRow(st: SymbolState): MonitorRow {
    const row: MonitorRow = { symbol: st.symbol, status: st.status };
    if (st.message) row.message = st.message;
    if (st.status !== 'ok' || !st.analysis) {
      if (st.status === 'ok') row.status = 'loading';
      return row;
    }
    const a = st.analysis;
    row.price = a.currentClose;
    row.zone = a.currentZone;
    row.lastExtreme = a.lastWasTop ? 'top' : 'bottom';
    row.candlesSinceExtreme = a.candlesSinceLastLimit;
    row.sinceExtremePct = sinceExtremePercent(a.candlesSinceLastLimit, this.config.candleCount);
    row.path = a.path;
    row.limits = a.limits;
    if (st.window) {
      const act = zoneBodyActivity(st.window.list(), a.limits, this.config.candleCount);
      row.zoneActivity = act.sums;
      row.mostActiveZones = act.mostActive;
      row.leastActiveZones = act.leastActive;
    }
    row.windowSize = st.window?.size;
    const d = this.daily.get(st.symbol);
    if (d && d.open > 0) row.dailyChangePct = ((a.currentClose - d.open) / d.open) * 100;
    return row;
  }
}
