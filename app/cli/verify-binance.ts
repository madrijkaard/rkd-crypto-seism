// Verificação manual contra a API real da Binance: carga inicial + alguns ciclos de atualização.
// Uso: node dist/cli/verify-binance.js [--cycles=3] [--interval=10] [--config=caminho]
import { loadConfig, resolveConfigPath } from '../config/app-config';
import { capabilitiesLookup, createSource, listExchanges } from '../sources/registry';
import { Extractor } from '../extraction/extractor';
import { consoleLogger as log } from '../logging/logger';

function numArg(name: string, def: number): number {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split('=')[1]) : def;
}

async function main(): Promise<void> {
  const config = loadConfig(resolveConfigPath(), capabilitiesLookup, listExchanges);
  const source = createSource(config.exchange, { baseUrl: config.baseUrl });
  const cycles = numArg('cycles', 3);
  const interval = numArg('interval', config.pollIntervalSeconds);

  // 1) chamada direta ao adaptador
  const direct = await source.fetchLatest(config.symbol, config.timeframe, 3);
  log.info(`Adaptador Binance devolveu ${direct.length} candles: ${JSON.stringify(direct)}`);

  // 2) carga inicial + ciclos, com o intervalo pedido
  const extractor = new Extractor({ config: { ...config, pollIntervalSeconds: interval }, source, logger: log });
  await extractor.start();
  log.info(`Status após carga inicial: ${JSON.stringify(extractor.getStatus())}; janela=${extractor.window.size}`);
  for (let i = 1; i <= cycles; i++) {
    await new Promise((r) => setTimeout(r, interval * 1000 + 500));
    log.info(`Após ciclo ${i}: status=${JSON.stringify(extractor.getStatus())} janela=${extractor.window.size} atual=${JSON.stringify(extractor.window.current())}`);
  }
  const list = extractor.window.list();
  const sorted = list.every((c, i) => i === 0 || c.openTime > list[i - 1].openTime);
  log.info(`Verificação final: ${list.length} candles, ordenados e únicos=${sorted}, abertos=${list.filter((c) => !c.isClosed).length}`);
  extractor.stop();
}

main().catch((err) => {
  log.error(String(err));
  process.exit(1);
});
