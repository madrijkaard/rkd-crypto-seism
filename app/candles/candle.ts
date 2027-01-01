/** Modelo único de candle, independente da exchange. */
export interface Candle {
  /** Horário de abertura (timestamp em milissegundos, UTC). */
  openTime: number;
  /** Horário de fechamento (timestamp em milissegundos, UTC). */
  closeTime: number;
  open: number;
  high: number;
  low: number;
  /** Preço de fechamento, ou o preço atual se o candle ainda estiver aberto. */
  close: number;
  /** true se o candle já fechou; false se ainda está em formação. */
  isClosed: boolean;
  /** Spec 0129: volume no ativo de cotação (índice 7 do kline da Binance), se válido. */
  quoteVolume?: number;
  /** Spec 0129: volume de compra a mercado no ativo de cotação (índice 10 do kline da Binance), se válido. */
  takerBuyQuoteVolume?: number;
}

const MINUTE = 60_000;

/** Duração nominal de um período gráfico em milissegundos. "1M" é tratado como 30 dias (meses têm tamanho variável; use nextOpenTime para o próximo candle exato). */
export function timeframeToMs(timeframe: string): number {
  const m = /^(\d+)([mhdwM])$/.exec(timeframe);
  if (!m) throw new Error(`Período gráfico desconhecido: "${timeframe}"`);
  const n = Number(m[1]);
  switch (m[2]) {
    case 'm': return n * MINUTE;
    case 'h': return n * 60 * MINUTE;
    case 'd': return n * 24 * 60 * MINUTE;
    case 'w': return n * 7 * 24 * 60 * MINUTE;
    case 'M': return n * 30 * 24 * 60 * MINUTE;
  }
  throw new Error(`Período gráfico desconhecido: "${timeframe}"`);
}

/** openTime do candle imediatamente seguinte ao que abre em openTime. */
export function nextOpenTime(openTime: number, timeframe: string): number {
  const m = /^(\d+)M$/.exec(timeframe);
  if (m) {
    const d = new Date(openTime);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Number(m[1]), 1);
  }
  return openTime + timeframeToMs(timeframe);
}

export function formatTime(ms: number): string {
  return new Date(ms).toISOString();
}
