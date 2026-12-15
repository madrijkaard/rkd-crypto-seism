import type { MonitorRow } from './monitor-types';

/** Normaliza o texto do filtro: sem espaços nas pontas e em maiúsculas (vazio = sem filtro). */
export function normalizeFilter(query: string | undefined | null): string {
  return (query ?? '').trim().toUpperCase();
}

/**
 * Filtra (cópia) as linhas cujo nome de paridade contém o texto, sem diferenciar maiúsculas/minúsculas.
 * Texto vazio ou só com espaços devolve todas as linhas. A ordem recebida é preservada.
 */
export function filterRows(rows: readonly MonitorRow[], query: string | undefined | null): MonitorRow[] {
  const q = normalizeFilter(query);
  if (!q) return [...rows];
  return rows.filter((r) => r.symbol.toUpperCase().includes(q));
}
