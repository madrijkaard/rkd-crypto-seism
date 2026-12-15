// Executa a mesma extração do processo principal do Electron, em Node puro (útil para ambientes sem interface gráfica).
import { bootstrap } from '../main/bootstrap';
import { consoleLogger as log } from '../logging/logger';

async function main(): Promise<void> {
  const { extractor, exitCode } = await bootstrap(log);
  if (!extractor) {
    process.exit(exitCode);
  }
  const shutdown = (sig: string) => {
    log.info(`Sinal ${sig} recebido.`);
    extractor.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void main();
