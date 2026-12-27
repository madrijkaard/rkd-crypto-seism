import type { MonitorRow } from './monitor-types';

/** Normaliza o texto do filtro: sem espaços nas pontas e em maiúsculas (vazio = sem filtro). */
export function normalizeFilter(query: string | undefined | null): string {
  return (query ?? '').trim().toUpperCase();
}

/**
 * Spec 0099: separa o texto do filtro exclusivamente por vírgula em múltiplos termos.
 * Cada termo fica sem espaços nas pontas e em maiúsculas; termos vazios (vírgulas soltas,
 * vírgula final durante a digitação) são descartados e duplicatas removidas preservando a ordem.
 * Espaço sem vírgula (ex.: "btc eth") não separa termos.
 */
export function parseFilterTerms(query: string | undefined | null): string[] {
  const terms = (query ?? '')
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t !== '');
  return [...new Set(terms)];
}

/**
 * Filtra (cópia) as linhas cujo nome de paridade contém pelo menos um dos termos separados por vírgula,
 * sem diferenciar maiúsculas/minúsculas. Sem nenhum termo válido devolve todas as linhas.
 * A ordem recebida é preservada e nenhuma linha é duplicada.
 */
export function filterRows(rows: readonly MonitorRow[], query: string | undefined | null): MonitorRow[] {
  const terms = parseFilterTerms(query);
  if (terms.length === 0) return [...rows];
  return rows.filter((r) => {
    const sym = r.symbol.toUpperCase();
    return terms.some((t) => sym.includes(t));
  });
}
