import { ConfigError, loadConfig, resolveConfigPath } from '../config/app-config';
import { Extractor } from '../extraction/extractor';
import { capabilitiesLookup, createSource, listExchanges } from '../sources/registry';
import { consoleLogger, Logger } from '../logging/logger';

export interface BootstrapResult {
  extractor?: Extractor;
  /** Código de saída sugerido quando a extração não pôde iniciar. */
  exitCode: number;
}

/** Carrega a configuração, cria o adaptador e inicia a extração. Em caso de configuração inválida, não extrai nada. */
export async function bootstrap(logger: Logger = consoleLogger, configPath = resolveConfigPath()): Promise<BootstrapResult> {
  let config;
  try {
    config = loadConfig(configPath, capabilitiesLookup, listExchanges);
  } catch (err) {
    if (err instanceof ConfigError) {
      logger.error(`${err.message}\nA extração não foi iniciada. Corrija o arquivo ${configPath}.`);
      return { exitCode: 1 };
    }
    throw err;
  }
  logger.info(`Configuração carregada de ${configPath}: ${JSON.stringify(config)}`);
  const source = createSource(config.exchange, { baseUrl: config.baseUrl });
  const extractor = new Extractor({ config, source, logger });
  await extractor.start();
  return { extractor, exitCode: 0 };
}
