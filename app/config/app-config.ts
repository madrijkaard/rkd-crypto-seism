import * as fs from 'node:fs';
import * as path from 'node:path';

/** Configuração validada e tipada da aplicação. */
export interface AppConfig {
  exchange: string;
  timeframe: string;
  candleCount: number;
  symbol: string;
  pollIntervalSeconds: number;
  /** Opcional. URL base da API da exchange (padrão do adaptador quando ausente). */
  baseUrl?: string;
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

  // symbol
  let symbol: string | undefined;
  if (obj.symbol === undefined) {
    issues.push({ field: 'symbol', reason: 'campo obrigatório ausente' });
  } else if (typeof obj.symbol !== 'string' || obj.symbol.trim() === '') {
    issues.push({ field: 'symbol', reason: 'precisa ser um texto não vazio (ex.: "BTCUSDT")' });
  } else {
    symbol = obj.symbol.trim().toUpperCase();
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

  // baseUrl (opcional)
  let baseUrl: string | undefined;
  if (obj.baseUrl !== undefined) {
    if (typeof obj.baseUrl !== 'string' || !/^https?:\/\/\S+$/i.test(obj.baseUrl.trim())) {
      issues.push({ field: 'baseUrl', reason: 'quando informado, precisa ser uma URL http(s)' });
    } else {
      baseUrl = obj.baseUrl.trim().replace(/\/+$/, '');
    }
  }

  if (issues.length > 0) {
    const lines = issues.map((i) => `- ${i.field}: ${i.reason}`);
    throw new ConfigError(`Configuração inválida:\n${lines.join('\n')}`, issues);
  }

  const config: AppConfig = {
    exchange: exchange!,
    timeframe: timeframe!,
    candleCount: candleCount!,
    symbol: symbol!,
    pollIntervalSeconds: pollIntervalSeconds!,
  };
  if (baseUrl) config.baseUrl = baseUrl;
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
