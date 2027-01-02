// Spec 0141: configurações de tema e do alerta sonoro, compartilhadas entre o processo principal e a tela.

export const THEME_IDS = ['dark-default', 'dark-graphite', 'dark-deep-blue'] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export const THEME_LABELS: Record<ThemeId, string> = {
  'dark-default': 'Dark padrão',
  'dark-graphite': 'Dark grafite',
  'dark-deep-blue': 'Dark azul profundo',
};
/** Cor de fundo da janela de cada tema, igual à variável --bg. */
export const THEME_BACKGROUNDS: Record<ThemeId, string> = {
  'dark-default': '#131722',
  'dark-graphite': '#121212',
  'dark-deep-blue': '#0b1220',
};

export type AlarmSide = 'buy' | 'sell';
export type Level5VsLevel1 = 'level5>level1' | 'level1>level5';
export type Level4VsLevel2 = 'level4>level2' | 'level2>level4';
export type AboveVsBelow = 'above>below' | 'below>above';
export type OverboughtVsOversold = 'overbought>oversold' | 'oversold>overbought';

export interface ThresholdSetting {
  enabled: boolean;
  /** Limite de 1 a 100. */
  min: number;
}
export interface Accumulation3Setting {
  enabled: boolean;
  level5VsLevel1: Level5VsLevel1;
  level4VsLevel2: Level4VsLevel2;
}
export interface Accumulation2Setting {
  enabled: boolean;
  aboveVsBelow: AboveVsBelow;
}
export interface OverboughtOversoldSetting {
  enabled: boolean;
  criterion: OverboughtVsOversold;
}
/** Spec 0145: limites possíveis da Probabilidade de Alta ou Baixa. */
export const PROBABILITY_THRESHOLDS: readonly number[] = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];

export interface ProbabilitySetting {
  enabled: boolean;
  /** Limites de 10 a 80, de 5 em 5. A condição é sempre maior ou igual. */
  upMin: number;
  downMin: number;
}
export interface AlarmBlockSettings {
  bull: ThresholdSetting;
  bear: ThresholdSetting;
  accumulation3: Accumulation3Setting;
  accumulation2: Accumulation2Setting;
  overboughtOversold: OverboughtOversoldSetting;
  probability: ProbabilitySetting;
  weather: ThresholdSetting;
}
export interface SoundAlarmSettings {
  /** Diferença Suporte × Resistência, usada pelos dois alarmes. */
  supportResistanceDiff: ThresholdSetting;
  buy: AlarmBlockSettings;
  sell: AlarmBlockSettings;
}
export interface AppSettings {
  theme: ThemeId;
  soundAlarm: SoundAlarmSettings;
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value);
}

/** Inteiro de 1 a 100. */
export function isValidThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
}

export function defaultAlarmBlock(side: AlarmSide): AlarmBlockSettings {
  return {
    bull: { enabled: false, min: 1 },
    bear: { enabled: false, min: 1 },
    accumulation3: side === 'buy'
      ? { enabled: true, level5VsLevel1: 'level5>level1', level4VsLevel2: 'level4>level2' }
      : { enabled: true, level5VsLevel1: 'level1>level5', level4VsLevel2: 'level2>level4' },
    accumulation2: { enabled: false, aboveVsBelow: side === 'buy' ? 'above>below' : 'below>above' },
    overboughtOversold: { enabled: false, criterion: side === 'buy' ? 'overbought>oversold' : 'oversold>overbought' },
    probability: { enabled: false, upMin: 10, downMin: 10 },
    weather: { enabled: false, min: 1 },
  };
}

export function defaultSoundAlarmSettings(): SoundAlarmSettings {
  return {
    supportResistanceDiff: { enabled: true, min: 25 },
    buy: defaultAlarmBlock('buy'),
    sell: defaultAlarmBlock('sell'),
  };
}

export function defaultAppSettings(): AppSettings {
  return { theme: 'dark-default', soundAlarm: defaultSoundAlarmSettings() };
}

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

function pick<T>(value: unknown, valid: (v: unknown) => v is T, fallback: T, field: string, issues: string[]): T {
  if (value === undefined) return fallback;
  if (valid(value)) return value;
  issues.push(field + ': valor inválido, usado o padrão');
  return fallback;
}

const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
const oneOf = <T extends string>(options: readonly T[]) => (v: unknown): v is T => typeof v === 'string' && (options as readonly string[]).includes(v);

function normalizeThreshold(raw: unknown, fallback: ThresholdSetting, field: string, issues: string[]): ThresholdSetting {
  if (raw === undefined) return { ...fallback };
  if (!isObject(raw)) {
    issues.push(field + ': precisa ser um objeto, usado o padrão');
    return { ...fallback };
  }
  return {
    enabled: pick(raw.enabled, isBoolean, fallback.enabled, field + '.enabled', issues),
    min: pick(raw.min, isValidThreshold, fallback.min, field + '.min', issues),
  };
}

/** Spec 0145: arredonda para cima os limites antigos de 1 a 100, até no máximo 80. */
export function normalizeProbabilityThreshold(value: unknown, field: string, issues: string[]): number {
  const previous = pick(value, isValidThreshold, 10, field, issues);
  return PROBABILITY_THRESHOLDS.find((n) => n >= previous) ?? 80;
}

