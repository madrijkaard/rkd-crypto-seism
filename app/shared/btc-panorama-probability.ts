// Specs 0132, 0135, 0136, 0144, 0146 e 0147: probabilidades independentes de alta e de baixa do panorama do BTCUSDT.
import {
  BTC_PANORAMA_COLUMNS,
  BTC_PANORAMA_TITLE,
  BTC_PANORAMA_UNAVAILABLE_TIP,
  btcPanoramaCells,
  type BtcPanoramaColumn,
  type BtcPanoramaSnapshot,
} from './btc-panorama.js';

export type BtcPanoramaProbabilityReason =
  | 'up'
  | 'down'
  | 'divergence'
  | 'distant'
  | 'conflict'
  | 'battle'
  | 'inconclusive'
  | 'outside'
  | 'missing';

export interface BtcPanoramaColumnProbability {
  up: number;
  down: number;
  rules: number[];
  reason: BtcPanoramaProbabilityReason;
  /** Spec 0144: a coluna vale +10% porque há um círculo azul à frente. */
  blueAhead?: true;
}

export interface BtcPanoramaProbability {
  upPct: number | undefined;
  downPct: number | undefined;
  /** Spec 0146: o que falta para 100%. */
  indecisionPct: number | undefined;
  columns: (BtcPanoramaColumnProbability & { timeframe: string; label: string; column?: BtcPanoramaColumn })[];
  complete: boolean;
}

export function btcPanoramaColumnProbability(column: BtcPanoramaColumn | undefined): BtcPanoramaColumnProbability {
  const data = column?.data;
  if (!data) return { up: 0, down: 0, rules: [], reason: 'missing' };
  const cells = btcPanoramaCells(data);
  const white = cells.find((c) => c.price);
  if (!white) return { up: 0, down: 0, rules: [], reason: 'outside' };

  const w = white.zone;
  const blue = new Set(cells.filter((c) => c.left === 'most').map((c) => c.zone));
  const orange = cells.filter((c) => c.left === 'least').map((c) => c.zone);
  const pairs: [number, number][] = [];
  for (let k = 1; k < 8; k++) {
    if (blue.has(k) && blue.has(k + 1)) pairs.push([k, k + 1]);
  }
  if (pairs.length === 0) return { up: 0, down: 0, rules: [], reason: 'inconclusive' };

  // Spec 0147: três azuis em zonas imediatamente vizinhas, independentemente da ordem de atividade.
  const sorted = [...blue].sort((a, b) => a - b);
  const three = sorted.length === 3 && sorted[1] === sorted[0] + 1 && sorted[2] === sorted[1] + 1;
  const low = sorted[0];
  const high = sorted[2];
  // Com o branco na zona do azul do meio, é um cenário de batalha: não pontua.
  if (three && sorted[1] === w) return { up: 0, down: 0, rules: [], reason: 'battle' };

  // Spec 0136: o branco precisa estar do lado de um azul do par ou imediatamente na sequência dele.
  const rules: number[] = [];
  if (pairs.some(([, high]) => w === high + 1) && orange.some((o) => o >= w)) rules.push(2);
  if (blue.has(w) && blue.has(w - 1) && orange.some((o) => o > w)) rules.push(3);
  if (pairs.some(([low]) => w === low - 1) && orange.some((o) => o <= w)) rules.push(4);
  if (blue.has(w) && blue.has(w + 1) && orange.some((o) => o < w)) rules.push(5);

  const up = rules.includes(2) || rules.includes(3);
  const down = rules.includes(4) || rules.includes(5);
  // Decisão confirmada: sinais contrários ao mesmo tempo não pontuam.
  if (up && down) return { up: 0, down: 0, rules, reason: 'conflict' };
  // Spec 0135: 3 azuis consecutivos com o branco na extremidade ou imediatamente fora dela.
  // +20% substitui +15% na mesma coluna.
  if (up) {
    const strong = three && (w === high || w === high + 1) && orange.some((o) => o >= w);
    if (strong) return { up: 20, down: 0, rules, reason: 'up' };
    // Spec 0144: um azul acima do preço atual reduz a alta para +10%.
    if ([...blue].some((z) => z > w)) return { up: 10, down: 0, rules, reason: 'up', blueAhead: true };
    return { up: 15, down: 0, rules, reason: 'up' };
  }
  if (down) {
    const strong = three && (w === low || w === low - 1) && orange.some((o) => o <= w);
    if (strong) return { up: 0, down: 20, rules, reason: 'down' };
    // Spec 0144: um azul abaixo do preço atual reduz a baixa para +10%.
    if ([...blue].some((z) => z < w)) return { up: 0, down: 10, rules, reason: 'down', blueAhead: true };
    return { up: 0, down: 15, rules, reason: 'down' };
  }
  const nearUp = pairs.some(([, high]) => w === high + 1) || (blue.has(w) && blue.has(w - 1));
  const nearDown = pairs.some(([low]) => w === low - 1) || (blue.has(w) && blue.has(w + 1));
  if (!nearUp && !nearDown) return { up: 0, down: 0, rules, reason: 'distant' };
  return { up: 0, down: 0, rules, reason: 'divergence' };
}

