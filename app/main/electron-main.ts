import { app } from 'electron';
import { bootstrap } from './bootstrap';
import type { Extractor } from '../extraction/extractor';
import { consoleLogger as log } from '../logging/logger';

let extractor: Extractor | undefined;

app.whenReady().then(async () => {
  // Nesta etapa não há tela de gráfico: a extração roda no processo principal e registra no log.
  const result = await bootstrap(log);
  extractor = result.extractor;
  if (!extractor) app.exit(result.exitCode);
});

app.on('window-all-closed', () => {
  // Sem janelas; o app continua rodando até ser encerrado explicitamente.
});

app.on('before-quit', () => {
  extractor?.stop();
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    log.info(`Sinal ${sig} recebido.`);
    app.quit();
  });
}
