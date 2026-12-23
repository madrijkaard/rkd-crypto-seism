// Spec 0067: pilha vertical de 5 níveis em degradê (Opção 3) na coluna "Acumulação" da tabela, 24×24.

/** Cor dos níveis não preenchidos. */
export const ACCUMULATION_STACK_EMPTY_COLOR = '#374151';

export interface AccumulationStackLevel {
  /** Nível de baixo para cima (1 = base, 5 = topo). */
  level: number;
  y: number;
  color: string;
}

/** Os 5 níveis, de baixo para cima, cada um valendo 20%. */
export const ACCUMULATION_STACK_LEVELS: readonly AccumulationStackLevel[] = [
  { level: 1, y: 18.2, color: '#f97316' },
  { level: 2, y: 15.1, color: '#f0b90b' },
  { level: 3, y: 12.0, color: '#84cc16' },
  { level: 4, y: 8.9, color: '#22c55e' },
  { level: 5, y: 5.8, color: '#38bdf8' },
];

/**
 * Quantidade de níveis acesos para a porcentagem da coluna "Acumulação": 0 quando o valor é ausente, inválido
 * ou <= 0; caso contrário min(5, ceil(pct / 20)). Assim, acima de 0% até 20% acende 1 nível, acima de 20% até 40%
 * acende 2, e assim por diante, até acima de 80% acender os 5.
 */
export function accumulationStackLevels(pct: number | undefined | null): number {
  if (pct === undefined || pct === null || !Number.isFinite(pct) || pct <= 0) return 0;
  return Math.min(5, Math.ceil(pct / 20));
}

/** SVG da pilha com os níveis de 1 até filledLevels acesos nas cores do degradê e os demais apagados. */
export function accumulationStackIcon(filledLevels: number): string {
  const filled = Math.max(0, Math.min(5, Math.floor(filledLevels) || 0));
  const levels = ACCUMULATION_STACK_LEVELS.map(
    (l) =>
      '<rect x="7.8" y="' + l.y.toFixed(1) + '" width="8.4" height="2.2" rx="0.5" fill="' +
      (l.level <= filled ? l.color : ACCUMULATION_STACK_EMPTY_COLOR) + '" data-level="' + l.level + '"/>',
  ).join('');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="9.5" y="1.6" width="5" height="2.2" rx="0.9" fill="#f8fafc"/>' +
    '<rect x="5.8" y="3.8" width="12.4" height="18.4" rx="2.2" fill="#111827" stroke="#d1d4dc" stroke-width="1.5"/>' +
    levels +
    '</svg>'
  );
}