// Spec 0142: as chaves antigas support e resistance de cada bloco são ignoradas.
function normalizeBlock(raw: unknown, side: AlarmSide, issues: string[]): AlarmBlockSettings {
  const d = defaultAlarmBlock(side);
  if (raw === undefined) return d;
  const field = 'soundAlarm.' + side;
  if (!isObject(raw)) {
    issues.push(field + ': precisa ser um objeto, usado o padrão');
    return d;
  }
  const a3 = isObject(raw.accumulation3) ? raw.accumulation3 : undefined;
  if (raw.accumulation3 !== undefined && !a3) issues.push(field + '.accumulation3: precisa ser um objeto, usado o padrão');
  const a2 = isObject(raw.accumulation2) ? raw.accumulation2 : undefined;
  if (raw.accumulation2 !== undefined && !a2) issues.push(field + '.accumulation2: precisa ser um objeto, usado o padrão');
  const oo = isObject(raw.overboughtOversold) ? raw.overboughtOversold : undefined;
  if (raw.overboughtOversold !== undefined && !oo) issues.push(field + '.overboughtOversold: precisa ser um objeto, usado o padrão');
  const pr = isObject(raw.probability) ? raw.probability : undefined;
  if (raw.probability !== undefined && !pr) issues.push(field + '.probability: precisa ser um objeto, usado o padrão');
  return {
    bull: normalizeThreshold(raw.bull, d.bull, field + '.bull', issues),
    bear: normalizeThreshold(raw.bear, d.bear, field + '.bear', issues),
    accumulation3: {
      enabled: pick(a3?.enabled, isBoolean, d.accumulation3.enabled, field + '.accumulation3.enabled', issues),
      level5VsLevel1: pick(a3?.level5VsLevel1, oneOf<Level5VsLevel1>(['level5>level1', 'level1>level5']), d.accumulation3.level5VsLevel1, field + '.accumulation3.level5VsLevel1', issues),
      level4VsLevel2: pick(a3?.level4VsLevel2, oneOf<Level4VsLevel2>(['level4>level2', 'level2>level4']), d.accumulation3.level4VsLevel2, field + '.accumulation3.level4VsLevel2', issues),
    },
    accumulation2: {
      enabled: pick(a2?.enabled, isBoolean, d.accumulation2.enabled, field + '.accumulation2.enabled', issues),
      aboveVsBelow: pick(a2?.aboveVsBelow, oneOf<AboveVsBelow>(['above>below', 'below>above']), d.accumulation2.aboveVsBelow, field + '.accumulation2.aboveVsBelow', issues),
    },
    overboughtOversold: {
      enabled: pick(oo?.enabled, isBoolean, d.overboughtOversold.enabled, field + '.overboughtOversold.enabled', issues),
      criterion: pick(oo?.criterion, oneOf<OverboughtVsOversold>(['overbought>oversold', 'oversold>overbought']), d.overboughtOversold.criterion, field + '.overboughtOversold.criterion', issues),
    },
    probability: {
      enabled: pick(pr?.enabled, isBoolean, d.probability.enabled, field + '.probability.enabled', issues),
      upMin: normalizeProbabilityThreshold(pr?.upMin, field + '.probability.upMin', issues),
      downMin: normalizeProbabilityThreshold(pr?.downMin, field + '.probability.downMin', issues),
    },
    weather: normalizeThreshold(raw.weather, d.weather, field + '.weather', issues),
  };
}

/** Lê theme e soundAlarm do JSON de configuração; campos ausentes ou inválidos usam o padrão. */
export function normalizeAppSettings(raw: unknown): { settings: AppSettings; issues: string[] } {
  const issues: string[] = [];
  const obj = isObject(raw) ? raw : {};
  const theme = pick(obj.theme, isThemeId, 'dark-default', 'theme', issues);
  const alarm = defaultSoundAlarmSettings();
  if (obj.soundAlarm !== undefined && !isObject(obj.soundAlarm)) {
    issues.push('soundAlarm: precisa ser um objeto, usado o padrão');
  } else if (isObject(obj.soundAlarm)) {
    alarm.supportResistanceDiff = normalizeThreshold(obj.soundAlarm.supportResistanceDiff, alarm.supportResistanceDiff, 'soundAlarm.supportResistanceDiff', issues);
    alarm.buy = normalizeBlock(obj.soundAlarm.buy, 'buy', issues);
    alarm.sell = normalizeBlock(obj.soundAlarm.sell, 'sell', issues);
  }
  return { settings: { theme, soundAlarm: alarm }, issues };
}

/** Validação estrita do que a tela envia para salvar: devolve undefined se algo for inválido. */
export function validateAppSettings(raw: unknown): AppSettings | undefined {
  const { settings, issues } = normalizeAppSettings(raw);
  if (!isObject(raw) || raw.theme === undefined || raw.soundAlarm === undefined || issues.length > 0) return undefined;
  const alarm = raw.soundAlarm;
  if (!isObject(alarm) || alarm.supportResistanceDiff === undefined || alarm.buy === undefined || alarm.sell === undefined) return undefined;
  return settings;
}

export function cloneAppSettings(s: AppSettings): AppSettings {
  return JSON.parse(JSON.stringify(s)) as AppSettings;
}
