// Monitor de zonas em Node puro (sem tela): carga inicial de todas as paridades, alguns ciclos e um resumo no terminal.
// Uso: node dist/cli/monitor.js [--timeframe=1h] [--cycles=1] [--json=caminho] [--config=caminho]
import * as fs from 'node:fs';
import { loadConfig, resolveConfigPath } from '../config/app-config';
import { capabilitiesLookup, createSource, listExchanges } from '../sources/registry';
import { ZoneMonitor } from '../monitor/zone-monitor';
import { consoleLogger as log } from '../logging/logger';

function arg(name: string): string | undefined {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : undefined;
}

async function main(): Promise<void> {
  const config = loadConfig(resolveConfigPath(), capabilitiesLookup, listExchanges);
  const timeframe = arg('timeframe') ?? config.timeframe;
  const cycles = Number(arg('cycles') ?? '1');
  const jsonPath = arg('json');
  const monitor = new ZoneMonitor({ config: { ...config, timeframe }, source: createSource(config.exchange, { baseUrl: config.baseUrl }), logger: log });
  let last = 0;
  monitor.onChange(() => {
    const { done, total } = monitor.getSnapshot().progress;
    if (monitor.isLoading() && (done === total || done - last >= 20)) {
      last = done;
      log.info(`Progresso: ${done}/${total}`);
    }
  });
  await monitor.start();
  for (let i = 1; i <= cycles; i++) {
    await new Promise((r) => setTimeout(r, config.pollIntervalSeconds * 1000 + 500));
  }
  const snap = monitor.getSnapshot();
  monitor.stop();
  const pad = (s: string, n: number) => s.padEnd(n);
  console.log(`\n${pad('PARIDADE', 16)}${pad('VAR. DIA', 10)}${pad('VS BTC', 11)}${pad('ZONA', 6)}${pad('EXTREMO', 9)}${pad('DESDE', 8)}CAMINHO`);
  for (const r of snap.rows) {
    if (r.status !== 'ok') {
      console.log(`${pad(r.symbol, 16)}${r.status}${r.message ? ` (${r.message})` : ''}`);
      continue;
    }
    const chg = r.dailyChangePct === undefined ? '—' : `${r.dailyChangePct > 0 ? '+' : ''}${r.dailyChangePct.toFixed(2)}%`;
    const vsBtc = r.btcChangePct === undefined
      ? '—'
      : `${r.btcChangePct > 0 ? '+' : ''}${r.btcChangePct.toFixed(2)}%${r.btcChangeSource === 'synthetic' ? '*' : ''}`;
    console.log(
      `${pad(r.symbol, 16)}${pad(chg, 10)}${pad(vsBtc, 11)}${pad('Z' + r.zone, 6)}${pad(r.lastExtreme === 'top' ? '▲ topo' : '▼ fundo', 9)}${pad(r.sinceExtremePct!.toFixed(1) + '%', 8)}${r.path!.map((z) => 'Z' + z).join(' ')}`,
    );
  }
  console.log('\n* variação vs BTC calculada a partir de XXXUSDT/BTCUSDT (sem par XXXBTC em negociação na exchange).');
  if (jsonPath) fs.writeFileSync(jsonPath, JSON.stringify(snap, null, 2));
  process.exit(0);
}

main().catch((err) => {
  log.error(String(err));
  process.exit(1);
});
