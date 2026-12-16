import type { MonitorRow } from './monitor-types';

/** Situação do tempo do mercado: 1 a 5; 0 = sem base (calculando). */
export type WeatherLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface MarketWeather {
  level: WeatherLevel;
  /** Nome da situação; vazio quando level = 0. */
  label: string;
  /** Paridades com variação do dia positiva (verdes na coluna). */
  positive: number;
  /** Paridades ok com variação do dia numérica válida. */
  total: number;
  /** positive / total * 100; undefined quando total = 0. */
  percent: number | undefined;
}

export const WEATHER_LABELS: Readonly<Record<Exclude<WeatherLevel, 0>, string>> = {
  1: 'Sol radiante sem nuvens',
  2: 'Sol com nuvens brancas',
  3: 'Só nuvens brancas, sem sol',
  4: 'Nuvens carregadas com alguns pingos de chuva',
  5: 'Nuvens carregadas, chuva com raios',
};

/** Nível pelo percentual de positivas: > 80 → 1; > 60 → 2; > 40 → 3; > 20 → 4; senão 5. */
export function weatherLevel(percent: number): Exclude<WeatherLevel, 0> {
  if (percent > 80) return 1;
  if (percent > 60) return 2;
  if (percent > 40) return 3;
  if (percent > 20) return 4;
  return 5;
}

/**
 * Tempo do mercado a partir de todas as linhas do snapshot (sem considerar filtros).
 * Base: linhas ok com dailyChangePct finito. Verde = dailyChangePct > 0, o mesmo critério da coluna.
 */
export function marketWeather(rows: readonly MonitorRow[]): MarketWeather {
  let positive = 0;
  let total = 0;
  for (const row of rows) {
    if (row.status !== 'ok') continue;
    const v = row.dailyChangePct;
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    total++;
    if (v > 0) positive++;
  }
  if (total === 0) return { level: 0, label: '', positive: 0, total: 0, percent: undefined };
  const percent = (positive / total) * 100;
  const level = weatherLevel(percent);
  return { level, label: WEATHER_LABELS[level], positive, total, percent };
}

/** Texto da dica do ícone, ex.: "Sol radiante sem nuvens · 85% positivas (115 de 136)". */
export function weatherTooltip(w: MarketWeather): string {
  if (w.level === 0 || w.percent === undefined) return 'Calculando…';
  return w.label + ' · ' + Math.round(w.percent) + '% positivas (' + w.positive + ' de ' + w.total + ')';
}