export function btcPanoramaProbability(snapshot: BtcPanoramaSnapshot | undefined): BtcPanoramaProbability {
  const columns = BTC_PANORAMA_COLUMNS.map((def) => {
    const column = snapshot?.columns.find((c) => c.timeframe === def.timeframe);
    return { ...btcPanoramaColumnProbability(column), timeframe: def.timeframe, label: def.label, column };
  });
  const complete = columns.every((c) => c.reason !== 'missing');
  const upPct = complete ? columns.reduce((sum, c) => sum + c.up, 0) : undefined;
  const downPct = complete ? columns.reduce((sum, c) => sum + c.down, 0) : undefined;
  return {
    upPct,
    downPct,
    indecisionPct: upPct !== undefined && downPct !== undefined ? 100 - upPct - downPct : undefined,
    columns,
    complete,
  };
}

export interface BtcPanoramaColumnScore {
  text: string;
  direction: 'up' | 'down' | undefined;
  noScore: boolean;
  description: string;
}

/** Spec 0143: apresentação da pontuação de uma coluna, usando o cálculo existente. */
export function btcPanoramaColumnScore(column: BtcPanoramaColumn | undefined, fallbackLabel = ''): BtcPanoramaColumnScore {
  const p = btcPanoramaColumnProbability(column?.status === 'unavailable' ? undefined : column);
  const label = column?.label ?? fallbackLabel;
  const stale = column?.stale ? ' · desatualizado' : '';
  if (p.reason === 'up' || p.reason === 'down') {
    const text = '+' + (p.reason === 'up' ? p.up : p.down) + '%';
    const sense = p.reason === 'up' ? 'alta' : 'baixa';
    return { text, direction: p.reason, noScore: false, description: label + ': probabilidade de ' + sense + ' ' + text + (p.blueAhead ? ' (azul à frente)' : '') + stale };
  }
  const noScore = p.reason !== 'missing';
  return { text: '', direction: undefined, noScore, description: noScore ? label + ': não pontuou' : '' };
}

export function formatBtcPanoramaPct(value: number | undefined): string {
  return value === undefined ? '—' : value + '%';
}

const REASON_TEXT: Record<Exclude<BtcPanoramaProbabilityReason, 'missing'>, string> = {
  up: 'alta',
  down: 'baixa',
  divergence: 'sem pontuação (divergência: nenhum círculo laranja confirma o sentido)',
  distant: 'sem pontuação (preço afastado das zonas mais ativas vizinhas)',
  battle: 'sem pontuação (cenário de batalha: preço no azul do meio)',
  conflict: 'sem pontuação (conflito entre alta e baixa)',
  inconclusive: 'sem pontuação (inconclusivo: não há 2 zonas mais ativas vizinhas)',
  outside: 'sem pontuação (preço fora das zonas)',
};

function loadingColumn(column: BtcPanoramaColumn | undefined): boolean {
  return !column || column.status === 'loading';
}

export function btcPanoramaProbabilityTooltip(p: BtcPanoramaProbability): string {
  let summary: string;
  if (p.complete) {
    summary = 'Probabilidade de alta: ' + formatBtcPanoramaPct(p.upPct) + ' · Indecisão: ' + formatBtcPanoramaPct(p.indecisionPct) + ' · Probabilidade de baixa: ' + formatBtcPanoramaPct(p.downPct);
  } else {
    const missing = p.columns.filter((c) => c.reason === 'missing');
    summary = missing.every((c) => loadingColumn(c.column))
      ? 'Calculando…'
      : 'Percentuais indisponíveis: faltam dados de alguns tempos gráficos';
  }

  const lines = [BTC_PANORAMA_TITLE, summary];
  for (const c of p.columns) {
    let text: string;
    if (c.reason !== 'missing') {
      if (c.reason === 'up') text = 'alta +' + c.up + '%' + (c.blueAhead ? ' (azul à frente)' : '');
      else if (c.reason === 'down') text = 'baixa +' + c.down + '%' + (c.blueAhead ? ' (azul à frente)' : '');
      else text = REASON_TEXT[c.reason];
      text += c.column?.stale ? ' · desatualizado' : '';
    } else if (c.column?.status === 'unavailable') {
      text = c.column.message ?? BTC_PANORAMA_UNAVAILABLE_TIP;
    } else if (c.column?.waitingLimit) {
      text = 'aguardando limite de requisições';
    } else if (c.column?.status === 'error') {
      text = 'erro (' + (c.column.message ?? 'falha na carga') + ')';
    } else {
      text = 'carregando…';
    }
    lines.push(c.label + ': ' + text);
  }
  lines.push('Cada tempo gráfico vale +15%, ou +10% quando há um círculo azul à frente no sentido indicado, ou +20% com 3 zonas mais ativas vizinhas e o preço atual na extremidade ou imediatamente fora delas. Máximo: 80%. Indecisão é o que falta para 100%: 100% − alta − baixa.');
  lines.push('Clique para abrir');
  return lines.join('\n');
}
