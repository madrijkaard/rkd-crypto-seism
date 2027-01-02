// Ponte segura entre a tela e o processo principal (contextIsolation + sandbox).
import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import type { MonitorSnapshot } from '../shared/monitor-types';
import type { SeismApi } from '../shared/bridge-types';

// Valores repetidos de IPC (a preload em sandbox só pode importar 'electron').
const IPC = { getSnapshot: 'monitor:get-snapshot', setTimeframe: 'monitor:set-timeframe', snapshot: 'monitor:snapshot', getMarketCaps: 'marketcap:get', getCryptoLogos: 'cryptologos:get', setBtcPanorama: 'monitor:set-btc-panorama', setCryptoPanorama: 'monitor:set-crypto-panorama', getSettings: 'settings:get', saveSettings: 'settings:save' };

const api: SeismApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC.getSnapshot),
  setTimeframe: (timeframe: string) => ipcRenderer.invoke(IPC.setTimeframe, timeframe),
  getMarketCaps: () => ipcRenderer.invoke(IPC.getMarketCaps),
  getCryptoLogos: () => ipcRenderer.invoke(IPC.getCryptoLogos),
  setBtcPanoramaOpen: (open: boolean) => ipcRenderer.invoke(IPC.setBtcPanorama, open),
  setCryptoPanoramaOpen: (symbol: string | null) => ipcRenderer.invoke(IPC.setCryptoPanorama, symbol),
  getSettings: () => ipcRenderer.invoke(IPC.getSettings),
  saveSettings: (settings) => ipcRenderer.invoke(IPC.saveSettings, settings),
  onSnapshot: (listener) => {
    const handler = (_e: IpcRendererEvent, snap: MonitorSnapshot) => listener(snap);
    ipcRenderer.on(IPC.snapshot, handler);
    return () => ipcRenderer.removeListener(IPC.snapshot, handler);
  },
};

contextBridge.exposeInMainWorld('seism', api);
