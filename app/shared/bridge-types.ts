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
  onSnapshot(listener: (snapshot: MonitorSnapshot) => void): () => void;
}

export const IPC = {
  getSnapshot: 'monitor:get-snapshot',
  setTimeframe: 'monitor:set-timeframe',
  snapshot: 'monitor:snapshot',
  getMarketCaps: 'marketcap:get',
  getCryptoLogos: 'cryptologos:get',
  setBtcPanorama: 'monitor:set-btc-panorama',
} as const;
