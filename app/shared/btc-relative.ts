/**
 * Variação do dia contra o Bitcoin (lógica pura, sem rede e sem DOM).
 *
 * Para cada paridade cotada numa moeda estável (ex.: ETHUSDT) deriva-se o ativo base (ETH). Se o par
 * ETHBTC existir e estiver em negociação, usa-se a variação do dia real desse par; senão calcula-se
 * sinteticamente a partir das variações do dia em dólar: (1 + varXXX) / (1 + varBTC) - 1.
 */

/** Ativo de referência. */
export const BTC_ASSET = 'BTC';
/** Paridade usada como referência da variação do BTC em dólar. */
export const BTC_REFERENCE_SYMBOL = 'BTCUSDT';
/** Moedas de cotação (estáveis em dólar) reconhecidas, da mais longa para a mais curta. */
export const USD_QUOTE_ASSETS: readonly string[] = ['FDUSD', 'USDT', 'USDC', 'TUSD', 'BUSD'];

/** Origem do valor da coluna "Variação vs BTC". */
export type BtcChangeSource = 'pair' | 'synthetic' | 'reference';

export interface SymbolParts {
  base: string;
  quote: string;
}

/** Separa ativo base e cotação de uma paridade cotada em moeda estável; undefined se não reconhecer. */
export function splitUsdSymbol(symbol: string): SymbolParts | undefined {
  for (const quote of USD_QUOTE_ASSETS) {
    if (symbol.length > quote.length && symbol.endsWith(quote)) {
      return { base: symbol.slice(0, -quote.length), quote };
    }
  }
  return undefined;
}

/** true quando a paridade é o próprio Bitcoin cotado em dólar (ex.: BTCUSDT). */
export function isBtcReference(symbol: string): boolean {
  return splitUsdSymbol(symbol)?.base === BTC_ASSET;
}

/**
 * Par real contra o BTC (ex.: ETHUSDT → ETHBTC) quando ele existe na lista de paridades negociáveis.
 * Sem lista (consulta falhou ou a exchange não informa) não há par real.
 */
export function btcPairFor(symbol: string, tradable: ReadonlySet<string> | null | undefined): string | undefined {
  const parts = splitUsdSymbol(symbol);
  if (!parts || parts.base === BTC_ASSET || !tradable) return undefined;
  const pair = parts.base + BTC_ASSET;
  return tradable.has(pair) ? pair : undefined;
}

/** Variação percentual entre a abertura do dia e o preço atual; undefined se os valores forem inválidos. */
export function changePct(open: number | undefined, price: number | undefined): number | undefined {
  if (open === undefined || price === undefined || !Number.isFinite(open) || !Number.isFinite(price) || open <= 0) return undefined;
  return ((price - open) / open) * 100;
}

/** Variação sintética contra o BTC, em %: ((1 + a/100) / (1 + b/100) - 1) * 100. */
export function syntheticBtcChange(assetChangePct: number | undefined, btcChangePct: number | undefined): number | undefined {
  if (assetChangePct === undefined || btcChangePct === undefined) return undefined;
  if (!Number.isFinite(assetChangePct) || !Number.isFinite(btcChangePct)) return undefined;
  const btcFactor = 1 + btcChangePct / 100;
  if (btcFactor <= 0) return undefined;
  return ((1 + assetChangePct / 100) / btcFactor - 1) * 100;
}

export interface BtcChangeInput {
  symbol: string;
  /** Variação do dia da própria paridade em dólar (coluna "Variação do dia"). */
  assetChangePct?: number;
  /** Variação do dia do BTCUSDT. */
  btcChangePct?: number;
  /** Par real contra o BTC, quando existe. */
  pair?: string;
  /** Variação do dia do par real, quando já se tem abertura do dia e preço atual dele. */
  pairChangePct?: number;
}

export interface BtcChange {
  pct?: number;
  source?: BtcChangeSource;
  /** Par real usado (só quando source = 'pair'). */
  pair?: string;
}

/**
 * Escolhe o valor da coluna: BTC → referência (sem valor); par real com dados → real;
 * senão sintético a partir das variações em dólar; sem dados → vazio.
 */
export function resolveBtcChange(input: BtcChangeInput): BtcChange {
  if (isBtcReference(input.symbol)) return { source: 'reference' };
  if (input.pair && input.pairChangePct !== undefined && Number.isFinite(input.pairChangePct)) {
    return { pct: input.pairChangePct, source: 'pair', pair: input.pair };
  }
  const pct = syntheticBtcChange(input.assetChangePct, input.btcChangePct);
  return pct === undefined ? {} : { pct, source: 'synthetic' };
}
