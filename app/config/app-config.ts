import * as fs from 'node:fs';
import * as path from 'node:path';

/** Configuração validada e tipada da aplicação. */
export interface AppConfig {
  exchange: string;
  /** Tempo gráfico padrão (selecionado ao abrir o app). */
  timeframe: string;
  /** Tempos gráficos selecionáveis na tela (sempre contém timeframe). */
  timeframes: string[];
  candleCount: number;
  /** Paridades monitoradas, normalizadas e sem repetição. */
  symbols: string[];
  /** Primeira paridade de symbols; usada pela extração de paridade única (CLI headless). */
  symbol: string;
  pollIntervalSeconds: number;
  /** Fuso que define o "dia atual" da variação diária (formato da Binance: "0", "-3", "+05:30"). Padrão "0" (UTC). */
  dailyChangeTimeZone: string;
  /** Máximo de requisições simultâneas à exchange. Padrão 10. */
  maxConcurrentRequests: number;
  /** Opcional. URL base da API da exchange (padrão do adaptador quando ausente). */
  baseUrl?: string;
  /** Opcional. Ajustes da ordenação por marketcap (CoinMarketCap). */
  marketCap?: MarketCapConfig;
}

export interface MarketCapConfig {
  /** IDs da CoinMarketCap fixados por símbolo (ex.: { "UNI": 7083 }); têm prioridade sobre o menor cmcRank. */
  cmcIds?: Record<string, number>;
}

/** Capacidades da exchange escolhida, usadas na validação. */
export interface ExchangeCapabilities {
  supportedTimeframes(): readonly string[];
  maxCandlesPerRequest(): number;
}

export type CapabilitiesLookup = (exchange: string) => ExchangeCapabilities | undefined;
export type SupportedExchangesLookup = () => readonly string[];

export interface ConfigIssue {
  field: string;
  reason: string;
}

export class ConfigError extends Error {
  readonly issues: ConfigIssue[];
  constructor(message: string, issues: ConfigIssue[]) {
    super(message);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

export const DEFAULT_CONFIG_PATH = path.resolve(__dirname, '..', '..', 'config', 'app.config.json');
export const DEFAULT_DAILY_CHANGE_TIME_ZONE = '0';
export const DEFAULT_MAX_CONCURRENT_REQUESTS = 10;
export const MAX_CONCURRENT_REQUESTS_LIMIT = 20;

/** Valida o fuso no formato aceito pela Binance: horas ou horas:minutos, de -12:00 a +14:00. */
export function isValidTimeZone(tz: string): boolean {
  const m = /^([+-]?)(\d{1,2})(?::(\d{2}))?$/.exec(tz);
  if (!m) return false;
  const minutes = Number(m[3] ?? '0');
  if (minutes >= 60) return false;
  const total = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + minutes);
  return total >= -12 * 60 && total <= 14 * 60;
}

/** Normaliza uma paridade: remove espaços das pontas e passa para maiúsculas (caracteres não ASCII ficam como estão). */
export function normalizeSymbol(s: string): string {
  return s.trim().toUpperCase();
}

/** Valida um objeto bruto e devolve o AppConfig normalizado, ou lança ConfigError com todos os problemas. */
export function validateConfig(
  raw: unknown,
  getCapabilities: CapabilitiesLookup,
  listExchanges: SupportedExchangesLookup,
): AppConfig {
  const issues: ConfigIssue[] = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ConfigError('Configuração inválida: o conteúdo precisa ser um objeto JSON.', [
      { field: '(raiz)', reason: 'precisa ser um objeto JSON' },
    ]);
  }
  const obj = raw as Record<string, unknown>;

  // exchange
  let exchange: string | undefined;
  let caps: ExchangeCapabilities | undefined;
  if (obj.exchange === undefined) {
    issues.push({ field: 'exchange', reason: 'campo obrigatório ausente' });
  } else if (typeof obj.exchange !== 'string' || obj.exchange.trim() === '') {
    issues.push({ field: 'exchange', reason: 'precisa ser um texto não vazio' });
  } else {
    exchange = obj.exchange.trim().toLowerCase();
    caps = getCapabilities(exchange);
    if (!caps) {
      issues.push({
        field: 'exchange',
        reason: `exchange "${exchange}" não tem adaptador registrado (disponíveis: ${listExchanges().join(', ')})`,
      });
    }
  }

  // timeframe
  let timeframe: string | undefined;
  if (obj.timeframe === undefined) {
    issues.push({ field: 'timeframe', reason: 'campo obrigatório ausente' });
  } else if (typeof obj.timeframe !== 'string' || obj.timeframe.trim() === '') {
    issues.push({ field: 'timeframe', reason: 'precisa ser um texto não vazio (ex.: "15m")' });
  } else {
    timeframe = obj.timeframe.trim();
    if (caps && !caps.supportedTimeframes().includes(timeframe)) {
      issues.push({
        field: 'timeframe',
        reason: `"${timeframe}" não é aceito pela exchange ${exchange} (aceitos: ${caps.supportedTimeframes().join(', ')})`,
      });
      timeframe = undefined;
    }
  }

