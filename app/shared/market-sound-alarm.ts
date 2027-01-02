// Spec 0097: alarme sonoro automático para sinais bullish e bearish.
// Spec 0141: as condições passam a ser configuráveis no modal "Configurações".
import type { MonitorRow, MonitorSnapshot } from './monitor-types';
import { supportResistanceShare } from './support-resistance-share.js';
import { marketSignalShare } from './market-signal-share.js';
import { accumulationReservoirEntries } from './accumulation-reservoir.js';
import { accumulationCounts, expectationReservoirCounts } from './accumulation-counts.js';
import { zoneChartShare } from './zone-chart-share.js';
import { btcPanoramaProbability } from './btc-panorama-probability.js';
import { marketWeather } from './market-weather.js';
import {
  defaultSoundAlarmSettings,
  type AlarmBlockSettings,
  type AlarmSide,
  type SoundAlarmSettings,
  type ThresholdSetting,
} from './app-settings.js';

/** Pausa sem verificação após qualquer acionamento: 10 minutos. */
export const ALARM_COOLDOWN_MS = 10 * 60 * 1000;
/** Quantidade de toques por acionamento. */
export const ALARM_REPEAT_COUNT = 5;
/** Intervalo entre toques: 3 segundos. */
export const ALARM_REPEAT_INTERVAL_MS = 3_000;
/** Caminhos dos áudios, relativos a static/index.html. */
export const ALARM_SOUND_PATHS = { bullish: './sounds/sinal-bullish.mp3', bearish: './sounds/sinal-bearish.mp3' } as const;

export type MarketSoundSignal = 'bullish' | 'bearish';

/** Valores exibidos na barra de status usados pelas regras. undefined = indisponível. */
export interface AlarmValues {
  bullPct: number | undefined;
  bearPct: number | undefined;
  supportPct: number | undefined;
  resistancePct: number | undefined;
  level1: number;
  level2: number;
  level4: number;
  level5: number;
  accumulationAvailable: boolean;
  above: number;
  below: number;
  expectationAvailable: boolean;
  /** Sobrecompra: quadrado laranja do modal. */
  overbought: number;
  /** Sobrevenda: quadrado azul do modal. */
  oversold: number;
  overboughtOversoldAvailable: boolean;
  probabilityUp: number | undefined;
  probabilityDown: number | undefined;
  weatherPct: number | undefined;
}

const rounded = (v: number | undefined): number | undefined => (v === undefined ? undefined : Math.round(v));

export function alarmValues(snap: Pick<MonitorSnapshot, 'rows' | 'btcPanorama'>): AlarmValues {
  const rows: readonly MonitorRow[] = snap.rows;
  const sr = supportResistanceShare(rows);
  const sig = marketSignalShare(rows);
  const levels = [0, 0, 0, 0, 0, 0];
  for (const entry of accumulationReservoirEntries(rows)) {
    if (entry.zone >= 1 && entry.zone <= 5) levels[entry.zone]++;
  }
  const a3 = accumulationCounts(rows);
  const a2 = expectationReservoirCounts(rows);
  const oo = zoneChartShare(rows);
  const prob = btcPanoramaProbability(snap.btcPanorama);
  return {
    bullPct: rounded(sig.bullPct),
    bearPct: rounded(sig.bearPct),
    supportPct: rounded(sr.supportPct),
    resistancePct: rounded(sr.resistancePct),
    level1: levels[1],
    level2: levels[2],
    level4: levels[4],
    level5: levels[5],
    accumulationAvailable: a3.available,
    above: a2.top,
    below: a2.bottom,
    expectationAvailable: a2.available,
    overbought: oo.orangeCount,
    oversold: oo.blueCount,
    overboughtOversoldAvailable: oo.total > 0,
    probabilityUp: prob.upPct,
    probabilityDown: prob.downPct,
    weatherPct: rounded(marketWeather(rows).percent),
  };
}

/** Maior ou igual ao limite; com limite 100, somente exatamente 100. */
export function meetsThreshold(value: number | undefined, min: number): boolean {
  if (value === undefined) return false;
  return min >= 100 ? value === 100 : value >= min;
}

function thresholdOk(setting: ThresholdSetting, value: number | undefined): boolean {
  return !setting.enabled || meetsThreshold(value, setting.min);
}

