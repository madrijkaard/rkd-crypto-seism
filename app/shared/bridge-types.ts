import type { AppSettings } from './app-settings';
import type { MonitorSnapshot } from './monitor-types';
import type { MarketCaps } from './market-cap-sort';
import type { CryptoLogos } from './crypto-logos';
import type { BtcPanoramaSnapshot } from './btc-panorama';

/** API exposta pela preload em window.seism (contextIsolation). */
export interface SeismApi {
  getSnapshot(): Promise<MonitorSnapshot>;
  setTimeframe(timeframe: string): Promise<boolean>;
  /** Marketcap por paridade, buscado uma vez no início do app pelo processo main ({} se a busca falhou). */
  getMarketCaps(): Promise<MarketCaps>;
  /** Spec 0134: URLs dos logos por paridade, obtidas na mesma busca inicial do marketcap ({} se a busca falhou). */
  getCryptoLogos(): Promise<CryptoLogos>;
  /** Spec 0127: informa se o modal do panorama do BTCUSDT está aberto; devolve o estado atual do panorama. */
  setBtcPanoramaOpen(open: boolean): Promise<BtcPanoramaSnapshot>;
  /** Spec 0137: informa a cripto cujo modal foi aberto pela tabela, ou null ao fechar. */
  setCryptoPanoramaOpen(symbol: string | null): Promise<void>;
  onSnapshot(listener: (snapshot: MonitorSnapshot) => void): () => void;
  /** Spec 0141: tema e alerta sonoro salvos. */
  getSettings(): Promise<AppSettings>;
  /** Spec 0141: grava tema e alerta sonoro no arquivo de configuração. */
  saveSettings(settings: AppSettings): Promise<SaveSettingsResult>;
}

export interface SaveSettingsResult {
  ok: boolean;
  settings?: AppSettings;
  error?: string;
}

export const IPC = {
  getSnapshot: 'monitor:get-snapshot',
  setTimeframe: 'monitor:set-timeframe',
  snapshot: 'monitor:snapshot',
  getMarketCaps: 'marketcap:get',
  getCryptoLogos: 'cryptologos:get',
  setBtcPanorama: 'monitor:set-btc-panorama',
  setCryptoPanorama: 'monitor:set-crypto-panorama',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
} as const;