  // timeframes (opcional; padrão = [timeframe])
  let timeframes: string[] | undefined;
  if (obj.timeframes === undefined) {
    if (timeframe) timeframes = [timeframe];
  } else if (!Array.isArray(obj.timeframes) || obj.timeframes.length === 0 || obj.timeframes.some((t) => typeof t !== 'string' || t.trim() === '')) {
    issues.push({ field: 'timeframes', reason: 'precisa ser uma lista não vazia de textos (ex.: ["15m", "30m", "1h", "4h"])' });
  } else {
    const list = (obj.timeframes as string[]).map((t) => t.trim());
    const bad = caps ? list.filter((t) => !caps!.supportedTimeframes().includes(t)) : [];
    const dup = list.filter((t, i) => list.indexOf(t) !== i);
    if (bad.length > 0) {
      issues.push({ field: 'timeframes', reason: `não aceitos pela exchange ${exchange}: ${bad.join(', ')}` });
    } else if (dup.length > 0) {
      issues.push({ field: 'timeframes', reason: `itens repetidos: ${[...new Set(dup)].join(', ')}` });
    } else if (timeframe && !list.includes(timeframe)) {
      issues.push({ field: 'timeframes', reason: `precisa conter o timeframe padrão "${timeframe}"` });
    } else {
      timeframes = list;
    }
  }

  // candleCount
  let candleCount: number | undefined;
  if (obj.candleCount === undefined) {
    issues.push({ field: 'candleCount', reason: 'campo obrigatório ausente' });
  } else if (typeof obj.candleCount !== 'number' || !Number.isInteger(obj.candleCount) || obj.candleCount <= 0) {
    issues.push({ field: 'candleCount', reason: `precisa ser um inteiro maior que zero (recebido: ${JSON.stringify(obj.candleCount)})` });
  } else if (caps && obj.candleCount > caps.maxCandlesPerRequest()) {
    issues.push({
      field: 'candleCount',
      reason: `${obj.candleCount} passa do limite da exchange ${exchange} (${caps.maxCandlesPerRequest()} por requisição)`,
    });
  } else {
    candleCount = obj.candleCount;
  }

  // symbols (ou symbol, por compatibilidade)
  let symbols: string[] | undefined;
  if (obj.symbols !== undefined) {
    if (!Array.isArray(obj.symbols) || obj.symbols.length === 0) {
      issues.push({ field: 'symbols', reason: 'precisa ser uma lista não vazia de paridades (ex.: ["BTCUSDT", "ETHUSDT"])' });
    } else {
      const invalid = obj.symbols.filter((s) => typeof s !== 'string' || s.trim() === '' || /\s/.test(s.trim()));
      if (invalid.length > 0) {
        issues.push({ field: 'symbols', reason: `itens inválidos (precisam ser textos não vazios e sem espaços): ${invalid.map((s) => JSON.stringify(s)).join(', ')}` });
      } else {
        const list = (obj.symbols as string[]).map(normalizeSymbol);
        const dup = [...new Set(list.filter((s, i) => list.indexOf(s) !== i))];
        if (dup.length > 0) {
          issues.push({ field: 'symbols', reason: `paridades repetidas: ${dup.join(', ')}` });
        } else {
          symbols = list;
        }
      }
    }
  } else if (obj.symbol !== undefined) {
    if (typeof obj.symbol !== 'string' || obj.symbol.trim() === '') {
      issues.push({ field: 'symbol', reason: 'precisa ser um texto não vazio (ex.: "BTCUSDT")' });
    } else {
      symbols = [normalizeSymbol(obj.symbol)];
    }
  } else {
    issues.push({ field: 'symbols', reason: 'campo obrigatório ausente (lista de paridades; "symbol" com uma paridade também é aceito)' });
  }

  // pollIntervalSeconds
  let pollIntervalSeconds: number | undefined;
  if (obj.pollIntervalSeconds === undefined) {
    issues.push({ field: 'pollIntervalSeconds', reason: 'campo obrigatório ausente' });
  } else if (
    typeof obj.pollIntervalSeconds !== 'number' ||
    !Number.isInteger(obj.pollIntervalSeconds) ||
    obj.pollIntervalSeconds < 1
  ) {
    issues.push({
      field: 'pollIntervalSeconds',
      reason: `precisa ser um inteiro maior ou igual a 1 (recebido: ${JSON.stringify(obj.pollIntervalSeconds)})`,
    });
  } else {
    pollIntervalSeconds = obj.pollIntervalSeconds;
  }

  // dailyChangeTimeZone (opcional)
  let dailyChangeTimeZone = DEFAULT_DAILY_CHANGE_TIME_ZONE;
  if (obj.dailyChangeTimeZone !== undefined) {
    if (typeof obj.dailyChangeTimeZone !== 'string' || !isValidTimeZone(obj.dailyChangeTimeZone.trim())) {
      issues.push({ field: 'dailyChangeTimeZone', reason: 'precisa ser horas ou horas:minutos entre -12:00 e +14:00 (ex.: "0", "-3", "+05:30")' });
    } else {
      dailyChangeTimeZone = obj.dailyChangeTimeZone.trim();
    }
  }