/** Avalia um bloco (Compra ou Venda), incluindo a diferença compartilhada. */
export function evaluateAlarmBlock(
  side: AlarmSide,
  settings: SoundAlarmSettings,
  v: AlarmValues,
): boolean {
  const block: AlarmBlockSettings = settings[side];
  const diff = settings.supportResistanceDiff;
  const enabled = [
    diff.enabled,
    block.bull.enabled,
    block.bear.enabled,
    block.support.enabled,
    block.resistance.enabled,
    block.accumulation3.enabled,
    block.accumulation2.enabled,
    block.overboughtOversold.enabled,
    block.probability.enabled,
    block.weather.enabled,
  ];
  if (!enabled.some(Boolean)) return false;

  if (diff.enabled) {
    if (v.supportPct === undefined || v.resistancePct === undefined) return false;
    const difference = side === 'buy' ? v.supportPct - v.resistancePct : v.resistancePct - v.supportPct;
    if (difference < diff.min) return false;
  }
  if (!thresholdOk(block.bull, v.bullPct)) return false;
  if (!thresholdOk(block.bear, v.bearPct)) return false;
  if (!thresholdOk(block.support, v.supportPct)) return false;
  if (!thresholdOk(block.resistance, v.resistancePct)) return false;
  if (block.accumulation3.enabled) {
    if (!v.accumulationAvailable) return false;
    const a = block.accumulation3;
    const first = a.level5VsLevel1 === 'level5>level1' ? v.level5 > v.level1 : v.level1 > v.level5;
    const second = a.level4VsLevel2 === 'level4>level2' ? v.level4 > v.level2 : v.level2 > v.level4;
    if (!first || !second) return false;
  }
  if (block.accumulation2.enabled) {
    if (!v.expectationAvailable) return false;
    const ok = block.accumulation2.aboveVsBelow === 'above>below' ? v.above > v.below : v.below > v.above;
    if (!ok) return false;
  }
  if (block.overboughtOversold.enabled) {
    if (!v.overboughtOversoldAvailable) return false;
    const c = block.overboughtOversold.criterion;
    const ok = c === 'overbought>oversold' ? v.overbought > v.oversold : v.oversold > v.overbought;
    if (!ok) return false;
  }
  if (block.probability.enabled) {
    if (!meetsThreshold(v.probabilityUp, block.probability.upMin)) return false;
    if (!meetsThreshold(v.probabilityDown, block.probability.downMin)) return false;
  }
  if (!thresholdOk(block.weather, v.weatherPct)) return false;
  return true;
}

/**
 * Avalia as regras configuradas sobre o snapshot completo. Se os dois blocos valerem, vale a compra.
 * Sem configuração, usa os padrões da spec 0141.
 */
export function evaluateMarketSoundAlarm(
  snap: Pick<MonitorSnapshot, 'rows' | 'btcPanorama'>,
  settings: SoundAlarmSettings = defaultSoundAlarmSettings(),
): MarketSoundSignal | undefined {
  const v = alarmValues(snap);
  if (evaluateAlarmBlock('buy', settings, v)) return 'bullish';
  if (evaluateAlarmBlock('sell', settings, v)) return 'bearish';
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
  snap: Pick<MonitorSnapshot, 'rows' | 'btcPanorama'>,
  now: number,
  settings: SoundAlarmSettings = defaultSoundAlarmSettings(),
  cooldownMs: number = ALARM_COOLDOWN_MS,
): { state: MarketSoundAlarmState; signal: MarketSoundSignal | undefined } {
  if (state.lastTriggeredAt !== null && now - state.lastTriggeredAt < cooldownMs) {
    return { state, signal: undefined };
  }
  const signal = evaluateMarketSoundAlarm(snap, settings);
  if (signal === undefined) return { state, signal: undefined };
  return { state: { lastTriggeredAt: now }, signal };
}

export interface MarketSoundAlarmGate {
  /** Avalia o snapshot no instante now, respeitando a pausa; devolve o sinal a tocar ou undefined. */
  check(snap: Pick<MonitorSnapshot, 'rows' | 'btcPanorama'>, now: number, settings?: SoundAlarmSettings): MarketSoundSignal | undefined;
  /** Estado atual (para inspeção/testes). */
  getState(): MarketSoundAlarmState;
}

/** Controlador com estado da pausa de 10 minutos, compartilhada entre bullish e bearish. */
export function createMarketSoundAlarmGate(cooldownMs: number = ALARM_COOLDOWN_MS): MarketSoundAlarmGate {
  let state = createMarketSoundAlarmState();
  return {
    check(snap, now, settings = defaultSoundAlarmSettings()) {
      const next = stepMarketSoundAlarm(state, snap, now, settings, cooldownMs);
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
