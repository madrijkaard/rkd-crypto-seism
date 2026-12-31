// Spec 0127: panorama do BTCUSDT nos quatro tempos gráficos.
import type { MonitorRow } from './monitor-types';
import { formatPoints } from './zone-activity.js';

export const BTC_PANORAMA_SYMBOL = 'BTCUSDT';

export interface BtcPanoramaColumnDef {
  timeframe: string;
  label: string;
}

/** Colunas fixas, na ordem exibida. */
export const BTC_PANORAMA_COLUMNS: readonly BtcPanoramaColumnDef[] = [
  { timeframe: '15m', label: '15min' },
  { timeframe: '30m', label: '30min' },
  { timeframe: '1h', label: '1h' },
  { timeframe: '4h', label: '4h' },
];

export const BTC_PANORAMA_TITLE = 'Panorama do BTCUSDT por Tempo Gráfico';
export const BTC_PANORAMA_BUTTON_TIP = 'Panorama do BTCUSDT por Tempo Gráfico · clique para abrir';
export const BTC_PANORAMA_UNAVAILABLE_TIP = 'BTCUSDT não está disponível na Binance';
export const BTC_PANORAMA_IPC_ERROR = 'Não foi possível carregar o panorama do BTCUSDT';

export type BtcPanoramaColumnStatus = 'loading' | 'ok' | 'error' | 'unavailable';

/** Resultado válido de um tempo gráfico do BTCUSDT. */
export interface BtcPanoramaData {
  price: number;
  /** Zona do preço (1..8; -1 se fora do intervalo). */
  zone: number;
  limits: number[];
  zoneActivity: number[];
  mostActiveZones: number[];
  leastActiveZones: number[];
}

export interface BtcPanoramaColumn {
  timeframe: string;
  label: string;
  status: BtcPanoramaColumnStatus;
  /** Motivo do erro ou da indisponibilidade. */
  message?: string;
  /** true quando a última atualização falhou e os dados anteriores foram mantidos. */
  stale?: boolean;
  /** true quando a coluna espera a pausa por limite de requisições. */
  waitingLimit?: boolean;
  data?: BtcPanoramaData;
  /** Horário do último resultado válido. */
  updatedAt?: number;
}

export interface BtcPanoramaSnapshot {
  columns: BtcPanoramaColumn[];
  /** Horário exibido no cabeçalho, quando alguma atualização já terminou com dados. */
  updatedAt?: number;
}

/** Dados da linha do BTCUSDT calculada pelo monitor principal, ou undefined se ela não estiver válida. */
export function btcPanoramaDataFromRow(row: MonitorRow | undefined): BtcPanoramaData | undefined {
  if (!row || row.status !== 'ok') return undefined;
  if (row.price === undefined || row.zone === undefined || !row.limits || !row.zoneActivity) return undefined;
  if (!row.mostActiveZones || !row.leastActiveZones) return undefined;
  return {
    price: row.price,
    zone: row.zone,
    limits: [...row.limits],
    zoneActivity: [...row.zoneActivity],
    mostActiveZones: [...row.mostActiveZones],
    leastActiveZones: [...row.leastActiveZones],
  };
}

export type BtcPanoramaLeft = 'most' | 'least';

export interface BtcPanoramaCell {
  zone: number;
  /** Círculo do espaço da esquerda: azul (mais ativa) ou laranja (menos ativa). */
  left?: BtcPanoramaLeft;
  /** Posição no ranking (1..3 nas mais ativas, 1..2 nas menos ativas). */
  leftRank?: number;
  /** Círculo branco do espaço da direita: o preço está nesta zona. */
  price: boolean;
}

/** Células das zonas Z1..Z8 de uma coluna com dados válidos. */
export function btcPanoramaCells(data: BtcPanoramaData): BtcPanoramaCell[] {
  const cells: BtcPanoramaCell[] = [];
  for (let zone = 1; zone <= 8; zone++) {
    const cell: BtcPanoramaCell = { zone, price: data.zone === zone };
    const most = data.mostActiveZones.indexOf(zone);
    const least = data.leastActiveZones.indexOf(zone);
    if (most >= 0) {
      cell.left = 'most';
      cell.leftRank = most + 1;
    } else if (least >= 0) {
      cell.left = 'least';
      cell.leftRank = least + 1;
    }
    cells.push(cell);
  }
  return cells;
}

export function formatPanoramaPrice(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type BtcPanoramaMarker = 'most' | 'least' | 'price';

/** Dica de um círculo: paridade, tempo gráfico, zona, tipo, atividade e faixa de preço. */
export function btcPanoramaTooltip(
  data: BtcPanoramaData,
  label: string,
  zone: number,
  marker: BtcPanoramaMarker,
  rank?: number,
): string {
  const parts = [BTC_PANORAMA_SYMBOL, label, 'Z' + zone];
  if (marker === 'most') parts.push('Mais ativa (' + (rank ?? 1) + 'ª de 3)');
  else if (marker === 'least') parts.push('Menos ativa (' + (rank ?? 1) + 'ª de 2)');
  else parts.push('Preço atual ' + formatPanoramaPrice(data.price));
  parts.push('atividade ' + formatPoints(data.zoneActivity[zone - 1] ?? 0) + ' pontos');
  const low = data.limits[zone - 1];
  const high = data.limits[zone];
  if (low !== undefined && high !== undefined) {
    parts.push('faixa ' + formatPanoramaPrice(low) + ' – ' + formatPanoramaPrice(high));
  }
  return parts.join(' · ');
}

export interface BtcPanoramaColumnMessage {
  text: string;
  tip: string;
}

/** Mensagem de estado exibida abaixo do nome da coluna. */
export function btcPanoramaColumnMessage(column: BtcPanoramaColumn): BtcPanoramaColumnMessage {
  if (column.status === 'unavailable') return { text: 'Indisponível', tip: column.message ?? BTC_PANORAMA_UNAVAILABLE_TIP };
  if (column.waitingLimit) return { text: 'Aguardando limite', tip: 'Limite de requisições da Binance; aguardando para tentar de novo' };
  if (column.status === 'loading') return { text: 'Carregando…', tip: '' };
  if (column.status === 'error') return { text: 'Erro', tip: column.message ?? '' };
  if (column.stale) {
    const when = column.updatedAt ? ' · último resultado válido ' + new Date(column.updatedAt).toLocaleTimeString() : '';
    return { text: 'Desatualizado', tip: (column.message ?? 'Falha na atualização') + when };
  }
  if (column.data && column.data.zone === -1) return { text: 'Preço fora das zonas', tip: '' };
  return { text: '', tip: '' };
}

/** Cabeçalho do modal: "BTCUSDT · último ciclo HH:MM:SS", ou só "BTCUSDT". */
export function btcPanoramaMeta(updatedAt?: number): string {
  return updatedAt ? BTC_PANORAMA_SYMBOL + ' · último ciclo ' + new Date(updatedAt).toLocaleTimeString() : BTC_PANORAMA_SYMBOL;
}
