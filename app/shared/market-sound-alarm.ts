// Spec 0097: alarme sonoro automático para sinais bullish e bearish.
import type { MonitorRow } from './monitor-types';
import { supportResistanceShare } from './support-resistance-share.js';
import { marketSignalShare } from './market-signal-share.js';
import { accumulationReservoirEntries } from './accumulation-reservoir.js';

/** Diferença mínima, em pontos percentuais exibidos, entre Suporte e Resistência (ou vice-versa). */
export const ALARM_SUPPORT_RESISTANCE_DIFF_MIN = 25;
/** Pausa sem verificação após qualquer acionamento: 10 minutos. */
export const ALARM_COOLDOWN_MS = 10 * 60 * 1000;
/** Quantidade de toques por acionamento. */
export const ALARM_REPEAT_COUNT = 5;
/** Intervalo entre toques: 3 segundos. */
export const ALARM_REPEAT_INTERVAL_MS = 3_000;
/** Caminhos dos áudios, relativos a static/index.html. */
export const ALARM_SOUND_PATHS = { bullish: './sounds/sinal-bullish.mp3', bearish: './sounds/sinal-bearish.mp3' } as const;

export type MarketSoundSignal = 'bullish' | 'bearish';

/**
 * Avalia as condições compostas sobre todas as linhas do snapshot (sem filtros da tabela e sem depender
 * de o modal do Reservatório de Zona de Acumulação estar aberto). Usa os percentuais inteiros exibidos.
 * Bullish: Suporte - Resistência >= 25, Compra > Venda e Compra > 0, Nível 5 > Nível 1 e Nível 4 > Nível 2.
 * Bearish: Resistência - Suporte >= 25, Venda > Compra e Venda > 0, Nível 1 > Nível 5 e Nível 2 > Nível 4.
 * Sem base carregada (percentuais indefinidos), devolve undefined.
 */
export function evaluateMarketSoundAlarm(rows: readonly MonitorRow[]): MarketSoundSignal | undefined {
  const sr = supportResistanceShare(rows);
  const sig = marketSignalShare(rows);
  if (sr.supportPct === undefined || sr.resistancePct === undefined || sig.bullPct === undefined || sig.bearPct === undefined) {
    return undefined;
  }
  const supportPct = Math.round(sr.supportPct);
  const resistancePct = Math.round(sr.resistancePct);
  const bullPct = Math.round(sig.bullPct);
  const bearPct = Math.round(sig.bearPct);

  const levels = [0, 0, 0, 0, 0, 0];
  for (const entry of accumulationReservoirEntries(rows)) {
    if (entry.zone >= 1 && entry.zone <= 5) levels[entry.zone]++;
  }
  const level1 = levels[1];
  const level2 = levels[2];
  const level4 = levels[4];
  const level5 = levels[5];

  if (
    supportPct - resistancePct >= ALARM_SUPPORT_RESISTANCE_DIFF_MIN &&
    bullPct > bearPct &&
    bullPct > 0 &&
    level5 > level1 &&
    level4 > level2
  ) {
    return 'bullish';
  }
  if (
    resistancePct - supportPct >= ALARM_SUPPORT_RESISTANCE_DIFF_MIN &&
    bearPct > bullPct &&
    bearPct > 0 &&
    level1 > level5 &&
    level2 > level4
  ) {
    return 'bearish';
  }
  return undefined;
}

export interface MarketSoundAlarmState {
  /** Instante (ms) do último acionamento, bullish ou bearish, ou null se nunca disparou. */
  lastTriggeredAt: number | null;
}

export function createMarketSoundAlarmState(): MarketSoundAlarmState {
  return { lastTriggeredAt: null };
}

/**
 * Passo puro da pausa compartilhada de 10 minutos: durante a pausa não avalia as condições;
 * fora dela, avalia e, se disparar, grava lastTriggeredAt = now.
 */
export function stepMarketSoundAlarm(
  state: MarketSoundAlarmState,
  rows: readonly MonitorRow[],
  now: number,
  cooldownMs: number = ALARM_COOLDOWN_MS,
): { state: MarketSoundAlarmState; signal: MarketSoundSignal | undefined } {
  if (state.lastTriggeredAt !== null && now - state.lastTriggeredAt < cooldownMs) {
    return { state, signal: undefined };
  }
  const signal = evaluateMarketSoundAlarm(rows);
  if (signal === undefined) return { state, signal: undefined };
  return { state: { lastTriggeredAt: now }, signal };
}

export interface MarketSoundAlarmGate {
  /** Avalia o snapshot no instante now, respeitando a pausa; devolve o sinal a tocar ou undefined. */
  check(rows: readonly MonitorRow[], now: number): MarketSoundSignal | undefined;
  /** Estado atual (para inspeção/testes). */
  getState(): MarketSoundAlarmState;
}

/** Controlador com estado da pausa de 10 minutos, compartilhada entre bullish e bearish. */
export function createMarketSoundAlarmGate(cooldownMs: number = ALARM_COOLDOWN_MS): MarketSoundAlarmGate {
  let state = createMarketSoundAlarmState();
  return {
    check(rows, now) {
      const next = stepMarketSoundAlarm(state, rows, now, cooldownMs);
      state = next.state;
      return next.signal;
    },
    getState() {
      return state;
    },
  };
}

export interface SoundAlarmBurstOptions {
  count?: number;
  intervalMs?: number;
}

/**
 * Rajada sonora: chama playOnce imediatamente (0 ms) e agenda as demais chamadas a cada intervalMs
 * (padrão: 5 toques em 0, 3, 6, 9 e 12 s). Devolve cancel(), que limpa os toques pendentes.
 */
export function scheduleSoundAlarmBurst(playOnce: () => void, options: SoundAlarmBurstOptions = {}): () => void {
  const count = options.count ?? ALARM_REPEAT_COUNT;
  const intervalMs = options.intervalMs ?? ALARM_REPEAT_INTERVAL_MS;
  const timers: ReturnType<typeof setTimeout>[] = [];
  playOnce();
  for (let i = 1; i < count; i++) {
    timers.push(setTimeout(() => playOnce(), intervalMs * i));
  }
  return () => {
    for (const t of timers) clearTimeout(t);
    timers.length = 0;
  };
}
