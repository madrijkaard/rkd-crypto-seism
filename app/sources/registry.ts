import type { CandleSource } from '../candles/candle-source';
import { BinanceCandleSource } from './binance/binance-candle-source';

export interface SourceOptions {
  baseUrl?: string;
}

/** Definição de uma exchange: como criar o adaptador e como consultar suas capacidades. */
export interface SourceDefinition {
  create(options?: SourceOptions): CandleSource;
  capabilities(): CandleSource;
}

const registry = new Map<string, SourceDefinition>();

export function registerSource(exchange: string, definition: SourceDefinition): void {
  registry.set(exchange.toLowerCase(), definition);
}

export function createSource(exchange: string, options?: SourceOptions): CandleSource {
  const def = registry.get(exchange.toLowerCase());
  if (!def) {
    throw new Error(`Exchange "${exchange}" não tem adaptador registrado (disponíveis: ${listExchanges().join(', ')}).`);
  }
  return def.create(options);
}

export function listExchanges(): string[] {
  return [...registry.keys()].sort();
}

export function capabilitiesLookup(exchange: string): CandleSource | undefined {
  return registry.get(exchange.toLowerCase())?.capabilities();
}

// Adaptadores disponíveis. Para adicionar outra exchange, crie o adaptador e registre-o aqui.
registerSource('binance', {
  create: (options) => new BinanceCandleSource({ baseUrl: options?.baseUrl }),
  capabilities: () => new BinanceCandleSource(),
});
