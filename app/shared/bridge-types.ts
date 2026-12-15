import type { MonitorSnapshot } from './monitor-types';

/** API exposta pela preload em window.seism (contextIsolation). */
export interface SeismApi {
  getSnapshot(): Promise<MonitorSnapshot>;
  setTimeframe(timeframe: string): Promise<boolean>;
  onSnapshot(listener: (snapshot: MonitorSnapshot) => void): () => void;
}

export const IPC = {
  getSnapshot: 'monitor:get-snapshot',
  setTimeframe: 'monitor:set-timeframe',
  snapshot: 'monitor:snapshot',
} as const;
