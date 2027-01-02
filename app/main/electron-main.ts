import { app, BrowserWindow, ipcMain, net, protocol } from 'electron';
import { pathToFileURL } from 'node:url';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigError, loadConfig, resolveConfigPath } from '../config/app-config';
import { capabilitiesLookup, createSource, listExchanges } from '../sources/registry';
import { ZoneMonitor } from '../monitor/zone-monitor';
import { IPC } from '../shared/bridge-types';
import { readAppSettings, saveAppSettings } from '../config/app-settings-store';
import { THEME_BACKGROUNDS, isThemeId, type ThemeId } from '../shared/app-settings';
import { consoleLogger as log } from '../logging/logger';
import { loadMarketData } from '../marketcap/coinmarketcap';

let monitor: ZoneMonitor | undefined;

/**
 * Protocolo próprio para servir a tela: módulos ES não carregam via file:// (origem nula / CORS).
 * Só serve arquivos de static/ e dist/web/ da raiz do projeto.
 */
const APP_SCHEME = 'seism';
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
/** Ícone da janela: assets/icon.png na raiz do projeto (compilado em dist/main). */
const WINDOW_ICON = path.join(PROJECT_ROOT, 'assets', 'icon.png');
const SERVED_DIRS = [path.join(PROJECT_ROOT, 'static'), path.join(PROJECT_ROOT, 'dist', 'web')];
protocol.registerSchemesAsPrivileged([{ scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
// Spec 0097: permite que o alarme sonoro toque sem gesto prévio do usuário na janela.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function registerAppProtocol(): void {
  protocol.handle(APP_SCHEME, (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(PROJECT_ROOT, decodeURIComponent(pathname)));
    if (!SERVED_DIRS.some((d) => file.startsWith(d + path.sep))) return new Response('não encontrado', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}
let win: BrowserWindow | undefined;

/** Intervalo mínimo entre envios de snapshot para a tela durante a carga (ms). */
const PUSH_THROTTLE_MS = 150;

function createWindow(startupTheme: ThemeId = 'dark-default'): BrowserWindow {
  const w = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 900,
    minHeight: 500,
    backgroundColor: THEME_BACKGROUNDS[startupTheme],
    title: 'Crypto Seism',
    ...(fs.existsSync(WINDOW_ICON) ? { icon: WINDOW_ICON } : {}),
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenuBarVisibility(false);
  // Erros da tela e da preload vão para o log do terminal.
  w.webContents.on('console-message', (event) => {
    const e = event as unknown as { level: string | number; message: string; lineNumber?: number; sourceId?: string };
    if (e.level === 'error' || e.level === 3 || e.level === 'warning' || e.level === 2) {
      log.warn(`[tela] ${e.message} (${e.sourceId ?? ''}:${e.lineNumber ?? ''})`);
    }
  });
  w.webContents.on('preload-error', (_e, preloadPath, error) => log.error(`[preload] ${preloadPath}: ${String(error)}`));
  void w.loadURL(`${APP_SCHEME}://app/static/index.html`);
  w.webContents.on('did-fail-load', (_e, code, desc, url) => log.error(`[tela] falha ao carregar ${url}: ${code} ${desc}`));
  return w;
}

function wirePush(m: ZoneMonitor): void {
  let pending: ReturnType<typeof setTimeout> | undefined;
  m.onChange(() => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = undefined;
      if (win && !win.isDestroyed()) win.webContents.send(IPC.snapshot, m.getSnapshot());
    }, PUSH_THROTTLE_MS);
  });
}

/**
 * Modo de captura (desenvolvimento): SEISM_CAPTURE_DIR=<pasta> salva zonas-tabela.png, zonas-tooltip.png
 * e o snapshot em JSON depois da carga; SEISM_CAPTURE_EXIT=1 encerra o app em seguida.
 */
function wireCapture(m: ZoneMonitor, dir: string): void {
  let done = false;
  m.onChange(() => {
    if (done || m.isLoading() || !win) return;
    done = true;
    const w = win;
    setTimeout(async () => {
      try {
        fs.mkdirSync(dir, { recursive: true });
        const hoverSymbol = process.env.SEISM_CAPTURE_HOVER ?? 'BTCUSDT';
        fs.writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify(m.getSnapshot(), null, 2));
        const diag = await w.webContents.executeJavaScript(
          "JSON.stringify({ rows: document.querySelectorAll('#rows tr').length, status: document.querySelector('#status-label').textContent })",
        );
        log.info(`Captura: estado da tela ${diag}`);
        fs.writeFileSync(path.join(dir, 'zonas-tabela.png'), (await w.webContents.capturePage()).toPNG());
        await w.webContents.executeJavaScript(
          `(() => { const el = document.querySelector('.eye[data-symbol="${hoverSymbol}"]'); if (el) el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return !!el; })()`,
        );
        await new Promise((r) => setTimeout(r, 600));
        fs.writeFileSync(path.join(dir, 'zonas-tooltip.png'), (await w.webContents.capturePage()).toPNG());
        const switchTo = process.env.SEISM_CAPTURE_SWITCH_TF;
        if (switchTo) {
          // Simula a troca no combobox e espera a recarga completa.
          await w.webContents.executeJavaScript(
            `(() => { const s = document.querySelector('#timeframe'); s.value = '${switchTo}'; s.dispatchEvent(new Event('change')); })()`,
          );
          await new Promise((r) => setTimeout(r, 300));
          const mid = await w.webContents.executeJavaScript("document.querySelector('#progress-label').textContent");
          log.info(`Captura: logo após trocar para ${switchTo}: ${mid}`);
          fs.writeFileSync(path.join(dir, `zonas-trocando-${switchTo}.png`), (await w.webContents.capturePage()).toPNG());
          while (m.isLoading() || m.getTimeframe() !== switchTo) await new Promise((r) => setTimeout(r, 250));
          await new Promise((r) => setTimeout(r, 500));
          await w.webContents.executeJavaScript("document.querySelector('th[data-key=zone]').click(); document.querySelector('th[data-key=zone]').click();");
          await new Promise((r) => setTimeout(r, 300));
          fs.writeFileSync(path.join(dir, `zonas-${switchTo}-ordenado-zona.png`), (await w.webContents.capturePage()).toPNG());
          fs.writeFileSync(path.join(dir, `snapshot-${switchTo}.json`), JSON.stringify(m.getSnapshot(), null, 2));
        }
        log.info(`Capturas salvas em ${dir}.`);
      } catch (err) {
        log.error(`Falha ao capturar a tela: ${String(err)}`);
      }
      if (process.env.SEISM_CAPTURE_EXIT === '1') app.quit();
    }, Number(process.env.SEISM_CAPTURE_DELAY_MS ?? 1500));
  });
}