  // maxConcurrentRequests (opcional)
  let maxConcurrentRequests = DEFAULT_MAX_CONCURRENT_REQUESTS;
  if (obj.maxConcurrentRequests !== undefined) {
    const n = obj.maxConcurrentRequests;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_CONCURRENT_REQUESTS_LIMIT) {
      issues.push({ field: 'maxConcurrentRequests', reason: `precisa ser um inteiro entre 1 e ${MAX_CONCURRENT_REQUESTS_LIMIT}` });
    } else {
      maxConcurrentRequests = n;
    }
  }

  // baseUrl (opcional)
  let baseUrl: string | undefined;
  if (obj.baseUrl !== undefined) {
    if (typeof obj.baseUrl !== 'string' || !/^https?:\/\/\S+$/i.test(obj.baseUrl.trim())) {
      issues.push({ field: 'baseUrl', reason: 'quando informado, precisa ser uma URL http(s)' });
    } else {
      baseUrl = obj.baseUrl.trim().replace(/\/+$/, '');
    }
  }

  // marketCap (opcional): { cmcIds?: { "SÍMBOLO": id } }
  let marketCap: MarketCapConfig | undefined;
  if (obj.marketCap !== undefined) {
    const mc = obj.marketCap;
    if (mc === null || typeof mc !== 'object' || Array.isArray(mc)) {
      issues.push({ field: 'marketCap', reason: 'quando informado, precisa ser um objeto (ex.: { "cmcIds": { "UNI": 7083 } })' });
    } else {
      marketCap = {};
      const ids = (mc as Record<string, unknown>).cmcIds;
      if (ids !== undefined) {
        if (ids === null || typeof ids !== 'object' || Array.isArray(ids)) {
          issues.push({ field: 'marketCap.cmcIds', reason: 'precisa ser um objeto { "SÍMBOLO": id } (ex.: { "UNI": 7083 })' });
        } else {
          const cmcIds: Record<string, number> = {};
          for (const [k, id] of Object.entries(ids)) {
            const key = normalizeSymbol(k);
            if (key === '') {
              issues.push({ field: 'marketCap.cmcIds', reason: 'símbolo vazio não é aceito' });
            } else if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
              issues.push({ field: `marketCap.cmcIds.${k}`, reason: `precisa ser um inteiro maior que zero (recebido: ${JSON.stringify(id)})` });
            } else if (key in cmcIds) {
              issues.push({ field: 'marketCap.cmcIds', reason: `símbolo repetido: ${key}` });
            } else {
              cmcIds[key] = id;
            }
          }
          marketCap.cmcIds = cmcIds;
        }
      }
    }
  }

  if (issues.length > 0) {
    const lines = issues.map((i) => `- ${i.field}: ${i.reason}`);
    throw new ConfigError(`Configuração inválida:\n${lines.join('\n')}`, issues);
  }

  const config: AppConfig = {
    exchange: exchange!,
    timeframe: timeframe!,
    timeframes: timeframes!,
    candleCount: candleCount!,
    symbols: symbols!,
    symbol: symbols![0],
    pollIntervalSeconds: pollIntervalSeconds!,
    dailyChangeTimeZone,
    maxConcurrentRequests,
  };
  if (baseUrl) config.baseUrl = baseUrl;
  if (marketCap) config.marketCap = marketCap;
  return config;
}

/** Lê o arquivo JSON de configuração e valida. Lança ConfigError em qualquer problema. */
export function loadConfig(
  filePath: string,
  getCapabilities: CapabilitiesLookup,
  listExchanges: SupportedExchangesLookup,
): AppConfig {
  let text: string;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    const reason = (err as NodeJS.ErrnoException).code === 'ENOENT' ? 'arquivo não encontrado' : (err as Error).message;
    throw new ConfigError(`Configuração inválida:\n- arquivo: ${reason} (${filePath})`, [{ field: 'arquivo', reason }]);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    const reason = `JSON malformado: ${(err as Error).message}`;
    throw new ConfigError(`Configuração inválida:\n- arquivo: ${reason} (${filePath})`, [{ field: 'arquivo', reason }]);
  }
  return validateConfig(raw, getCapabilities, listExchanges);
}

/** Caminho do arquivo de configuração: argumento --config=<caminho>, variável APP_CONFIG_PATH ou o padrão config/app.config.json. */
export function resolveConfigPath(argv: readonly string[] = process.argv, env: NodeJS.ProcessEnv = process.env): string {
  const arg = argv.find((a) => a.startsWith('--config='));
  if (arg) return path.resolve(arg.slice('--config='.length));
  if (env.APP_CONFIG_PATH) return path.resolve(env.APP_CONFIG_PATH);
  return DEFAULT_CONFIG_PATH;
}
