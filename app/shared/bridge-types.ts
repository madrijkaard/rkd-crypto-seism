import type { MonitorSnapshot } from './monitor-types';
import type { MarketCaps } from './market-cap-sort';

/** API exposta pela preload em window.seism (contextIsolation). */
export interface SeismApi {
  getSnapshot(): Promise<MonitorSnapshot>;
  setTimeframe(timeframe: string): Promise<boolean>;
  /** Marketcap por paridade, buscado uma vez no início do app pelo processo main ({} se a busca falhou). */
  getMarketCaps(): Promise<MarketCaps>;
  onSnapshot(listener: (snapshot: MonitorSnapshot) => void): () => void;
}

export const IPC = {
  getSnapshot: 'monitor:get-snapshot',
  setTimeframe: 'monitor:set-timeframe',
  snapshot: 'monitor:snapshot',
  getMarketCaps: 'marketcap:get',
} as const;
