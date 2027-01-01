// Spec 0132: probabilidades independentes de alta e de baixa do panorama do BTCUSDT.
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
  | 'conflict'
  | 'inconclusive'
  | 'outside'
  | 'missing';

export interface BtcPanoramaColumnProbability {
  up: number;
  down: number;
  rules: number[];
  reason: BtcPanoramaProbabilityReason;
}

export interface BtcPanoramaProbability {
  upPct: number | undefined;
  downPct: number | undefined;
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

  const rules: number[] = [];
  if (pairs.some(([, high]) => w > high) && orange.some((o) => o >= w)) rules.push(2);
  if (blue.has(w) && blue.has(w - 1) && orange.some((o) => o > w)) rules.push(3);
  if (pairs.some(([low]) => w < low) && orange.some((o) => o <= w)) rules.push(4);
  if (blue.has(w) && blue.has(w + 1) && orange.some((o) => o < w)) rules.push(5);

  const up = rules.includes(2) || rules.includes(3);
  const down = rules.includes(4) || rules.includes(5);
  // Decisão confirmada: sinais contrários ao mesmo tempo não pontuam.
  if (up && down) return { up: 0, down: 0, rules, reason: 'conflict' };
  if (up) return { up: 25, down: 0, rules, reason: 'up' };
  if (down) return { up: 0, down: 25, rules, reason: 'down' };
  return { up: 0, down: 0, rules, reason: 'divergence' };
}

export function btcPanoramaProbability(snapshot: BtcPanoramaSnapshot | undefined): BtcPanoramaProbability {
  const columns = BTC_PANORAMA_COLUMNS.map((def) => {
    const column = snapshot?.columns.find((c) => c.timeframe === def.timeframe);
    return { ...btcPanoramaColumnProbability(column), timeframe: def.timeframe, label: def.label, column };
  });
  const complete = columns.every((c) => c.reason !== 'missing');
  return {
    upPct: complete ? columns.reduce((sum, c) => sum + c.up, 0) : undefined,
    downPct: complete ? columns.reduce((sum, c) => sum + c.down, 0) : undefined,
    columns,
    complete,
  };
}

export function formatBtcPanoramaPct(value: number | undefined): string {
  return value === undefined ? '—' : value + '%';
}

const REASON_TEXT: Record<Exclude<BtcPanoramaProbabilityReason, 'missing'>, string> = {
  up: 'alta +25%',
  down: 'baixa +25%',
  divergence: 'sem pontuação (divergência: nenhum círculo laranja confirma o sentido)',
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
    summary = 'Probabilidade de alta: ' + formatBtcPanoramaPct(p.upPct) + ' · Probabilidade de baixa: ' + formatBtcPanoramaPct(p.downPct);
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
      text = REASON_TEXT[c.reason] + (c.column?.stale ? ' · desatualizado' : '');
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
  lines.push('Cada tempo gráfico vale 25%. Alta e baixa são somadas separadamente e não precisam totalizar 100%.');
  lines.push('Clique para abrir');
  return lines.join('\n');
}