app.whenReady().then(async () => {
  registerAppProtocol();
  const configPath = resolveConfigPath();
  let config;
  try {
    config = loadConfig(configPath, capabilitiesLookup, listExchanges);
  } catch (err) {
    if (err instanceof ConfigError) {
      log.error(`${err.message}\nO app não foi iniciado. Corrija o arquivo ${configPath}.`);
      app.exit(1);
      return;
    }
    throw err;
  }
  log.info(`Configuração carregada de ${configPath}: exchange=${config.exchange} timeframe=${config.timeframe} timeframes=${config.timeframes.join(',')} candles=${config.candleCount} paridades=${config.symbols.length} frequência=${config.pollIntervalSeconds}s`);

  const source = createSource(config.exchange, { baseUrl: config.baseUrl });
  const m = new ZoneMonitor({ config, source, logger: log });
  monitor = m;

  // Marketcap: uma única busca no início do app (nunca rejeita; em falha vale {} e a tabela segue na ordem atual).
  // Spec 0134: a mesma busca fornece os logos; o resultado fica em memória até o aplicativo fechar.
  const marketDataPromise = loadMarketData(config.symbols, config.marketCap?.cmcIds, fetch, log);
  const marketCapsPromise = marketDataPromise.then((data) => data.marketCaps);

  // Spec 0141: configurações de tema e alerta sonoro.
  ipcMain.handle(IPC.getSettings, () => {
    const loaded = readAppSettings(configPath);
    for (const issue of loaded.issues) log.warn('Configurações: ' + issue);
    return loaded.settings;
  });
  ipcMain.handle(IPC.saveSettings, (_e, raw: unknown) => {
    try {
      const saved = saveAppSettings(configPath, raw);
      if (win && !win.isDestroyed()) win.setBackgroundColor(THEME_BACKGROUNDS[saved.theme]);
      return { ok: true, settings: saved };
    } catch (err) {
      log.error('Falha ao salvar as configurações: ' + String(err));
      return { ok: false, error: (err as Error).message };
    }
  });

  ipcMain.handle(IPC.getSnapshot, () => m.getSnapshot());
  ipcMain.handle(IPC.getMarketCaps, () => marketCapsPromise);
  ipcMain.handle(IPC.getCryptoLogos, async () => (await marketDataPromise).logos);
  // Spec 0127 e 0132: abrir ou fechar o panorama do BTCUSDT não altera a busca contínua dos outros tempos gráficos.
  ipcMain.handle(IPC.setBtcPanorama, (_e, open: unknown) => {
    if (typeof open !== 'boolean') return m.getSnapshot().btcPanorama;
    return m.setBtcPanoramaOpen(open);
  });

  // Spec 0137: a cripto com o modal aberto pela tabela é atualizada a cada ciclo.
  ipcMain.handle(IPC.setCryptoPanorama, (_e, symbol: unknown) => {
    m.setCryptoPanoramaOpen(typeof symbol === 'string' ? symbol : undefined);
  });
  ipcMain.handle(IPC.setTimeframe, (_e, timeframe: unknown) => {
    if (typeof timeframe !== 'string' || !config.timeframes.includes(timeframe)) return false;
    if (timeframe !== m.getTimeframe()) void m.setTimeframe(timeframe);
    return true;
  });

  win = createWindow(readAppSettings(configPath).settings.theme);
  win.on('closed', () => {
    win = undefined;
  });
  // Spec 0127: ao recarregar ou fechar a janela, o panorama volta a ser considerado fechado.
  win.webContents.on('did-start-loading', () => {
    m.setBtcPanoramaOpen(false);
    m.setCryptoPanoramaOpen(undefined);
  });
  wirePush(m);
  if (process.env.SEISM_CAPTURE_DIR) wireCapture(m, path.resolve(process.env.SEISM_CAPTURE_DIR));
  // Spec 0132: após a carga inicial, busca continuamente os outros tempos gráficos, com o modal aberto ou fechado.
  void m.start().then(() => {
    m.startBtcPanorama();
    m.startCryptoPanorama();
  });
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  monitor?.stop();
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    log.info(`Sinal ${sig} recebido.`);
    app.quit();
  });
}
