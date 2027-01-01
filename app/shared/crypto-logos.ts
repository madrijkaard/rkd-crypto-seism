// Spec 0134: logos das criptomoedas na coluna "Par" da tabela principal.
import { splitUsdSymbol } from './btc-relative.js';

export type CryptoLogos = Record<string, string>;

export const CRYPTO_LOGO_BASE_URL = 'https://s2.coinmarketcap.com/static/img/coins/64x64/';

/** URL pública do logo de 64×64 px a partir do ID da CoinMarketCap. */
export function cryptoLogoUrl(id: number): string | undefined {
  if (!Number.isSafeInteger(id) || id <= 0) return undefined;
  return CRYPTO_LOGO_BASE_URL + id + '.png';
}

/** Remove prefixo multiplicador (1000PEPE, 1000000MOG, 1MBABYDOGE), somente para buscar o logo. */
export function withoutMultiplierPrefix(base: string): string | undefined {
  const m = /^(?:1M|10{1,8})(\p{L}.*)$/u.exec(base);
  return m ? m[1] : undefined;
}

/** Inicial do círculo substituto: primeira letra do ativo base ou, sem letra, o primeiro caractere. */
export function cryptoLogoInitial(symbol: string): string {
  const base = splitUsdSymbol(symbol)?.base ?? symbol;
  const chars = Array.from(base);
  const letter = chars.find((c) => /\p{L}/u.test(c));
  return (letter ?? chars[0] ?? '?').toUpperCase();
}
