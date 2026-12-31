// Tela de monitoramento de zonas (processo de renderização, sem acesso ao Node).
import { sortRows, SortDir, SortKey } from '../shared/table-sort.js';
import { hasMarketCaps, marketCapRankMap, sortByMarketCap, MarketCaps } from '../shared/market-cap-sort.js';
import { marketWeather, weatherTooltip } from '../shared/market-weather.js';
import { WEATHER_ICONS, WEATHER_NEUTRAL } from '../shared/market-weather-icons.js';
import { filterRows, parseFilterTerms } from '../shared/table-filter.js';
// Spec 0047: os botões de Sobrecompra e Sobrevenda passam a filtrar pelo menos 2 ocorrências no Detalhe.
// Spec 0065: os botões de Sobrecomprado e Sobrevendido passam a filtrar pelo menos 1 ocorrência no Detalhe.
import { filterSequentialOccurrences } from '../shared/sequential-occurrences.js';
// Spec 0068: percentuais dos botões de Sobrecomprado e Sobrevendido.
import { overboughtShareTooltip, oversoldShareTooltip, sequentialOccurrencesShare } from '../shared/sequential-share.js';
// Spec 0044: ícones de Sobrecomprado e Sobrevendido.
import { OVERBOUGHT_ICON, OVERSOLD_ICON } from '../shared/overbought-oversold-icons.js';
// Spec 0048: ícone de mola da "Zona de Acumulação".
import { ACCUMULATION_ICON } from '../shared/accumulation-icon.js';
// Spec 0049: percentual do botão de mola "Zona de Acumulação".
import { accumulationShare, accumulationShareTooltip } from '../shared/accumulation-share.js';
import { rowHighlightClass, zoneHighlights, type ZoneHighlights } from '../shared/zone-highlights.js';
import { zoneColor } from '../shared/zone-colors.js';
// Spec 0052: modal do reservatório de zonas, aberto pelo botão de previsão do tempo.
import { bubbleFontSize, layoutReservoir, reservoirEntries, reservoirMeta } from '../shared/reservoir-layout.js';
// Spec 0058: Reservatório de Zona de Acumulação (5 níveis), aberto pelo botão "Zona de Acumulação".
import {
  ACCUMULATION_LEVEL_COUNT,
  ACCUMULATION_LEVEL_LABELS,
  AccumulationLevel,
  accumulationLevel,
  accumulationLevelLabel,
  accumulationReservoirEmptyMessage,
  accumulationReservoirEntries,
  // Spec 0060: destaque do nome em azul escuro quando a cripto está a 1 zona de entrar em sinal (níveis 5 e 1).
  isNearSignalInAccumulationReservoir,
  // Spec 0112: divergência entre a zona atual e as 2 zonas menos ativas (níveis 1 e 5).
  accumulationReservoirDivergence,
  accumulationDivergenceTooltip,
  // Spec 0117: confluência entre a zona atual e as 2 zonas menos ativas (níveis 1 e 5).
  accumulationReservoirConfluence,
  accumulationConfluenceTooltip,
} from '../shared/accumulation-reservoir.js';
// Spec 0055: contorno amarelo nas bolhas do top 10 por marketcap.
import { topMarketCapSymbols } from '../shared/reservoir-top-marketcap.js';
// Spec 0053: cor das bolhas conforme o último movimento entre zonas.
import { movementLabel, ReservoirMovementTracker, Movement } from '../shared/reservoir-movement.js';
import { zoneListRenderKey, zoneListTooltip } from '../shared/zone-activity.js';
import { marketSignal, SIGNAL_ICONS, SIGNAL_TOOLTIPS, MarketSignal } from '../shared/market-signal.js';
import { filterMarketSignals, formatSignalSharePct, marketSignalShare, signalFilterTooltip, syncSignalFilterButton } from '../shared/market-signal-share.js';
import {
  resistanceShareTooltip,
  supportResistanceShare,
  supportShareTooltip,
  filterSupportResistance,
  SR_FILTER_HINT,
  SUPPORT_RESISTANCE_ICONS,
} from '../shared/support-resistance-share.js';
import { BTC_ASSET, splitUsdSymbol } from '../shared/btc-relative.js';
import { applySnapshotToBtcVariationQueue, btcVariationCellTrend, btcVariationSlotValue, BTC_VARIATION_QUEUE_SIZE, createBtcVariationQueueState } from '../shared/btc-variation-queue.js';
// Spec 0093: coluna "Variação Zona" com reservatório por paridade.
import { applySnapshotToZoneVariationMap, createZoneVariationMapState, zoneVariationFillMap, zoneVariationTooltip, type ZoneVariationFlash } from '../shared/zone-variation-reservoir.js';
// Spec 0067: pilha de 5 níveis na coluna "Acumulação".
import { accumulationStackIcon, accumulationStackLevels } from '../shared/accumulation-stack-icon.js';
// Spec 0082: plano cartesiano de zonas e acumulação.
import { LAYERS_ICON } from '../shared/layers-icon.js';
// Spec 0100: gráfico de barras das criptos vs BTC (desde a spec 0102, recortado às Top 50 por marketcap).
import { VS_BTC_CHART_ICON } from '../shared/vs-btc-chart-icon.js';
import {
  topVsBtcEntries,
  computeVsBtcYAxis,
  formatVsBtcBarPct,
  formatVsBtcAxisTick,
  vsBtcChartEmptyMessage,
  vsBtcChartMeta,
  vsBtcBarTooltip,
  vsBtcBarExtremeClass,
} from '../shared/vs-btc-bar-chart.js';
// Spec 0105: reservatório de 3 camadas "Expectativa de Mercado".
import { EXPECTATION_RESERVOIR_ICON } from '../shared/expectation-reservoir-icon.js';
import {
  EXPECTATION_LEVEL_COUNT,
  EXPECTATION_LEVEL_LABELS,
  ExpectationLevel,
  expectationBubbleTooltip,
  expectationDivergenceTooltip,
  expectationReservoirDivergence,
  expectationReservoirEmptyMessage,
  expectationReservoirEntries,
  expectationReservoirMeta,
} from '../shared/expectation-reservoir.js';
// Spec 0097: alarme sonoro automático para sinais bullish e bearish.
import {
  ALARM_SOUND_PATHS,
  createMarketSoundAlarmGate,
  scheduleSoundAlarmBurst,
  type MarketSoundSignal,
} from '../shared/market-sound-alarm.js';
import { zoneChartPoints, zoneChartXRatio, zoneChartPointTooltip, ZONE_CHART_ZONES, type ZoneChartPoint } from '../shared/zone-chart.js';
// Spec 0073: plano cartesiano da Acumulação.
import {
  stackChartPoints,
  stackChartXScale,
  stackChartHighlightX,
  STACK_CHART_UP_HIGHLIGHT_FROM,
  STACK_CHART_UP_HIGHLIGHT_TO,
  stackChartXRatio,
  stackChartYRatio,
  stackChartPointTooltip,
  stackChartEmptyMessage,
  stackChartTopRows,
  stackChartGroupRows,
  stackChartGroupKey,
  stackChartGroupTitle,
  stackChartMeta,
  STACK_CHART_DEFAULT_GROUP,
  type StackChartGroup,
  STACK_CHART_Y_TICKS,
  type StackChartPoint,
} from '../shared/stack-chart.js';
import type { MonitorRow, MonitorSnapshot } from '../shared/monitor-types.js';
import type { SeismApi } from '../shared/bridge-types.js';

declare global {
  interface Window {
    seism: SeismApi;
  }
}

interface RowView {
  tr: HTMLTableRowElement;
  /** Spec 0042: célula da coluna "#" com a posição da linha na lista exibida. */
  index: HTMLTableCellElement;
  symbol: HTMLTableCellElement;
  change: HTMLTableCellElement;
  btc: HTMLTableCellElement;
  zone: HTMLTableCellElement;
  most: HTMLTableCellElement;
  least: HTMLTableCellElement;
  extreme: HTMLTableCellElement;
  /** Spec 0093: célula da coluna "Variação Zona". */
  zoneVar: HTMLTableCellElement;
  zoneVarBox: HTMLDivElement;
  zoneVarWater: HTMLDivElement;
  zoneVarPct: HTMLSpanElement;
  zoneVarShownFlash: ZoneVariationFlash;
  zoneVarShownKey: string | undefined;
  since: HTMLTableCellElement;
  signal: HTMLTableCellElement;
  eye: HTMLTableCellElement;
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const tfSelect = $<HTMLSelectElement>('#timeframe');
const progressBar = $<HTMLDivElement>('#progress-bar');
const progressFill = $<HTMLDivElement>('#progress-fill');
const progressLabel = $<HTMLSpanElement>('#progress-label');
const statusLabel = $<HTMLSpanElement>('#status-label');
const tbody = $<HTMLTableSectionElement>('#rows');
const symbolFilter = $<HTMLInputElement>('#symbol-filter');
const marketCapSortBtn = $<HTMLButtonElement>('#marketcap-sort');
const weatherBox = $<HTMLButtonElement>('#market-weather');
const weatherIcon = $<HTMLSpanElement>('#market-weather-icon');
const weatherPct = $<HTMLSpanElement>('#market-weather-pct');
let weatherLevelShown = -1;
// Spec 0028: percentuais de sinais de compra (Touro) e de venda (Urso), com os mesmos ícones da coluna "Sinal".
const bullBox = $<HTMLButtonElement>('#market-bull');
const bullIcon = $<HTMLSpanElement>('#market-bull-icon');
const bullPct = $<HTMLSpanElement>('#market-bull-pct');
const bearBox = $<HTMLButtonElement>('#market-bear');
const bearIcon = $<HTMLSpanElement>('#market-bear-icon');
const bearPct = $<HTMLSpanElement>('#market-bear-pct');
bullIcon.innerHTML = SIGNAL_ICONS.bull;
bearIcon.innerHTML = SIGNAL_ICONS.bear;
// Spec 0040: percentuais de Suporte e Resistência na extrema direita da linha de status.
const supportBox = $<HTMLButtonElement>('#market-support');
const supportIcon = $<HTMLSpanElement>('#market-support-icon');
const supportPctEl = $<HTMLSpanElement>('#market-support-pct');
const resistanceBox = $<HTMLButtonElement>('#market-resistance');
const resistanceIcon = $<HTMLSpanElement>('#market-resistance-icon');
const resistancePctEl = $<HTMLSpanElement>('#market-resistance-pct');
supportIcon.innerHTML = SUPPORT_RESISTANCE_ICONS.support;
resistanceIcon.innerHTML = SUPPORT_RESISTANCE_ICONS.resistance;
// Spec 0044: botões de Sobrecomprado e Sobrevendido, entre Resistência e a Zona de Acumulação.
const overboughtBtn = $<HTMLButtonElement>('#market-overbought');
const oversoldBtn = $<HTMLButtonElement>('#market-oversold');
$<HTMLSpanElement>('#market-overbought-icon').innerHTML = OVERBOUGHT_ICON;
$<HTMLSpanElement>('#market-oversold-icon').innerHTML = OVERSOLD_ICON;
// Spec 0048: botão de mola "Zona de Acumulação", à esquerda da previsão do tempo; substitui o check-box.
const accumulationBtn = $<HTMLButtonElement>('#market-accumulation');
$<HTMLSpanElement>('#market-accumulation-icon').innerHTML = ACCUMULATION_ICON;
const accumulationPctEl = $<HTMLSpanElement>('#market-accumulation-pct');
// Spec 0068: percentuais à direita dos ícones de Sobrecomprado e Sobrevendido.
const overboughtPctEl = $<HTMLSpanElement>('#market-overbought-pct');
const oversoldPctEl = $<HTMLSpanElement>('#market-oversold-pct');
const tooltip = $<HTMLDivElement>('#tooltip');
const btcQueueBox = $<HTMLDivElement>('#btc-variation-queue');
const btcQueueCells = Array.from(btcQueueBox.querySelectorAll<HTMLSpanElement>('.btc-queue-cell'));

let snapshot: MonitorSnapshot | undefined;
/** Coluna escolhida; undefined = ordem padrão por marketcap decrescente. */
let sortKey: SortKey | undefined;
/** Marketcap por paridade (buscado uma vez pelo processo main); {} até chegar ou se a busca falhou. */
let marketCaps: MarketCaps = {};
let sortDir: SortDir = 'asc';
let hoveredSymbol: string | undefined;
let hoveredAnchor: HTMLElement | undefined;
const views = new Map<string, RowView>();
let currentOrder: string[] = [];
let filterQuery = '';
// Spec 0044: filtros de Sobrecomprado (subida) e Sobrevendido (descida), no lugar do check-box "Sobrecompra/Sobrevenda".
let overboughtOnly = false;
let oversoldOnly = false;
// Spec 0072: filtros dos botões de Suporte e Resistência.
let supportOnly = false;
let resistanceOnly = false;
// Spec 0116: filtros dos botões do Touro e do Urso, só em memória.
let bullOnly = false;
let bearOnly = false;
/** Fila da variação do BTCUSDT (spec 0023). Só muda quando chega um snapshot com nova atualização carregada. */
let btcQueueState = createBtcVariationQueueState();
// Spec 0093: estado da coluna "Variação Zona" de cada paridade.
let zoneVariationState = createZoneVariationMapState();
const ZONE_VAR_FLASHES: ZoneVariationFlash[] = ['high', 'low', 'extreme'];

const noResultsRow = (() => {
  const tr = document.createElement('tr');
  tr.className = 'no-results';
  const td = document.createElement('td');
  td.colSpan = 12;
  td.textContent = 'Nenhuma paridade encontrada';
  tr.appendChild(td);
  return tr;
})();

const EYE_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 5c-5 0-9.27 3.11-11 7 1.73 3.89 6 7 11 7s9.27-3.11 11-7c-1.73-3.89-6-7-11-7zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>';

function fmtPct(v: number, digits = 2, sign = false): string {
  const s = v.toFixed(digits);
  return sign && v > 0 ? '+' + s + '%' : s + '%';
}

function zoneBadge(zone: number): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'zone-badge';
  span.textContent = 'Z' + zone;
  span.style.backgroundColor = zoneColor(zone);
  return span;
}

function createView(symbol: string): RowView {
  const tr = document.createElement('tr');
  tr.dataset.symbol = symbol;
  // Spec 0042: a primeira célula é a numeração "#", à esquerda de "Par". Spec 0093: 12 células, com "Variação Zona".
  const cells = Array.from({ length: 12 }, () => document.createElement('td'));
  cells.forEach((td) => tr.appendChild(td));
  const [idx, sym, change, btc, zone, zoneVar, most, least, extreme, since, signal, eye] = cells;
  zoneVar.className = 'num extreme-var';
  const zoneVarBox = document.createElement('div');
  zoneVarBox.className = 'extreme-reservoir';
  const zoneVarChamber = document.createElement('div');
  zoneVarChamber.className = 'extreme-reservoir-chamber';
  const zoneVarWater = document.createElement('div');
  zoneVarWater.className = 'extreme-reservoir-water extreme-reservoir-water--empty';
  zoneVarChamber.appendChild(zoneVarWater);
  zoneVarBox.appendChild(zoneVarChamber);
  const zoneVarPct = document.createElement('span');
  zoneVarPct.className = 'extreme-reservoir-pct';
  zoneVarPct.textContent = '—';
  const zoneVarWrap = document.createElement('span');
  zoneVarWrap.className = 'extreme-reservoir-cell';
  zoneVarWrap.append(zoneVarBox, zoneVarPct);
  zoneVar.appendChild(zoneVarWrap);
  idx.className = 'col-index num';
  sym.className = 'col-symbol';
  sym.textContent = symbol;
  change.className = 'num';
  btc.className = 'num';
  zone.className = 'center';
  most.className = 'center zone-list';
  least.className = 'center zone-list';
  extreme.className = 'center';
  since.className = 'num';
  signal.className = 'center signal';
  eye.className = 'center';
  return { tr, index: idx, symbol: sym, change, btc, zone, most, least, extreme, zoneVar, zoneVarBox, zoneVarWater, zoneVarPct, zoneVarShownFlash: 'none', zoneVarShownKey: undefined, since, signal, eye };
}

function setText(td: HTMLElement, text: string, cls = ''): void {
  if (td.textContent !== text) td.textContent = text;
  td.dataset.state = cls;
}

/** Células "3 Mais Ativas" / "2 Menos Ativas": um selo colorido por zona (o mesmo da coluna "Zona" e do caminho no "Detalhe"). */
function setZoneList(td: HTMLTableCellElement, zones: readonly number[] | undefined): void {
  const key = zoneListRenderKey(zones);
  if (td.dataset.zones === key && td.childNodes.length > 0) return;
  td.dataset.zones = key;
  if (!key || !zones) {
    td.textContent = '—';
    return;
  }
  const wrap = document.createElement('span');
  wrap.className = 'zone-badges';
  for (const z of zones) wrap.appendChild(zoneBadge(z));
  td.replaceChildren(wrap);
}

/** Spec 0093: atualiza o reservatório da coluna "Variação Zona" da linha. */
function updateZoneVariationCell(v: RowView, row: MonitorRow): void {
  const entry = row.status === 'ok' ? zoneVariationState.entries[row.symbol] : undefined;
  const fill = entry ? entry.positionPct : null;
  const h = (fill === null ? 0 : fill).toFixed(2) + '%';
  if (v.zoneVarWater.style.height !== h) v.zoneVarWater.style.height = h;
  v.zoneVarWater.classList.toggle('extreme-reservoir-water--empty', fill === null || fill === 0);
  const text = fill === null ? '—' : Math.round(fill) + '%';
  if (v.zoneVarPct.textContent !== text) v.zoneVarPct.textContent = text;
  const tip = zoneVariationTooltip(row.symbol, entry);
  if (v.zoneVar.title !== tip) v.zoneVar.title = tip;

  const flash: ZoneVariationFlash = entry ? entry.flash : 'none';
  const key = zoneVariationState.lastUpdateKey;
  const cls = (f: ZoneVariationFlash) => 'extreme-reservoir--flash-' + f;
  if (flash === 'none') {
    for (const f of ZONE_VAR_FLASHES) v.zoneVarBox.classList.remove(cls(f));
  } else if (flash !== v.zoneVarShownFlash || key !== v.zoneVarShownKey) {
    for (const f of ZONE_VAR_FLASHES) v.zoneVarBox.classList.remove(cls(f));
    void v.zoneVarBox.offsetWidth; // reinicia a animação quando o mesmo brilho se repete em novo tick
    v.zoneVarBox.classList.add(cls(flash));
  }
  v.zoneVarShownFlash = flash;
  v.zoneVarShownKey = key;
}

function updateView(v: RowView, row: MonitorRow): void {
  updateZoneVariationCell(v, row);
  // Coluna "Sinal" (entre "Acumulação" e "Detalhe"): sem sinal quando a linha não está ok.
  setSignal(v.signal, marketSignal(row));
  // Spec 0029: fundo da linha verde (sequência subindo) ou vermelho (descendo) enquanto a zona atual integra
  // uma sequência de 5 zonas sequenciais; sem sequência ativa na zona atual, volta ao fundo padrão.
  // Spec 0030: fundo branco (desde a spec 0115) enquanto a zona atual completa ou mantém "Zonas Repetidas 5x".
  // Recalculado a cada atualização e redesenho: sai da situação → fundo padrão; volta a entrar → branco de novo.
  const highlight = rowHighlightClass(row);
  v.tr.className = 'row-' + row.status + (highlight ? ' ' + highlight : '');
  v.tr.title = row.status === 'unavailable' || row.status === 'error' ? row.message ?? '' : '';
  if (row.status !== 'ok') {
    const label = row.status === 'unavailable' ? 'indisponível' : row.status === 'error' ? 'erro' : '…';
    setText(v.change, row.status === 'unavailable' || row.status === 'error' ? label : '…');
    for (const td of [v.zone, v.most, v.least, v.extreme, v.since]) setText(td, row.status === 'loading' ? '…' : '—');
    v.since.dataset.stack = '';
    v.most.dataset.zones = '';
    v.least.dataset.zones = '';
    v.most.title = '';
    v.least.title = '';
    v.change.classList.remove('pos', 'neg');
    setText(v.btc, row.status === 'loading' ? '…' : '—');
    v.btc.classList.remove('pos', 'neg');
    v.btc.title = '';
    v.zone.dataset.zone = '';
    v.extreme.dataset.extreme = '';
    v.eye.replaceChildren();
    return;
  }
  // Variação do dia
  if (row.dailyChangePct === undefined) {
    setText(v.change, '—');
    v.change.classList.remove('pos', 'neg');
  } else {
    setText(v.change, fmtPct(row.dailyChangePct, 2, true));
    v.change.classList.toggle('pos', row.dailyChangePct > 0);
    v.change.classList.toggle('neg', row.dailyChangePct < 0);
  }
  // Variação vs BTC
  updateBtcCell(v.btc, row);
  // Zona atual
  const z = row.zone ?? -1;
  if (v.zone.dataset.zone !== String(z)) {
    v.zone.replaceChildren(z > 0 ? zoneBadge(z) : document.createTextNode('—'));
    v.zone.dataset.zone = String(z);
  }
  // 3 Mais Ativas / 2 Menos Ativas
  setZoneList(v.most, row.mostActiveZones);
  v.most.title = zoneListTooltip(row.mostActiveZones, row.zoneActivity);
  setZoneList(v.least, row.leastActiveZones);
  v.least.title = zoneListTooltip(row.leastActiveZones, row.zoneActivity);
  // Último extremo
  const ex = row.lastExtreme ?? '';
  if (v.extreme.dataset.extreme !== ex) {
    v.extreme.dataset.extreme = ex;
    v.extreme.replaceChildren();
    if (ex) {
      const arrow = document.createElement('span');
      arrow.className = 'arrow ' + (ex === 'top' ? 'up' : 'down');
      arrow.textContent = ex === 'top' ? '▲' : '▼';
      arrow.title = ex === 'top' ? 'último extremo: topo' : 'último extremo: fundo';
      v.extreme.appendChild(arrow);
    }
  }
  // Percentual desde o extremo. Spec 0067: pilha de 5 níveis à esquerda da porcentagem.
  setAccumulationCell(v.since, row.sinceExtremePct);
  // Ícone de visualizar
  if (!v.eye.firstChild) {
    const btn = document.createElement('span');
    btn.className = 'eye';
    btn.dataset.symbol = row.symbol;
    btn.innerHTML = EYE_SVG;
    v.eye.appendChild(btn);
  }
}

/** Spec 0067: célula "Acumulação": pilha de 5 níveis preenchida conforme a porcentagem, com a porcentagem à direita; sem valor, só '—'. */
function setAccumulationCell(td: HTMLTableCellElement, pct: number | undefined): void {
  if (pct === undefined) {
    if (td.dataset.stack !== 'none') {
      td.dataset.stack = 'none';
      setText(td, '—');
    }
    return;
  }
  const levels = accumulationStackLevels(pct);
  const key = pct + '|' + levels;
  if (td.dataset.stack === key) return;
  td.dataset.stack = key;
  const wrap = document.createElement('span');
  wrap.className = 'accumulation-cell';
  const stack = document.createElement('span');
  stack.className = 'accumulation-stack';
  stack.title = levels + ' de 5 níveis';
  stack.innerHTML = accumulationStackIcon(levels);
  const text = document.createElement('span');
  text.className = 'accumulation-pct';
  text.textContent = fmtPct(pct, 1);
  wrap.append(stack, text);
  td.replaceChildren(wrap);
}

/** Célula "Sinal": ícone do Urso (venda) ou do Touro (compra), ou vazia quando a linha não tem sinal. */
function setSignal(td: HTMLTableCellElement, signal: MarketSignal | undefined): void {
  const key = signal ?? '';
  if (td.dataset.signal === key) return;
  td.dataset.signal = key;
  if (!signal) {
    td.replaceChildren();
    td.title = '';
    return;
  }
  td.innerHTML = SIGNAL_ICONS[signal];
  td.title = SIGNAL_TOOLTIPS[signal];
}

/** Coluna "Variação vs BTC": par real (ex.: ETHBTC) ou valor sintético marcado com asterisco. */
function updateBtcCell(td: HTMLTableCellElement, row: MonitorRow): void {
  const pct = row.btcChangePct;
  if (row.btcChangeSource === 'reference' || pct === undefined) {
    setText(td, '—');
    td.classList.remove('pos', 'neg');
    td.title = row.btcChangeSource === 'reference' ? 'BTC é a referência desta coluna' : '';
    return;
  }
  const synthetic = row.btcChangeSource === 'synthetic';
  setText(td, fmtPct(pct, 2, true) + (synthetic ? '*' : ''));
  td.classList.toggle('pos', pct > 0);
  td.classList.toggle('neg', pct < 0);
  if (synthetic) {
    const parts = splitUsdSymbol(row.symbol);
    const quote = parts?.quote ?? 'USDT';
    td.title = 'calculado a partir de ' + row.symbol + '/' + BTC_ASSET + quote + ' (sem par ' + (parts?.base ?? '') + BTC_ASSET + ' na exchange)';
  } else {
    td.title = 'variação do dia do par ' + (row.btcPair ?? '');
  }
}

function renderTooltip(): void {
  if (!hoveredSymbol || !snapshot) {
    tooltip.hidden = true;
    return;
  }
  const row = snapshot.rows.find((r) => r.symbol === hoveredSymbol);
  if (!row || row.status !== 'ok' || !row.path) {
    tooltip.hidden = true;
    return;
  }
  const title = document.createElement('div');
  title.className = 'tt-title';
  const isTop = row.lastExtreme === 'top';
  const count = (row.candlesSinceExtreme ?? 0) + 1;
  title.innerHTML = '';
  const strong = document.createElement('strong');
  strong.textContent = row.symbol + ' · ' + snapshot.timeframe;
  const meta = document.createElement('span');
  meta.className = isTop ? 'up' : 'down';
  meta.textContent = (isTop ? ' ▲ desde o topo' : ' ▼ desde o fundo') + ' · ' + count + ' candle' + (count > 1 ? 's' : '');
  title.append(strong, meta);

  const path = document.createElement('div');
  path.className = 'tt-path';
  // Aura nas zonas que fazem parte de "Zonas Repetidas 5x" e/ou "5 Zonas Sequenciais" (sempre, sem depender dos checkboxes).
  // Spec 0045; spec 0046: contorno azul na sobrecompra (subida) e laranja na sobrevenda (descida); branco na Lateralização
  // e na interseção (zona pivô) que pertence ao mesmo tempo a uma sobrecompra e a uma sobrevenda, ex.: Z5 em
  // Z1, Z2, Z3, Z4, Z5, Z4, Z3, Z2, Z1.
  const highlights = zoneHighlights(row.path);
  row.path.forEach((z, i) => {
    const badge = zoneBadge(z);
    // Spec 0077: contornos aplicados pelo mesmo auxiliar usado no label do plano cartesiano.
    applyZoneAura(badge, i, highlights);
    path.appendChild(badge);
  });
  tooltip.replaceChildren(title, path);
  tooltip.hidden = false;
  positionTooltip();
}

function positionTooltip(): void {
  if (!hoveredAnchor || tooltip.hidden) return;
  const r = hoveredAnchor.getBoundingClientRect();
  const area = document.querySelector('.table-wrap')!.getBoundingClientRect();
  // Âncora saiu da área visível (reordenação ou rolagem): fecha o balão.
  if (!hoveredAnchor.isConnected || r.height === 0 || r.bottom < area.top + 30 || r.top > area.bottom) {
    tooltip.hidden = true;
    return;
  }
  const tw = tooltip.offsetWidth;
  const th = tooltip.offsetHeight;
  let left = r.left - tw - 10;
  if (left < 8) left = Math.min(window.innerWidth - tw - 8, r.right + 10);
  let top = r.top + r.height / 2 - th / 2;
  top = Math.max(8, Math.min(window.innerHeight - th - 8, top));
  tooltip.style.left = left + 'px';
  tooltip.style.top = top + 'px';
}

function renderHeader(): void {
  document.querySelectorAll<HTMLTableCellElement>('th[data-key]').forEach((th) => {
    const ind = th.querySelector('.sort-ind');
    const active = th.dataset.key === sortKey;
    th.classList.toggle('sorted', active);
    if (ind) ind.textContent = active ? (sortDir === 'asc' ? '▲' : '▼') : '';
  });
  const available = hasMarketCaps(marketCaps);
  marketCapSortBtn.disabled = !available;
  marketCapSortBtn.classList.toggle('active', sortKey === undefined && available);
  marketCapSortBtn.setAttribute('aria-pressed', String(sortKey === undefined && available));
  marketCapSortBtn.title = available
    ? 'Ordena da maior para a menor capitalização de mercado (padrão ao abrir o app)'
    : 'Marketcap indisponível (a busca na CoinMarketCap não retornou dados)';
}

function setShareText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function setTip(el: HTMLElement, tip: string): void {
  if (el.title !== tip) {
    el.title = tip;
    el.setAttribute('aria-label', tip);
  }
}

/**
 * Spec 0028: percentuais de Touro (compra) e Urso (venda) da coluna "Sinal", calculados sobre todas as
 * linhas do snapshot, sem considerar os filtros da tabela, como o ícone do tempo do mercado.
 */
function renderSignalShare(rows: readonly MonitorRow[]): void {
  const share = marketSignalShare(rows);
  setShareText(bullPct, formatSignalSharePct(share.bullPct));
  setShareText(bearPct, formatSignalSharePct(share.bearPct));
  bullBox.classList.toggle('neutral', share.total === 0);
  bearBox.classList.toggle('neutral', share.total === 0);
  setTip(bullBox, signalFilterTooltip(share, 'bull', bullOnly));
  setTip(bearBox, signalFilterTooltip(share, 'bear', bearOnly));
}

/**
 * Spec 0040: percentuais de Suporte e Resistência, calculados sobre todas as linhas do snapshot,
 * sem considerar os filtros da tabela, como os percentuais de Touro e Urso.
 */
function renderSupportResistance(rows: readonly MonitorRow[]): void {
  const share = supportResistanceShare(rows);
  setShareText(supportPctEl, formatSignalSharePct(share.supportPct));
  setShareText(resistancePctEl, formatSignalSharePct(share.resistancePct));
  supportBox.classList.toggle('neutral', share.total === 0);
  resistanceBox.classList.toggle('neutral', share.total === 0);
  const hint = share.total === 0 ? '' : SR_FILTER_HINT;
  setTip(supportBox, supportShareTooltip(share) + hint);
  setTip(resistanceBox, resistanceShareTooltip(share) + hint);
}

/**
 * Spec 0049: percentual da Zona de Acumulação, calculado sobre todas as linhas do snapshot,
 * sem considerar os filtros da tabela.
 */
/** Spec 0068: percentuais de Sobrecomprado e Sobrevendido, calculados sobre todas as linhas ok do snapshot. */
function renderDirectionShare(rows: readonly MonitorRow[]): void {
  const share = sequentialOccurrencesShare(rows);
  setShareText(overboughtPctEl, formatSignalSharePct(share.overboughtPct));
  setShareText(oversoldPctEl, formatSignalSharePct(share.oversoldPct));
  overboughtBtn.classList.toggle('neutral', share.total === 0);
  oversoldBtn.classList.toggle('neutral', share.total === 0);
  setTip(overboughtBtn, overboughtShareTooltip(share));
  setTip(oversoldBtn, oversoldShareTooltip(share));
}

function renderAccumulation(rows: readonly MonitorRow[]): void {
  const share = accumulationShare(rows);
  setShareText(accumulationPctEl, formatSignalSharePct(share.accumulationPct));
  accumulationBtn.classList.toggle('neutral', share.total === 0);
  setTip(accumulationBtn, accumulationShareTooltip(share));
}

/** Ícone de tempo do mercado: calculado sobre todas as linhas do snapshot, sem considerar os filtros. */
function renderWeather(rows: readonly MonitorRow[]): void {
  const w = marketWeather(rows);
  if (w.level !== weatherLevelShown) {
    weatherLevelShown = w.level;
    if (w.level === 0) weatherIcon.textContent = WEATHER_NEUTRAL;
    else weatherIcon.innerHTML = WEATHER_ICONS[w.level];
    weatherBox.classList.toggle('neutral', w.level === 0);
  }
  const pct = w.percent === undefined ? '' : Math.round(w.percent) + '%';
  if (weatherPct.textContent !== pct) weatherPct.textContent = pct;
  const tip = weatherTooltip(w);
  if (weatherBox.title !== tip) {
    weatherBox.title = tip;
    weatherBox.setAttribute('aria-label', tip);
  }
}

/**
 * Fila da variação do BTCUSDT: chamada só quando um snapshot chega do processo principal.
 * O módulo compartilhado decide se o snapshot é uma nova atualização concluída (fim de carga ou ciclo
 * periódico) e ignora snapshots parciais da carga e repetições do mesmo estado.
 * Redesenhos por filtro, busca, ordenação ou marketcap não passam por aqui.
 */
function updateBtcVariationQueue(snap: MonitorSnapshot): void {
  const next = applySnapshotToBtcVariationQueue(btcQueueState, snap);
  if (next === btcQueueState) return;
  btcQueueState = next;
  renderBtcVariationQueue();
}

/** Desenha as 15 posições: índice 0 = extremo esquerdo (mais antigo), índice 14 = extremo direito (mais recente). */
function renderBtcVariationQueue(): void {
  const queue = btcQueueState.queue;
  const filled = queue.filter((slot) => slot !== null).length;
  btcQueueCells.forEach((cell, i) => {
    const slot = queue[i] ?? null;
    const v = btcVariationSlotValue(slot);
    const text = v === null ? '' : fmtPct(v, 2, true);
    if (cell.textContent !== text) cell.textContent = text;
    cell.classList.toggle('pos', v !== null && v > 0);
    cell.classList.toggle('neg', v !== null && v < 0);
    const isLatest = i === BTC_VARIATION_QUEUE_SIZE - 1 && v !== null;
    cell.classList.toggle('latest', isLatest);
    // Specs 0024 e 0026: fundo verde se melhorou e vermelho se piorou em relação à última atualização
    // coletada antes deste item. A tendência fica gravada no item e o acompanha até o índice 0.
    const trend = btcVariationCellTrend(queue, i);
    cell.classList.toggle('btc-q-up', trend === 'up');
    cell.classList.toggle('btc-q-down', trend === 'down');
    const position = i + 1 + '/' + BTC_VARIATION_QUEUE_SIZE;
    if (v === null || slot === null) {
      cell.title = 'Posição ' + position + ': vazia';
    } else {
      const age = BTC_VARIATION_QUEUE_SIZE - 1 - i;
      const when = isLatest ? 'mais recente' : age === filled - 1 ? 'mais antigo' : age + ' atualizações atrás';
      // Valor anterior gravado no próprio item, disponível mesmo quando ele chega à primeira coluna.
      const prev = slot.previousValue;
      let tendency = '';
      if (prev !== null) {
        const prevText = fmtPct(prev, 2, true);
        tendency = trend === 'up' ? '; melhora em relação à anterior (' + prevText + ')'
          : trend === 'down' ? '; piora em relação à anterior (' + prevText + ')'
          : '; estável em relação à anterior (' + prevText + ')';
      }
      cell.title = 'Posição ' + position + ' (' + when + '): variação do BTCUSDT ' + text + tendency;
    }
  });
}

function render(): void {
  try {
    renderUnsafe();
  } catch (err) {
    console.error('Falha ao desenhar a tabela:', err);
    statusLabel.textContent = 'Erro na tela: ' + String(err);
  }
}

function renderUnsafe(): void {
  if (!snapshot) return;
  const snap = snapshot;
  // Spec 0093: a coluna "Variação Zona" de cada paridade acompanha cada atualização concluída.
  zoneVariationState = applySnapshotToZoneVariationMap(zoneVariationState, snap);
  // Combobox
  if (tfSelect.options.length !== snap.timeframes.length) {
    tfSelect.replaceChildren(
      ...snap.timeframes.map((tf) => {
        const o = document.createElement('option');
        o.value = tf;
        o.textContent = tf;
        return o;
      }),
    );
  }
  if (tfSelect.value !== snap.timeframe) tfSelect.value = snap.timeframe;

  // Barra de progresso
  const { done, total } = snap.progress;
  const pct = total ? (done / total) * 100 : 0;
  progressFill.style.width = pct.toFixed(1) + '%';
  progressBar.classList.toggle('complete', !snap.loading);
  progressLabel.textContent = snap.loading ? 'Carregando ' + done + '/' + total : done + '/' + total + ' carregadas';
  // Spec 0042: sem as contagens "N ok", "N indisponíveis" e "N candles"; a numeração "#" da tabela mostra quantas criptos estão listadas.
  const err = snap.rows.filter((r) => r.status === 'error').length;
  const parts: string[] = [];
  if (err) parts.push(err + ' com erro');
  parts.push('atualização a cada ' + snap.pollIntervalSeconds + ' s');
  if (snap.lastCycleAt) parts.push('último ciclo ' + new Date(snap.lastCycleAt).toLocaleTimeString());
  if (snap.pausedUntil) parts.push('⏸ pausa por limite da exchange até ' + new Date(snap.pausedUntil).toLocaleTimeString());
  statusLabel.textContent = parts.join(' · ');

  // Linhas
  for (const row of snap.rows) {
    let v = views.get(row.symbol);
    if (!v) {
      v = createView(row.symbol);
      views.set(row.symbol, v);
    }
    updateView(v, row);
  }
  // Tempo do mercado (todas as paridades, independente dos filtros).
  renderWeather(snap.rows);
  // Spec 0052: com o modal aberto, o reservatório acompanha cada atualização.
  if (reservoirOpen) renderReservoir(false);
  // Spec 0058: com o modal da Zona de Acumulação aberto, o reservatório de 5 níveis acompanha cada atualização.
  if (accOpen) renderAccumulationReservoir();
  // Spec 0073: com o modal aberto, o plano cartesiano acompanha cada atualização.
  if (stackChartOpen) renderStackChart();
  // Spec 0082: com o modal aberto, o plano de zonas acompanha cada atualização.
  if (zoneChartOpen) renderZoneChart();
  // Spec 0100: com o modal aberto, o gráfico Top 50 Marketcap vs BTC acompanha cada atualização.
  if (vsBtcChartOpen) renderVsBtcChart();
  // Spec 0105: com o modal aberto, o reservatório de Expectativa de Mercado acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
  renderSignalShare(snap.rows);
  // Suporte e Resistência na linha de status (todas as paridades, independente dos filtros).
  renderSupportResistance(snap.rows);
  // Zona de Acumulação na linha de status (todas as paridades, independente dos filtros).
  renderAccumulation(snap.rows);
  // Sobrecomprado e Sobrevendido na linha de status (todas as paridades, independente dos filtros).
  renderDirectionShare(snap.rows);
  syncDirectionButtons();
  syncSupportResistanceButtons();
  syncSignalFilterButtons();
  // Ordena e depois filtra a lista já ordenada pelo texto atual da busca.
  // Sem coluna escolhida, vale a ordem por marketcap decrescente (sem marketcap: ordem atual).
  const ordered = sortKey ? sortRows(snap.rows, sortKey, sortDir, zoneVariationFillMap(zoneVariationState)) : sortByMarketCap(snap.rows, marketCaps);
  const textFiltered = filterRows(ordered, filterQuery);
  // Spec 0092: a etapa de filtragem da Lateralização foi removida junto com o botão.
  // Spec 0044: Sobrecomprado e/ou Sobrevendido (OU entre eles), em interseção com os demais filtros.
  const sequentialFiltered = filterSequentialOccurrences(textFiltered, overboughtOnly, oversoldOnly);
  // Spec 0072: Suporte e/ou Resistência (OU entre eles), em interseção com os demais filtros.
  const srFiltered = filterSupportResistance(sequentialFiltered, supportOnly, resistanceOnly);
  // Spec 0058: o botão "Zona de Acumulação" não filtra mais a tabela; ele abre o Reservatório de Zona de Acumulação.
  // Spec 0116: Touro e/ou Urso (OU entre eles), última etapa da filtragem da tabela principal.
  const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);
  const filterActive = parseFilterTerms(filterQuery).length > 0 || overboughtOnly || oversoldOnly || supportOnly || resistanceOnly || bullOnly || bearOnly;
  const noResults = visible.length === 0 && filterActive;
  const order = noResults ? ['\u0000no-results'] : visible.map((r) => r.symbol);
  if (order.join('|') !== currentOrder.join('|')) {
    const frag = document.createDocumentFragment();
    if (noResults) frag.appendChild(noResultsRow);
    else for (const s of order) frag.appendChild(views.get(s)!.tr);
    // Substitui o conteúdo para remover as linhas ocultadas pelo filtro.
    tbody.replaceChildren(frag);
    currentOrder = order;
  }
  // Spec 0098: a coluna "#" mostra a posição original por marketcap no snapshot completo (spec 0042 numerava
  // as linhas exibidas 1..N), preservada com filtros ou ordenação por outra coluna. Refeita a cada desenho.
  // A linha "Nenhuma paridade encontrada" não é numerada.
  const marketCapRanks = marketCapRankMap(snap.rows, marketCaps);
  if (!noResults) {
    visible.forEach((row, i) => {
      const cell = views.get(row.symbol)!.index;
      const text = String(marketCapRanks.get(row.symbol) ?? i + 1);
      if (cell.textContent !== text) cell.textContent = text;
    });
  }
  if (hoveredSymbol && !order.includes(hoveredSymbol)) {
    hoveredSymbol = undefined;
    hoveredAnchor = undefined;
    tooltip.hidden = true;
  }
  renderHeader();
  renderTooltip();
}

// Ordenação: clique no cabeçalho alterna crescente/decrescente.
document.querySelectorAll<HTMLTableCellElement>('th[data-key]').forEach((th) => {
  th.addEventListener('click', () => {
    const key = th.dataset.key as SortKey;
    if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    else {
      sortKey = key;
      sortDir = key === 'symbol' ? 'asc' : 'desc';
    }
    render();
  });
});

// Botão "Ordem por marketcap": limpa a coluna escolhida e volta à ordem padrão.
marketCapSortBtn.addEventListener('click', () => {
  sortKey = undefined;
  render();
});

// Tooltip do caminho das zonas.
tbody.addEventListener('mouseover', (e) => {
  const eye = (e.target as HTMLElement).closest<HTMLElement>('.eye');
  if (!eye) return;
  hoveredSymbol = eye.dataset.symbol;
  hoveredAnchor = eye;
  renderTooltip();
});
tbody.addEventListener('mouseout', (e) => {
  const eye = (e.target as HTMLElement).closest<HTMLElement>('.eye');
  if (!eye) return;
  const to = e.relatedTarget as Node | null;
  if (to && eye.contains(to)) return;
  hoveredSymbol = undefined;
  hoveredAnchor = undefined;
  tooltip.hidden = true;
});
window.addEventListener('scroll', positionTooltip, true);

// Filtro por paridade: aplica a cada digitação, sem debounce.
symbolFilter.addEventListener('input', () => {
  filterQuery = symbolFilter.value;
  render();
});

/** Spec 0044: deixa aria-pressed e a classe active dos botões de direção coerentes com os filtros. */
function syncDirectionButtons(): void {
  overboughtBtn.setAttribute('aria-pressed', String(overboughtOnly));
  overboughtBtn.classList.toggle('active', overboughtOnly);
  oversoldBtn.setAttribute('aria-pressed', String(oversoldOnly));
  oversoldBtn.classList.toggle('active', oversoldOnly);
}

/** Spec 0072: deixa aria-pressed e a classe active dos botões de Suporte e Resistência coerentes com os filtros. */
function syncSupportResistanceButtons(): void {
  supportBox.setAttribute('aria-pressed', String(supportOnly));
  supportBox.classList.toggle('active', supportOnly);
  resistanceBox.setAttribute('aria-pressed', String(resistanceOnly));
  resistanceBox.classList.toggle('active', resistanceOnly);
}

// Spec 0072: botão de Suporte: cada clique liga ou desliga o filtro das paridades em Suporte.
supportBox.addEventListener('click', () => {
  supportOnly = !supportOnly;
  syncSupportResistanceButtons();
  render();
});

// Spec 0072: botão de Resistência: cada clique liga ou desliga o filtro das paridades em Resistência.
resistanceBox.addEventListener('click', () => {
  resistanceOnly = !resistanceOnly;
  syncSupportResistanceButtons();
  render();
});

/** Spec 0116: deixa aria-pressed, a classe active e as dicas dos botões do Touro e do Urso coerentes com os filtros. */
function syncSignalFilterButtons(): void {
  syncSignalFilterButton(bullBox, bullOnly);
  syncSignalFilterButton(bearBox, bearOnly);
  if (snapshot) {
    const share = marketSignalShare(snapshot.rows);
    setTip(bullBox, signalFilterTooltip(share, 'bull', bullOnly));
    setTip(bearBox, signalFilterTooltip(share, 'bear', bearOnly));
  } else {
    setTip(bullBox, signalFilterTooltip(undefined, 'bull', bullOnly));
    setTip(bearBox, signalFilterTooltip(undefined, 'bear', bearOnly));
  }
}

// Spec 0116: botão do Touro: cada clique liga ou desliga o filtro das criptos com sinal de compra.
bullBox.addEventListener('click', () => {
  bullOnly = !bullOnly;
  syncSignalFilterButtons();
  render();
});

// Spec 0116: botão do Urso: cada clique liga ou desliga o filtro das criptos com sinal de venda.
bearBox.addEventListener('click', () => {
  bearOnly = !bearOnly;
  syncSignalFilterButtons();
  render();
});

// Spec 0044: ícone clicável de Sobrecomprado: cada clique liga ou desliga o filtro das subidas.
overboughtBtn.addEventListener('click', () => {
  overboughtOnly = !overboughtOnly;
  syncDirectionButtons();
  render();
});

// Spec 0044: ícone clicável de Sobrevendido: cada clique liga ou desliga o filtro das descidas.
oversoldBtn.addEventListener('click', () => {
  oversoldOnly = !oversoldOnly;
  syncDirectionButtons();
  render();
});


// Troca de tempo gráfico.
tfSelect.addEventListener('change', () => {
  // Spec 0097: troca de tempo gráfico cancela a rajada sonora em andamento.
  cancelMarketSoundAlarmBurst();
  void window.seism.setTimeframe(tfSelect.value);
});

/**
 * Spec 0097: alarme sonoro bullish/bearish. Avaliado só com a carga completa do snapshot, sobre todas as linhas
 * (sem filtros da tabela). Após um acionamento, 10 minutos sem verificação (pausa compartilhada).
 */
const marketSoundAlarmGate = createMarketSoundAlarmGate();
let cancelSoundAlarmBurst: (() => void) | undefined;

function cancelMarketSoundAlarmBurst(): void {
  cancelSoundAlarmBurst?.();
  cancelSoundAlarmBurst = undefined;
}

function playMarketSoundAlarm(signal: MarketSoundSignal): void {
  cancelMarketSoundAlarmBurst();
  cancelSoundAlarmBurst = scheduleSoundAlarmBurst(() => {
    try {
      const audio = new Audio(ALARM_SOUND_PATHS[signal]);
      void audio.play()?.catch(() => {});
    } catch {
      // Falha ao criar/reproduzir o áudio não deve interromper a interface.
    }
  });
}

function checkMarketSoundAlarm(snap: MonitorSnapshot): void {
  const { done, total } = snap.progress;
  if (snap.loading || total <= 0 || done < total) return;
  const signal = marketSoundAlarmGate.check(snap.rows, Date.now());
  if (signal) playMarketSoundAlarm(signal);
}

window.seism.onSnapshot((snap) => {
  snapshot = snap;
  updateBtcVariationQueue(snap);
  trackReservoirMovement(snap);
  render();
  checkMarketSoundAlarm(snap);
});
// Marketcap: pedido uma única vez; ao chegar, a tabela é redesenhada na ordem por marketcap.
void window.seism
  .getMarketCaps()
  .then((caps) => {
    marketCaps = caps ?? {};
    // Spec 0055: com o modal aberto, o top 10 do reservatório acompanha o marketcap.
    if (reservoirOpen) renderReservoir(false);
    // Spec 0058: com o modal aberto, o top 10 do Reservatório de Zona de Acumulação acompanha o marketcap.
    if (accOpen) renderAccumulationReservoir();
  // Spec 0073: com o modal aberto, o plano cartesiano acompanha cada atualização.
  if (stackChartOpen) renderStackChart();
  // Spec 0082: com o modal aberto, o plano de zonas acompanha cada atualização.
  if (zoneChartOpen) renderZoneChart();
  // Spec 0100: com o modal aberto, o gráfico Top 50 Marketcap vs BTC acompanha cada atualização.
  if (vsBtcChartOpen) renderVsBtcChart();
  // Spec 0105: com o modal aberto, o reservatório de Expectativa de Mercado acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
    render();
  })
  .catch((err) => console.error('Falha ao obter o marketcap:', err));
void window.seism.getSnapshot().then((snap) => {
  if (!snapshot) {
    snapshot = snap;
    updateBtcVariationQueue(snap);
    trackReservoirMovement(snap);
    render();
  }
});

// ---------------------------------------------------------------------------
// Spec 0052: modal do reservatório de zonas (botão de previsão do tempo).
// ---------------------------------------------------------------------------
const reservoirBackdrop = $<HTMLDivElement>('#reservoir-backdrop');
const reservoirCloseBtn = $<HTMLButtonElement>('#reservoir-close');
const reservoirMetaEl = $<HTMLSpanElement>('#reservoir-meta');
const reservoirBody = $<HTMLDivElement>('#reservoir-body');
let reservoirOpen = false;
let reservoirTank: HTMLDivElement | undefined;
let reservoirBubbles: HTMLDivElement | undefined;
const reservoirCountEls = new Map<number, HTMLElement>();
/** Bolhas existentes, por símbolo: o mesmo elemento é reaproveitado e desliza até a nova posição. */
const bubbleEls = new Map<string, HTMLDivElement>();

function buildReservoir(): void {
  if (reservoirTank) return;
  const tank = document.createElement('div');
  tank.id = 'reservoir-tank';
  tank.className = 'reservoir-tank';
  const zones = document.createElement('div');
  zones.className = 'reservoir-zones';
  for (let z = 8; z >= 1; z--) {
    const band = document.createElement('div');
    band.className = 'reservoir-zone';
    band.dataset.zone = String(z);
    const side = document.createElement('div');
    side.className = 'reservoir-side';
    const label = document.createElement('span');
    label.className = 'reservoir-label';
    label.style.color = zoneColor(z);
    label.textContent = 'Z' + z;
    const count = document.createElement('span');
    count.className = 'reservoir-count';
    count.textContent = '0';
    side.append(label, count);
    band.append(side);
    zones.append(band);
    reservoirCountEls.set(z, count);
  }
  const bubbles = document.createElement('div');
  bubbles.id = 'reservoir-bubbles';
  bubbles.className = 'reservoir-bubbles';
  tank.append(zones, bubbles);
  reservoirBody.append(tank);
  reservoirTank = tank;
  reservoirBubbles = bubbles;
}

function zoneBorder(zone: number): string {
  return zoneColor(zone).replace('rgb(', 'rgba(').replace(')', ', 0.75)');
}

/**
 * Redesenha o reservatório com o último snapshot. As bolhas que já existem só recebem
 * a nova posição (transform), então deslizam da posição atual até a nova.
 */
function renderReservoir(animateNew: boolean): void {
  if (!snapshot) return;
  buildReservoir();
  const tank = reservoirTank!;
  const layer = reservoirBubbles!;
  const snap = snapshot;
  const entries = reservoirEntries(snap.rows);
  // Spec 0055: top 10 por marketcap entre as criptos do reservatório.
  const topMarketCap = topMarketCapSymbols(snap.rows, marketCaps);
  const meta = reservoirMeta(snap.timeframe, entries.length, snap.lastCycleAt);
  if (reservoirMetaEl.textContent !== meta) reservoirMetaEl.textContent = meta;
  const width = tank.clientWidth;
  const height = tank.clientHeight;
  if (!(width > 0) || !(height > 0)) return;
  const layout = layoutReservoir(entries, { width, height });
  for (let z = 1; z <= 8; z++) {
    const el = reservoirCountEls.get(z)!;
    const text = String(layout.counts[z - 1]);
    if (el.textContent !== text) el.textContent = text;
  }
  const seen = new Set<string>();
  for (const b of layout.bubbles) {
    seen.add(b.symbol);
    let el = bubbleEls.get(b.symbol);
    const isNew = !el;
    if (!el) {
      el = document.createElement('div');
      el.className = 'reservoir-bubble';
      el.dataset.symbol = b.symbol;
      const span = document.createElement('span');
      el.append(span);
      bubbleEls.set(b.symbol, el);
    }
    const size = b.d + 'px';
    if (el.style.width !== size) {
      el.style.width = size;
      el.style.height = size;
    }
    const fs = bubbleFontSize(b.label, b.d) + 'px';
    if (el.style.fontSize !== fs) el.style.fontSize = fs;
    // Spec 0053: verde se o último movimento foi de subida, vermelho se foi de queda.
    const movement = movementTracker.movementOf(b.symbol);
    applyBubbleMovement(el, movement, b.zone);
    const span = el.firstElementChild as HTMLElement;
    if (span.textContent !== b.label) span.textContent = b.label;
    const isTop = topMarketCap.has(b.symbol);
    el.classList.toggle('reservoir-bubble--top10', isTop);
    const tip = b.symbol + ' · Z' + b.zone + ' · ' + movementLabel(movement) + (isTop ? ' · Top 10 por marketcap' : '');
    if (el.title !== tip) el.title = tip;
    const tr = 'translate3d(' + b.x.toFixed(1) + 'px, ' + b.y.toFixed(1) + 'px, 0)';
    if (el.style.transform !== tr) el.style.transform = tr;
    if (isNew) {
      if (animateNew) {
        el.classList.add('entering');
        el.addEventListener('animationend', () => el!.classList.remove('entering'), { once: true });
      }
      layer.append(el);
    }
  }
  for (const [symbol, el] of bubbleEls) {
    if (!seen.has(symbol)) {
      el.remove();
      bubbleEls.delete(symbol);
    }
  }
}

function openReservoir(): void {
  reservoirOpen = true;
  reservoirBackdrop.hidden = false;
  buildReservoir();
  renderReservoir(false);
  reservoirCloseBtn.focus();
}

function closeReservoir(): void {
  if (!reservoirOpen) return;
  reservoirOpen = false;
  reservoirBackdrop.hidden = true;
  weatherBox.focus();
}

weatherBox.addEventListener('click', () => openReservoir());
reservoirCloseBtn.addEventListener('click', () => closeReservoir());
reservoirBackdrop.addEventListener('click', (ev) => {
  if (ev.target === reservoirBackdrop) closeReservoir();
});
document.addEventListener('keydown', (ev) => {
  if (reservoirOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeReservoir();
  }
});
window.addEventListener('resize', () => {
  if (reservoirOpen) renderReservoir(false);
});

// Spec 0053: acompanhamento do último movimento, atualizado a cada snapshot novo, mesmo com o modal fechado.
const movementTracker = new ReservoirMovementTracker();

function trackReservoirMovement(snap: MonitorSnapshot): void {
  movementTracker.setTimeframe(snap.timeframe);
  movementTracker.update(snap.rows);
}

const MOVEMENT_CLASSES: Record<Movement, string> = {
  up: 'reservoir-bubble--up',
  down: 'reservoir-bubble--down',
  neutral: 'reservoir-bubble--neutral',
};

function applyBubbleMovement(el: HTMLElement, movement: Movement, zone: number): void {
  for (const m of ['up', 'down', 'neutral'] as Movement[]) {
    el.classList.toggle(MOVEMENT_CLASSES[m], m === movement);
  }
  // Neutra: borda na cor da zona. Verde/vermelha: a cor da borda vem da classe.
  const border = movement === 'neutral' ? zoneBorder(zone) : '';
  if (el.style.borderColor !== border) el.style.borderColor = border;
}

// ---------------------------------------------------------------------------
// Spec 0058: modal do Reservatório de Zona de Acumulação (5 níveis), aberto pelo botão "Zona de Acumulação".
// Mesmo padrão do reservatório de zonas (spec 0052): mesmo visual, mesmo posicionamento (layoutReservoir com 5 faixas),
// mesmas cores pelo último movimento e mesmo contorno do top 10 por marketcap.
// ---------------------------------------------------------------------------
const accBackdrop = $<HTMLDivElement>('#accumulation-reservoir-backdrop');
const accCloseBtn = $<HTMLButtonElement>('#accumulation-reservoir-close');
const accMetaEl = $<HTMLSpanElement>('#accumulation-reservoir-meta');
const accBody = $<HTMLDivElement>('#accumulation-reservoir-body');
let accOpen = false;
let accTank: HTMLDivElement | undefined;
let accEmpty: HTMLDivElement | undefined;
const accCountEls = new Map<number, HTMLElement>();
/** Círculos existentes, por símbolo: o mesmo elemento é reaproveitado e desliza até a nova posição. */
const accBubbleEls = new Map<string, HTMLDivElement>();

/** Largura da coluna de rótulos dos níveis ("Nível 5", "Acima", contagem). */
const ACCUMULATION_LABEL_WIDTH = 84;

function buildAccumulationReservoir(): void {
  if (accTank) return;
  const tank = document.createElement('div');
  tank.id = 'accumulation-reservoir-tank';
  tank.className = 'reservoir-tank';
  const levels = document.createElement('div');
  levels.className = 'reservoir-zones';
  for (let level = ACCUMULATION_LEVEL_COUNT; level >= 1; level--) {
    const info = ACCUMULATION_LEVEL_LABELS[level as AccumulationLevel];
    const band = document.createElement('div');
    band.className = 'reservoir-zone';
    band.dataset.level = String(level);
    band.title = info.tip;
    const side = document.createElement('div');
    side.className = 'reservoir-side accumulation-reservoir-side';
    const name = document.createElement('span');
    name.className = 'accumulation-reservoir-name';
    name.textContent = info.name;
    const short = document.createElement('span');
    short.className = 'accumulation-reservoir-short';
    short.textContent = info.short;
    const count = document.createElement('span');
    count.className = 'reservoir-count';
    count.textContent = '0';
    side.append(name, short, count);
    band.append(side);
    levels.append(band);
    accCountEls.set(level, count);
  }
  const bubbles = document.createElement('div');
  bubbles.id = 'accumulation-reservoir-bubbles';
  bubbles.className = 'reservoir-bubbles';
  tank.append(levels, bubbles);
  const empty = document.createElement('div');
  empty.id = 'accumulation-reservoir-empty';
  empty.className = 'reservoir-empty';
  empty.hidden = true;
  accBody.append(tank, empty);
  accTank = tank;
  accEmpty = empty;
}

function showAccumulationEmpty(message: string | undefined): void {
  const empty = accEmpty!;
  const tank = accTank!;
  if (message === undefined) {
    if (!empty.hidden) empty.hidden = true;
    if (tank.hidden) tank.hidden = false;
    return;
  }
  if (empty.textContent !== message) empty.textContent = message;
  if (empty.hidden) empty.hidden = false;
  if (!tank.hidden) tank.hidden = true;
}

/** Redesenha o Reservatório de Zona de Acumulação com o último snapshot. */
function renderAccumulationReservoir(): void {
  buildAccumulationReservoir();
  const tank = accTank!;
  const layer = tank.querySelector<HTMLDivElement>('.reservoir-bubbles')!;
  if (!snapshot) {
    showAccumulationEmpty(accumulationReservoirEmptyMessage(true));
    return;
  }
  const snap = snapshot;
  const entries = accumulationReservoirEntries(snap.rows);
  const meta = reservoirMeta(snap.timeframe, entries.length, snap.lastCycleAt);
  if (accMetaEl.textContent !== meta) accMetaEl.textContent = meta;
  if (entries.length === 0) {
    showAccumulationEmpty(accumulationReservoirEmptyMessage(snap.loading));
    for (const el of accBubbleEls.values()) el.remove();
    accBubbleEls.clear();
    return;
  }
  showAccumulationEmpty(undefined);
  const width = tank.clientWidth;
  const height = tank.clientHeight;
  if (!(width > 0) || !(height > 0)) return;
  // Spec 0064: o contorno amarelo marca apenas as criptos que pertencem ao top 10 geral por marketcap da tabela
  // (todas as linhas de snap.rows), igual ao reservatório de 8 zonas; posições da 11ª em diante não são promovidas.
  const topMarketCap = topMarketCapSymbols(snap.rows, marketCaps);
  const layout = layoutReservoir(entries, { width, height }, ACCUMULATION_LEVEL_COUNT, ACCUMULATION_LABEL_WIDTH);
  for (let level = 1; level <= ACCUMULATION_LEVEL_COUNT; level++) {
    const el = accCountEls.get(level)!;
    const text = String(layout.counts[level - 1]);
    if (el.textContent !== text) el.textContent = text;
  }
  const zoneOf = new Map(snap.rows.map((r) => [r.symbol, r.zone ?? 0]));
  // Spec 0060: linha do snapshot atual por símbolo, para avaliar o destaque de proximidade de sinal.
  const rowOf = new Map(snap.rows.map((r) => [r.symbol, r]));
  const seen = new Set<string>();
  for (const b of layout.bubbles) {
    seen.add(b.symbol);
    let el = accBubbleEls.get(b.symbol);
    if (!el) {
      el = document.createElement('div');
      el.className = 'reservoir-bubble';
      el.dataset.symbol = b.symbol;
      el.append(document.createElement('span'));
      accBubbleEls.set(b.symbol, el);
      layer.append(el);
    }
    const size = b.d + 'px';
    if (el.style.width !== size) {
      el.style.width = size;
      el.style.height = size;
    }
    const fs = bubbleFontSize(b.label, b.d) + 'px';
    if (el.style.fontSize !== fs) el.style.fontSize = fs;
    const movement = movementTracker.movementOf(b.symbol);
    const zone = zoneOf.get(b.symbol) ?? 0;
    applyBubbleMovement(el, movement, zone);
    const span = el.firstElementChild as HTMLElement;
    if (span.textContent !== b.label) span.textContent = b.label;
    const isTop = topMarketCap.has(b.symbol);
    el.classList.toggle('reservoir-bubble--top10', isTop);
    // Spec 0060: nome em azul escuro e dica complementar quando a cripto está a 1 zona de entrar em sinal.
    const row = rowOf.get(b.symbol);
    const isNearSignal = row !== undefined && isNearSignalInAccumulationReservoir(row);
    el.classList.toggle('reservoir-bubble--near-signal', isNearSignal);
    // Spec 0112: recalculada a cada renderização, pois o círculo é reaproveitado.
    const divergence = row !== undefined ? accumulationReservoirDivergence(row) : undefined;
    el.classList.toggle('reservoir-bubble--divergence', divergence !== undefined);
    // Spec 0117: recalculada a cada renderização, pois o círculo é reaproveitado.
    const confluence = row !== undefined ? accumulationReservoirConfluence(row) : undefined;
    el.classList.toggle('reservoir-bubble--confluence', confluence !== undefined);
    const level = b.zone as AccumulationLevel;
    const tip =
      b.symbol + ' · Z' + zone + ' · ' + accumulationLevelLabel(level) + ' · ' + movementLabel(movement) +
      (isTop ? ' · Top 10 por marketcap' : '') +
      (isNearSignal ? (level === 5 ? ' · A 1 zona de sinal de compra' : ' · A 1 zona de sinal de venda') : '') +
      accumulationDivergenceTooltip(divergence) +
      accumulationConfluenceTooltip(confluence);
    if (el.title !== tip) el.title = tip;
    const tr = 'translate3d(' + b.x.toFixed(1) + 'px, ' + b.y.toFixed(1) + 'px, 0)';
    if (el.style.transform !== tr) el.style.transform = tr;
  }
  for (const [symbol, el] of accBubbleEls) {
    if (!seen.has(symbol)) {
      el.remove();
      accBubbleEls.delete(symbol);
    }
  }
}

function openAccumulationReservoir(): void {
  accOpen = true;
  accBackdrop.hidden = false;
  buildAccumulationReservoir();
  renderAccumulationReservoir();
  accCloseBtn.focus();
}

function closeAccumulationReservoir(): void {
  if (!accOpen) return;
  accOpen = false;
  accBackdrop.hidden = true;
  accumulationBtn.focus();
}

// Spec 0058: o botão "Zona de Acumulação" abre o reservatório em vez de filtrar a tabela.
accumulationBtn.addEventListener('click', () => openAccumulationReservoir());
accCloseBtn.addEventListener('click', () => closeAccumulationReservoir());
accBackdrop.addEventListener('click', (ev) => {
  if (ev.target === accBackdrop) closeAccumulationReservoir();
});
document.addEventListener('keydown', (ev) => {
  if (accOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeAccumulationReservoir();
  }
});
window.addEventListener('resize', () => {
  if (accOpen) renderAccumulationReservoir();
});

// ---------------------------------------------------------------------------
// Spec 0073: botão da pilha e modal do plano cartesiano da Acumulação.

const stackBtn = $<HTMLButtonElement>('#market-stack');
const stackIcon = $<HTMLSpanElement>('#market-stack-icon');
const stackBackdrop = $<HTMLDivElement>('#stack-chart-backdrop');
const stackCloseBtn = $<HTMLButtonElement>('#stack-chart-close');
const stackMetaEl = $<HTMLSpanElement>('#stack-chart-meta');
const stackBody = $<HTMLDivElement>('#stack-chart-body');
let stackChartOpen = false;
// Spec 0078: grupo de quantidade de criptos no plano cartesiano.
let stackChartGroup: StackChartGroup = STACK_CHART_DEFAULT_GROUP;
const stackTitleEl = $<HTMLHeadingElement>('#stack-chart-title');
const stackGroupButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#stack-chart-groups button'));
// Spec 0076: paridade selecionada no plano cartesiano.
let stackSelectedSymbol: string | undefined;
let stackSelectionEl: HTMLDivElement | undefined;
// Spec 0080: painel flutuante de zonas.
let stackDetailEl: HTMLDivElement | undefined;
const STACK_SELECTION_HINT = 'Clique em um círculo para ver as zonas contabilizadas';
let stackChart: HTMLDivElement | undefined;
let stackPlot: HTMLDivElement | undefined;
let stackEmpty: HTMLDivElement | undefined;
const stackCircleEls = new Map<string, HTMLDivElement>();
let stackHighlightEl: HTMLDivElement | undefined;
let stackHighlightUpEl: HTMLDivElement | undefined;
stackIcon.innerHTML = accumulationStackIcon(5);

function buildStackChart(): void {
  if (stackChart) return;
  const chart = document.createElement('div');
  chart.id = 'stack-chart';
  chart.dataset.group = stackChartGroupKey(stackChartGroup);
  chart.className = 'stack-chart';
  const plot = document.createElement('div');
  plot.className = 'stack-chart-plot';
  const circles = document.createElement('div');
  circles.className = 'stack-chart-circles';
  plot.append(circles);
  // Spec 0085; spec 0087: contorno externo neon laranja de 20 a 80 zonas percorridas, entre 0% e 40% de Acumulação.
  const highlight = document.createElement('div');
  highlight.className = 'stack-chart-highlight';
  highlight.setAttribute('aria-hidden', 'true');
  highlight.hidden = true;
  plot.append(highlight);
  stackHighlightEl = highlight;
  // Spec 0088: contorno externo neon azul de 0 a 20 zonas percorridas, entre 40% e 100% de Acumulação.
  const highlightUp = document.createElement('div');
  highlightUp.className = 'stack-chart-highlight stack-chart-highlight--up';
  highlightUp.setAttribute('aria-hidden', 'true');
  highlightUp.hidden = true;
  plot.append(highlightUp);
  stackHighlightUpEl = highlightUp;
  const empty = document.createElement('div');
  empty.className = 'stack-chart-empty';
  empty.hidden = true;
  chart.append(plot, empty);
  // Spec 0080: painel flutuante semelhante ao balão do "Detalhe", sobreposto ao plano.
  const detail = document.createElement('div');
  detail.id = 'stack-chart-detail';
  detail.className = 'tooltip stack-chart-detail';
  detail.setAttribute('role', 'dialog');
  detail.hidden = true;
  detail.addEventListener('click', (ev) => ev.stopPropagation());
  chart.append(detail);
  stackDetailEl = detail;
  stackBody.append(chart);
  stackSelectionEl = stackBody.querySelector<HTMLDivElement>('#stack-chart-selection') ?? undefined;
  stackChart = chart;
  stackPlot = plot;
  stackEmpty = empty;
}

function stackEl(cls: string, text?: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Redesenha o plano cartesiano com o último snapshot. */
function renderStackChart(): void {
  buildStackChart();
  const plot = stackPlot!;
  const circles = plot.querySelector<HTMLDivElement>('.stack-chart-circles')!;
  // Spec 0074: apenas as top 30 paridades pelo ranking global por marketcap; a escala do X usa só esses pontos.
  // Spec 0078: linhas do grupo ativo (20, 40, 60, 80 ou todas) no ranking global por marketcap.
  const points = snapshot ? stackChartPoints(stackChartGroupRows(snapshot.rows, marketCaps, stackChartGroup)) : [];
  const groupKey = stackChartGroupKey(stackChartGroup);
  if (stackChart!.dataset.group !== groupKey) stackChart!.dataset.group = groupKey;
  const title = 'Volatilidade por Acumulação · ' + stackChartGroupTitle(stackChartGroup);
  if (stackTitleEl.textContent !== title) stackTitleEl.textContent = title;
  syncStackGroupButtons();
  // Spec 0109: o cabeçalho mostra somente "último ciclo HH:MM:SS".
  const meta = snapshot ? stackChartMeta(snapshot.lastCycleAt) : '';
  if (stackMetaEl.textContent !== meta) stackMetaEl.textContent = meta;

  // Eixos e marcas (refeitos a cada desenho; os círculos são reaproveitados).
  for (const el of Array.from(plot.querySelectorAll<HTMLElement>(':scope > :not(.stack-chart-circles):not(.stack-chart-highlight)'))) el.remove();
  for (const t of STACK_CHART_Y_TICKS) {
    const bottom = (t / 100) * 100 + '%';
    if (t > 0) {
      const g = stackEl('stack-chart-grid h');
      g.style.bottom = bottom;
      plot.append(g);
    }
    const tick = stackEl('stack-chart-tick y', t + '%');
    tick.style.bottom = bottom;
    plot.append(tick);
  }
  const scale = stackChartXScale(points.map((p) => p.zones));
  // Spec 0085: reposiciona o destaque conforme a escala dinâmica atual do eixo X.
  if (stackHighlightEl) {
    const hx = stackChartHighlightX(scale);
    if (hx) {
      const hl = (hx.left * 100).toFixed(2) + '%';
      const hw = (hx.width * 100).toFixed(2) + '%';
      if (stackHighlightEl.style.left !== hl) stackHighlightEl.style.left = hl;
      if (stackHighlightEl.style.width !== hw) stackHighlightEl.style.width = hw;
      if (stackHighlightEl.hidden) stackHighlightEl.hidden = false;
    } else if (!stackHighlightEl.hidden) {
      stackHighlightEl.hidden = true;
    }
  }
  // Spec 0088: reposiciona o destaque azul (0 a 20 zonas) conforme a escala dinâmica; oculto sem pontos.
  if (stackHighlightUpEl) {
    const hxUp = points.length === 0 ? undefined : stackChartHighlightX(scale, STACK_CHART_UP_HIGHLIGHT_FROM, STACK_CHART_UP_HIGHLIGHT_TO);
    if (hxUp) {
      const hl = (hxUp.left * 100).toFixed(2) + '%';
      const hw = (hxUp.width * 100).toFixed(2) + '%';
      if (stackHighlightUpEl.style.left !== hl) stackHighlightUpEl.style.left = hl;
      if (stackHighlightUpEl.style.width !== hw) stackHighlightUpEl.style.width = hw;
      if (stackHighlightUpEl.hidden) stackHighlightUpEl.hidden = false;
    } else if (!stackHighlightUpEl.hidden) {
      stackHighlightUpEl.hidden = true;
    }
  }
  for (const t of scale.ticks) {
    const left = stackChartXRatio(t, scale) * 100 + '%';
    if (t !== scale.start) {
      const g = stackEl('stack-chart-grid v');
      g.style.left = left;
      plot.append(g);
    }
    const tick = stackEl('stack-chart-tick x', String(t));
    tick.style.left = left;
    plot.append(tick);
  }
  plot.append(stackEl('stack-chart-axis-label x', 'Zonas percorridas desde o último extremo'));
  plot.append(stackEl('stack-chart-axis-label y', 'Acumulação (%)'));

  const emptyMsg = points.length === 0 ? stackChartEmptyMessage(!snapshot || snapshot.loading) : undefined;
  if (emptyMsg !== undefined) {
    if (stackEmpty!.textContent !== emptyMsg) stackEmpty!.textContent = emptyMsg;
  }
  stackEmpty!.hidden = emptyMsg === undefined;

  // Spec 0111: linha do snapshot atual por símbolo, para avaliar o destaque de proximidade de sinal.
  const rowOf = new Map<string, MonitorRow>((snapshot?.rows ?? []).map((r) => [r.symbol, r]));
  const seen = new Set<string>();
  for (const p of points) {
    seen.add(p.symbol);
    let el = stackCircleEls.get(p.symbol);
    if (!el) {
      el = document.createElement('div');
      el.className = 'stack-chart-circle';
      el.dataset.symbol = p.symbol;
      // Spec 0076: clique no círculo seleciona, troca ou limpa a cripto.
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const symbol = el!.dataset.symbol;
        // Spec 0080: abre o painel da cripto ou troca para ela; clicar de novo na mesma mantém aberto.
        stackSelectedSymbol = symbol;
        renderStackChart();
      });
      stackCircleEls.set(p.symbol, el);
      circles.append(el);
    }
    if (el.textContent !== p.label) el.textContent = p.label;
    // Spec 0110: cor do círculo conforme o último movimento entre zonas (verde subiu, vermelho caiu).
    const movement = movementTracker.movementOf(p.symbol);
    el.classList.toggle('stack-chart-circle--up', movement === 'up');
    el.classList.toggle('stack-chart-circle--down', movement === 'down');
    el.classList.toggle('stack-chart-circle--neutral', movement === 'neutral');
    // Spec 0111: texto em azul quando a cripto está a 1 zona de entrar em sinal de compra ou venda.
    const row = rowOf.get(p.symbol);
    const isNearSignal = row !== undefined && isNearSignalInAccumulationReservoir(row);
    el.classList.toggle('stack-chart-circle--near-signal', isNearSignal);
    const nearSignal = isNearSignal && row !== undefined ? (accumulationLevel(row) === 5 ? 'buy' : 'sell') : undefined;
    const tip = stackChartPointTooltip(p, movement, nearSignal);
    if (el.title !== tip) el.title = tip;
    const left = (stackChartXRatio(p.zones, scale) * 100).toFixed(2) + '%';
    const top = (stackChartYRatio(p.pct) * 100).toFixed(2) + '%';
    if (el.style.left !== left) el.style.left = left;
    if (el.style.top !== top) el.style.top = top;
  }
  for (const [symbol, el] of stackCircleEls) {
    if (!seen.has(symbol)) {
      el.remove();
      stackCircleEls.delete(symbol);
    }
  }
  // Spec 0076: se a cripto selecionada saiu dos pontos desenhados, limpa a seleção.
  if (stackSelectedSymbol !== undefined && !seen.has(stackSelectedSymbol)) stackSelectedSymbol = undefined;
  for (const [symbol, el] of stackCircleEls) {
    el.classList.toggle('stack-chart-circle--selected', symbol === stackSelectedSymbol);
  }
  renderStackSelection(points);
}

/** Spec 0080: a barra superior mostra só a instrução; o detalhamento vai para o painel sobreposto. */
function renderStackSelection(points: readonly StackChartPoint[]): void {
  const box = stackSelectionEl;
  if (box && box.dataset.state !== 'hint') {
    box.dataset.state = 'hint';
    box.textContent = STACK_SELECTION_HINT;
  }
  renderStackDetail(points);
}

/** Spec 0080: painel semelhante ao balão do "Detalhe", com todas as zonas percorridas e seus contornos. */
function renderStackDetail(points: readonly StackChartPoint[]): void {
  const panel = stackDetailEl;
  if (!panel) return;
  const p = stackSelectedSymbol === undefined ? undefined : points.find((x) => x.symbol === stackSelectedSymbol);
  if (!p) {
    if (!panel.hidden) panel.hidden = true;
    return;
  }
  const timeframe = snapshot?.timeframe ?? '';
  const key = [p.symbol, timeframe, p.lastExtreme ?? '', p.candlesSinceExtreme ?? '', p.countedZones.join(',')].join('|');
  if (panel.dataset.state !== key) {
    panel.dataset.state = key;
    const title = document.createElement('div');
    title.className = 'tt-title';
    const strong = document.createElement('strong');
    strong.textContent = p.symbol + ' · ' + timeframe;
    title.append(strong);
    if (p.lastExtreme !== undefined) {
      const isTop = p.lastExtreme === 'top';
      const count = (p.candlesSinceExtreme ?? 0) + 1;
      const meta = document.createElement('span');
      meta.className = isTop ? 'up' : 'down';
      meta.textContent = (isTop ? ' ▲ desde o topo' : ' ▼ desde o fundo') + ' · ' + count + ' candle' + (count > 1 ? 's' : '');
      title.append(meta);
    }
    const path = document.createElement('div');
    path.className = 'tt-path';
    const highlights = zoneHighlights(p.countedZones);
    p.countedZones.forEach((z, i) => {
      const badge = zoneBadge(z);
      applyZoneAura(badge, i, highlights);
      path.append(badge);
    });
    panel.replaceChildren(title, path);
  }
  if (panel.hidden) panel.hidden = false;
}

function openStackChart(): void {
  stackChartOpen = true;
  stackSelectedSymbol = undefined;
  stackChartGroup = STACK_CHART_DEFAULT_GROUP;
  stackBackdrop.hidden = false;
  buildStackChart();
  renderStackChart();
  stackCloseBtn.focus();
}

function closeStackChart(): void {
  if (!stackChartOpen) return;
  stackChartOpen = false;
  stackSelectedSymbol = undefined;
  stackBackdrop.hidden = true;
  stackBtn.focus();
}

/** Spec 0078: marca só o botão do grupo ativo. */
function syncStackGroupButtons(): void {
  const key = stackChartGroupKey(stackChartGroup);
  for (const b of stackGroupButtons) {
    const on = b.dataset.group === key;
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('active', on);
  }
}

// Spec 0078: clique numa célula da tabela de grupos troca o grupo ativo e redesenha o gráfico.
for (const b of stackGroupButtons) {
  b.addEventListener('click', () => {
    const key = b.dataset.group;
    const group: StackChartGroup = key === '100+' ? 'all' : (Number(key) as StackChartGroup);
    if (group === stackChartGroup) return;
    stackChartGroup = group;
    renderStackChart();
  });
}

stackBtn.addEventListener('click', () => openStackChart());
stackCloseBtn.addEventListener('click', () => closeStackChart());
stackBackdrop.addEventListener('click', (ev) => {
  if (ev.target === stackBackdrop) closeStackChart();
});
// Spec 0080: clique fora do painel (e fora dos círculos) fecha o painel.
$<HTMLDivElement>('#stack-chart-modal').addEventListener('click', (ev) => {
  if (stackSelectedSymbol === undefined) return;
  const target = ev.target as HTMLElement;
  if (target.closest('#stack-chart-detail') || target.closest('.stack-chart-circle')) return;
  stackSelectedSymbol = undefined;
  renderStackChart();
});
document.addEventListener('keydown', (ev) => {
  // Spec 0080: com o painel aberto, Escape fecha só o painel.
  if (stackChartOpen && ev.key === 'Escape' && stackSelectedSymbol !== undefined) {
    ev.preventDefault();
    stackSelectedSymbol = undefined;
    renderStackChart();
    return;
  }
  if (stackChartOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeStackChart();
  }
});
window.addEventListener('resize', () => {
  if (stackChartOpen) renderStackChart();
  // Spec 0082: com o modal aberto, o plano de zonas acompanha cada atualização.
  if (zoneChartOpen) renderZoneChart();
  // Spec 0100: com o modal aberto, o gráfico Top 50 Marketcap vs BTC acompanha cada atualização.
  if (vsBtcChartOpen) renderVsBtcChart();
  // Spec 0105: com o modal aberto, o reservatório de Expectativa de Mercado acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
});

/** Spec 0077: aplica ao quadrado da posição i os contornos do "Detalhe" (branco, azul na sobrecompra, laranja na sobrevenda). */
function applyZoneAura(badge: HTMLSpanElement, i: number, highlights: ZoneHighlights): void {
  const isRepeated = highlights.repeated.includes(i);
  const isSequential = highlights.sequential.includes(i);
  if (!isRepeated && !isSequential) return;
  badge.classList.add('zone-aura');
  const up = highlights.sequentialUp.includes(i);
  const down = highlights.sequentialDown.includes(i);
  if (up && !down) badge.classList.add('zone-aura-up');
  else if (down && !up) badge.classList.add('zone-aura-down');
  const patterns = [isRepeated ? 'Lateralização' : '', isSequential ? 'Sobrecompra/Sobrevenda' : ''].filter(Boolean);
  badge.title = patterns.join(' · ');
  badge.dataset.patterns = (isRepeated ? 'repeated' : '') + (isRepeated && isSequential ? ' ' : '') + (isSequential ? 'sequential' : '');
}

// ---------------------------------------------------------------------------
// Spec 0082: botão de camadas e modal do Plano cartesiano de Zonas e Acumulação.

const layersBtn = $<HTMLButtonElement>('#market-layers');
const layersIcon = $<HTMLSpanElement>('#market-layers-icon');
const zoneBackdrop = $<HTMLDivElement>('#zone-chart-backdrop');
const zoneCloseBtn = $<HTMLButtonElement>('#zone-chart-close');
const zoneMetaEl = $<HTMLSpanElement>('#zone-chart-meta');
const zoneBody = $<HTMLDivElement>('#zone-chart-body');
const zoneTitleEl = $<HTMLHeadingElement>('#zone-chart-title');
const zoneGroupButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#zone-chart-groups button'));
let zoneChartOpen = false;
let zoneChartGroup: StackChartGroup = STACK_CHART_DEFAULT_GROUP;
let zoneSelectedSymbol: string | undefined;
let zoneSelectionEl: HTMLDivElement | undefined;
let zoneDetailEl: HTMLDivElement | undefined;
let zoneChart: HTMLDivElement | undefined;
let zonePlot: HTMLDivElement | undefined;
let zoneEmpty: HTMLDivElement | undefined;
const zoneCircleEls = new Map<string, HTMLDivElement>();
layersIcon.innerHTML = LAYERS_ICON;

function buildZoneChart(): void {
  if (zoneChart) return;
  const chart = document.createElement('div');
  chart.id = 'zone-chart';
  chart.className = 'stack-chart zone-chart';
  chart.dataset.group = stackChartGroupKey(zoneChartGroup);
  const plot = document.createElement('div');
  plot.className = 'stack-chart-plot';
  const circles = document.createElement('div');
  circles.className = 'stack-chart-circles';
  plot.append(circles);
  // Spec 0083: contorno externo neon azul de Z1 a Z3 entre 0% e 40% de Acumulação.
  const highlight = document.createElement('div');
  highlight.className = 'zone-chart-highlight';
  highlight.setAttribute('aria-hidden', 'true');
  plot.append(highlight);
  // Spec 0084: contorno externo neon laranja de Z6 a Z8 entre 0% e 40% de Acumulação.
  const highlightDown = document.createElement('div');
  highlightDown.className = 'zone-chart-highlight zone-chart-highlight--down';
  highlightDown.setAttribute('aria-hidden', 'true');
  plot.append(highlightDown);
  const empty = document.createElement('div');
  empty.className = 'stack-chart-empty';
  empty.hidden = true;
  chart.append(plot, empty);
  const detail = document.createElement('div');
  detail.id = 'zone-chart-detail';
  detail.className = 'tooltip stack-chart-detail';
  detail.setAttribute('role', 'dialog');
  detail.hidden = true;
  detail.addEventListener('click', (ev) => ev.stopPropagation());
  chart.append(detail);
  zoneDetailEl = detail;
  zoneBody.append(chart);
  zoneSelectionEl = zoneBody.querySelector<HTMLDivElement>('#zone-chart-selection') ?? undefined;
  zoneChart = chart;
  zonePlot = plot;
  zoneEmpty = empty;
}

function renderZoneChart(): void {
  buildZoneChart();
  const plot = zonePlot!;
  const circles = plot.querySelector<HTMLDivElement>('.stack-chart-circles')!;
  const points = snapshot ? zoneChartPoints(stackChartGroupRows(snapshot.rows, marketCaps, zoneChartGroup)) : [];
  const groupKey = stackChartGroupKey(zoneChartGroup);
  if (zoneChart!.dataset.group !== groupKey) zoneChart!.dataset.group = groupKey;
  const title = 'Plano cartesiano de Zonas e Acumulação · ' + stackChartGroupTitle(zoneChartGroup);
  if (zoneTitleEl.textContent !== title) zoneTitleEl.textContent = title;
  syncZoneGroupButtons();
  const meta = snapshot ? reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt) : '';
  if (zoneMetaEl.textContent !== meta) zoneMetaEl.textContent = meta;

  for (const el of Array.from(plot.querySelectorAll<HTMLElement>(':scope > :not(.stack-chart-circles):not(.zone-chart-highlight)'))) el.remove();
  for (const t of STACK_CHART_Y_TICKS) {
    const bottom = (t / 100) * 100 + '%';
    if (t > 0) {
      const g = stackEl('stack-chart-grid h');
      g.style.bottom = bottom;
      plot.append(g);
    }
    const tick = stackEl('stack-chart-tick y', t + '%');
    tick.style.bottom = bottom;
    plot.append(tick);
  }
  for (const z of ZONE_CHART_ZONES) {
    const band = stackEl('zone-chart-band');
    band.style.left = ((z - 1) / 8) * 100 + '%';
    band.style.backgroundColor = zoneColor(z);
    plot.append(band);
    if (z > 1) {
      const g = stackEl('stack-chart-grid v');
      g.style.left = ((z - 1) / 8) * 100 + '%';
      plot.append(g);
    }
    const tick = stackEl('stack-chart-tick x', 'Z' + z);
    tick.style.left = zoneChartXRatio(z) * 100 + '%';
    plot.append(tick);
  }
  plot.append(stackEl('stack-chart-axis-label x', 'Zona atual'));
  plot.append(stackEl('stack-chart-axis-label y', 'Acumulação (%)'));

  const emptyMsg = points.length === 0 ? stackChartEmptyMessage(!snapshot || snapshot.loading) : undefined;
  if (emptyMsg !== undefined && zoneEmpty!.textContent !== emptyMsg) zoneEmpty!.textContent = emptyMsg;
  zoneEmpty!.hidden = emptyMsg === undefined;

  const seen = new Set<string>();
  for (const p of points) {
    seen.add(p.symbol);
    let el = zoneCircleEls.get(p.symbol);
    if (!el) {
      el = document.createElement('div');
      el.className = 'zone-chart-circle';
      el.dataset.symbol = p.symbol;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        zoneSelectedSymbol = el!.dataset.symbol;
        renderZoneChart();
      });
      zoneCircleEls.set(p.symbol, el);
      circles.append(el);
    }
    if (el.textContent !== p.label) el.textContent = p.label;
    el.classList.toggle('zone-chart-circle--top', p.lastExtreme === 'top');
    el.classList.toggle('zone-chart-circle--bottom', p.lastExtreme === 'bottom');
    const tip = zoneChartPointTooltip(p);
    if (el.title !== tip) el.title = tip;
    const left = (zoneChartXRatio(p.zone) * 100).toFixed(2) + '%';
    const top = (stackChartYRatio(p.pct) * 100).toFixed(2) + '%';
    if (el.style.left !== left) el.style.left = left;
    if (el.style.top !== top) el.style.top = top;
  }
  for (const [symbol, el] of zoneCircleEls) {
    if (!seen.has(symbol)) {
      el.remove();
      zoneCircleEls.delete(symbol);
    }
  }
  if (zoneSelectedSymbol !== undefined && !seen.has(zoneSelectedSymbol)) zoneSelectedSymbol = undefined;
  for (const [symbol, el] of zoneCircleEls) {
    el.classList.toggle('zone-chart-circle--selected', symbol === zoneSelectedSymbol);
  }
  if (zoneSelectionEl && zoneSelectionEl.textContent !== STACK_SELECTION_HINT) zoneSelectionEl.textContent = STACK_SELECTION_HINT;
  renderZoneDetail(points);
}

function renderZoneDetail(points: readonly ZoneChartPoint[]): void {
  const panel = zoneDetailEl;
  if (!panel) return;
  const p = zoneSelectedSymbol === undefined ? undefined : points.find((x) => x.symbol === zoneSelectedSymbol);
  if (!p) {
    if (!panel.hidden) panel.hidden = true;
    return;
  }
  const timeframe = snapshot?.timeframe ?? '';
  const key = [p.symbol, timeframe, p.lastExtreme ?? '', p.candlesSinceExtreme ?? '', p.countedZones.join(',')].join('|');
  if (panel.dataset.state !== key) {
    panel.dataset.state = key;
    const title = document.createElement('div');
    title.className = 'tt-title';
    const strong = document.createElement('strong');
    strong.textContent = p.symbol + ' · ' + timeframe;
    title.append(strong);
    if (p.lastExtreme !== undefined) {
      const isTop = p.lastExtreme === 'top';
      const count = (p.candlesSinceExtreme ?? 0) + 1;
      const meta = document.createElement('span');
      meta.className = isTop ? 'up' : 'down';
      meta.textContent = (isTop ? ' ▲ desde o topo' : ' ▼ desde o fundo') + ' · ' + count + ' candle' + (count > 1 ? 's' : '');
      title.append(meta);
    }
    const path = document.createElement('div');
    path.className = 'tt-path';
    const highlights = zoneHighlights(p.countedZones);
    p.countedZones.forEach((z, i) => {
      const badge = zoneBadge(z);
      applyZoneAura(badge, i, highlights);
      path.append(badge);
    });
    panel.replaceChildren(title, path);
  }
  if (panel.hidden) panel.hidden = false;
}

function openZoneChart(): void {
  zoneChartOpen = true;
  zoneSelectedSymbol = undefined;
  zoneChartGroup = STACK_CHART_DEFAULT_GROUP;
  zoneBackdrop.hidden = false;
  buildZoneChart();
  renderZoneChart();
  zoneCloseBtn.focus();
}

function closeZoneChart(): void {
  if (!zoneChartOpen) return;
  zoneChartOpen = false;
  zoneSelectedSymbol = undefined;
  zoneBackdrop.hidden = true;
  layersBtn.focus();
}

function syncZoneGroupButtons(): void {
  const key = stackChartGroupKey(zoneChartGroup);
  for (const b of zoneGroupButtons) {
    const on = b.dataset.group === key;
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('active', on);
  }
}

for (const b of zoneGroupButtons) {
  b.addEventListener('click', () => {
    const key = b.dataset.group;
    const group: StackChartGroup = key === '100+' ? 'all' : (Number(key) as StackChartGroup);
    if (group === zoneChartGroup) return;
    zoneChartGroup = group;
    renderZoneChart();
  });
}

layersBtn.addEventListener('click', () => openZoneChart());
zoneCloseBtn.addEventListener('click', () => closeZoneChart());
zoneBackdrop.addEventListener('click', (ev) => {
  if (ev.target === zoneBackdrop) closeZoneChart();
});
$<HTMLDivElement>('#zone-chart-modal').addEventListener('click', (ev) => {
  if (zoneSelectedSymbol === undefined) return;
  const target = ev.target as HTMLElement;
  if (target.closest('#zone-chart-detail') || target.closest('.zone-chart-circle')) return;
  zoneSelectedSymbol = undefined;
  renderZoneChart();
});
document.addEventListener('keydown', (ev) => {
  if (zoneChartOpen && ev.key === 'Escape' && zoneSelectedSymbol !== undefined) {
    ev.preventDefault();
    zoneSelectedSymbol = undefined;
    renderZoneChart();
    return;
  }
  if (zoneChartOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeZoneChart();
  }
});
window.addEventListener('resize', () => {
  if (zoneChartOpen) renderZoneChart();
  // Spec 0100: com o modal aberto, o gráfico Top 50 Marketcap vs BTC acompanha cada atualização.
  if (vsBtcChartOpen) renderVsBtcChart();
  // Spec 0105: com o modal aberto, o reservatório de Expectativa de Mercado acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
});


// ---------------------------------------------------------------------------
// Spec 0100: botão "Top 50 Marketcap vs BTC" e modal com o gráfico de barras dinâmico.

const vsBtcBtn = $<HTMLButtonElement>('#market-vs-btc');
const vsBtcIcon = $<HTMLSpanElement>('#market-vs-btc-icon');
const vsBtcBackdrop = $<HTMLDivElement>('#vs-btc-chart-backdrop');
const vsBtcCloseBtn = $<HTMLButtonElement>('#vs-btc-chart-close');
const vsBtcMetaEl = $<HTMLSpanElement>('#vs-btc-chart-meta');
const vsBtcBody = $<HTMLDivElement>('#vs-btc-chart-body');
let vsBtcChartOpen = false;
let vsBtcChartEl: HTMLDivElement | undefined;
let vsBtcYAxisEl: HTMLDivElement | undefined;
let vsBtcPlotEl: HTMLDivElement | undefined;
let vsBtcBarsEl: HTMLDivElement | undefined;
let vsBtcXLabelsEl: HTMLDivElement | undefined;
let vsBtcEmptyEl: HTMLDivElement | undefined;
// Spec 0104: cada rótulo do eixo X tem o espaço do ícone de sinal (xSignal) acima do nome (xName), que recebe o contorno.
const vsBtcColEls = new Map<
  string,
  { col: HTMLDivElement; bar: HTMLDivElement; value: HTMLSpanElement; label: HTMLDivElement; xSignal: HTMLSpanElement; xName: HTMLSpanElement }
>();
vsBtcIcon.innerHTML = VS_BTC_CHART_ICON;

function vsBtcEl<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildVsBtcChart(): void {
  if (vsBtcChartEl) return;
  const chart = vsBtcEl('div', 'vs-btc-chart');
  chart.id = 'vs-btc-chart';
  const yaxis = vsBtcEl('div', 'vs-btc-yaxis');
  yaxis.setAttribute('aria-hidden', 'true');
  const plot = vsBtcEl('div', 'vs-btc-plot');
  const bars = vsBtcEl('div', 'vs-btc-bars');
  plot.append(bars);
  const xlabels = vsBtcEl('div', 'vs-btc-xlabels');
  // Spec 0102: eixo Y fixo à esquerda; barras e rótulos do eixo X dentro de uma área com rolagem horizontal (até 50 barras).
  const scroll = vsBtcEl('div', 'vs-btc-scroll');
  const inner = vsBtcEl('div', 'vs-btc-scroll-inner');
  inner.append(plot, xlabels);
  scroll.append(inner);
  chart.append(yaxis, scroll);
  const empty = vsBtcEl('div', 'vs-btc-empty');
  empty.hidden = true;
  vsBtcBody.append(chart, empty);
  vsBtcChartEl = chart;
  vsBtcYAxisEl = yaxis;
  vsBtcPlotEl = plot;
  vsBtcBarsEl = bars;
  vsBtcXLabelsEl = xlabels;
  vsBtcEmptyEl = empty;
}

function renderVsBtcChart(): void {
  buildVsBtcChart();
  const { entries, positiveCount } = snapshot
    ? topVsBtcEntries(snapshot.rows, marketCaps)
    : { entries: [], positiveCount: 0 };
  // Spec 0103: subtítulo "50 maiores por marketcap · 7 acima do BTC · 15m".
  const meta = snapshot ? vsBtcChartMeta(entries.length, positiveCount, snapshot.timeframe) : '';
  if (vsBtcMetaEl.textContent !== meta) vsBtcMetaEl.textContent = meta;

  const empty = entries.length === 0;
  const emptyMsg = empty ? vsBtcChartEmptyMessage(!snapshot || snapshot.loading) : undefined;
  if (emptyMsg !== undefined && vsBtcEmptyEl!.textContent !== emptyMsg) vsBtcEmptyEl!.textContent = emptyMsg;
  vsBtcEmptyEl!.hidden = !empty;
  vsBtcChartEl!.hidden = empty;

  // Spec 0103: escala que cruza o 0%, com barras positivas para cima e negativas para baixo.
  const minPct = entries.reduce((m, e) => Math.min(m, e.pct), 0);
  const maxPct = entries.reduce((m, e) => Math.max(m, e.pct), 0);
  const axis = computeVsBtcYAxis(minPct, maxPct);
  const rawSpan = axis.yMax - axis.yMin;
  const span = rawSpan > 0 ? rawSpan : 1;
  const zeroPct = ((0 - axis.yMin) / span) * 100;
  const hasNegative = axis.yMin < 0;
  // Margem inferior extra quando há barras negativas, para o rótulo abaixo da barra mais negativa não ser cortado.
  vsBtcChartEl!.classList.toggle('vs-btc-chart--neg', hasNegative);

  vsBtcYAxisEl!.replaceChildren();
  for (const g of Array.from(vsBtcPlotEl!.querySelectorAll<HTMLElement>(':scope > .vs-btc-grid'))) g.remove();
  for (const t of axis.ticks) {
    const bottom = (((t - axis.yMin) / span) * 100).toFixed(3) + '%';
    const tick = vsBtcEl('span', t === 0 && hasNegative ? 'vs-btc-tick zero' : 'vs-btc-tick', formatVsBtcAxisTick(t));
    tick.style.bottom = bottom;
    vsBtcYAxisEl!.append(tick);
    const g = vsBtcEl('div', t === 0 ? (hasNegative ? 'vs-btc-grid zero' : 'vs-btc-grid base') : 'vs-btc-grid');
    g.style.bottom = bottom;
    vsBtcPlotEl!.insertBefore(g, vsBtcBarsEl!);
  }

  const seen = new Set<string>();
  const labels: HTMLDivElement[] = [];
  entries.forEach((e, i) => {
    seen.add(e.symbol);
    let v = vsBtcColEls.get(e.symbol);
    if (!v) {
      const col = vsBtcEl('div', 'vs-btc-col');
      col.dataset.symbol = e.symbol;
      const bar = vsBtcEl('div', 'vs-btc-bar');
      const value = vsBtcEl('span', 'vs-btc-value');
      bar.append(value);
      col.append(bar);
      const label = vsBtcEl('div', 'vs-btc-xlabel');
      const xSignal = vsBtcEl('span', 'vs-btc-xsignal');
      const xName = vsBtcEl('span', 'vs-btc-xname');
      label.append(xSignal, xName);
      v = { col, bar, value, label, xSignal, xName };
      vsBtcColEls.set(e.symbol, v);
    }
    // Mantém a ordem decrescente: reposiciona só quando necessário.
    if (vsBtcBarsEl!.children[i] !== v.col) vsBtcBarsEl!.insertBefore(v.col, vsBtcBarsEl!.children[i] ?? null);
    // Spec 0103: altura proporcional ao módulo; positivas sobem a partir do 0%, negativas descem a partir dele.
    const barHeightPct = (Math.abs(e.pct) / span) * 100;
    const negative = e.pct < 0;
    const height = barHeightPct.toFixed(3) + '%';
    const bottom = (negative ? zeroPct - barHeightPct : zeroPct).toFixed(3) + '%';
    if (v.bar.style.height !== height) v.bar.style.height = height;
    if (v.bar.style.bottom !== bottom) v.bar.style.bottom = bottom;
    // Spec 0101: cor da barra pelo último extremo (azul = topo, laranja = fundo), atualizada a cada ciclo.
    const barCls = vsBtcBarExtremeClass(e.lastExtreme);
    const cls = 'vs-btc-bar' + (barCls ? ' ' + barCls : '') + (negative ? ' vs-btc-bar--neg' : '');
    if (v.bar.className !== cls) v.bar.className = cls;
    v.bar.dataset.extreme = e.lastExtreme ?? '';
    const text = formatVsBtcBarPct(e.pct, e.synthetic);
    if (v.value.textContent !== text) v.value.textContent = text;
    // Spec 0104: nome, contorno de proximidade (amarelo/azul) e ícone de touro/urso acima do nome, atualizados a cada ciclo.
    if (v.xName.textContent !== e.label) v.xName.textContent = e.label;
    const outline = e.labelOutline ?? '';
    const nameCls = outline ? 'vs-btc-xname vs-btc-xname--' + outline : 'vs-btc-xname';
    if (v.xName.className !== nameCls) v.xName.className = nameCls;
    v.xName.dataset.outline = outline;
    const sig = e.signal ?? '';
    if (v.xSignal.dataset.signal !== sig) {
      v.xSignal.dataset.signal = sig;
      if (e.signal) {
        v.xSignal.innerHTML = SIGNAL_ICONS[e.signal];
        v.xSignal.title = SIGNAL_TOOLTIPS[e.signal];
      } else {
        v.xSignal.replaceChildren();
        v.xSignal.title = '';
      }
    }
    const tip = vsBtcBarTooltip(e) + ' · #' + (i + 1);
    if (v.col.title !== tip) v.col.title = tip;
    v.label.title = e.symbol;
    labels.push(v.label);
  });
  labels.forEach((label, i) => {
    if (vsBtcXLabelsEl!.children[i] !== label) vsBtcXLabelsEl!.insertBefore(label, vsBtcXLabelsEl!.children[i] ?? null);
  });
  for (const [symbol, v] of vsBtcColEls) {
    if (!seen.has(symbol)) {
      v.col.remove();
      v.label.remove();
      vsBtcColEls.delete(symbol);
    }
  }
}

function openVsBtcChart(): void {
  vsBtcChartOpen = true;
  vsBtcBackdrop.hidden = false;
  buildVsBtcChart();
  renderVsBtcChart();
  vsBtcCloseBtn.focus();
}

function closeVsBtcChart(): void {
  if (!vsBtcChartOpen) return;
  vsBtcChartOpen = false;
  vsBtcBackdrop.hidden = true;
  vsBtcBtn.focus();
}

vsBtcBtn.addEventListener('click', () => openVsBtcChart());
vsBtcCloseBtn.addEventListener('click', () => closeVsBtcChart());
vsBtcBackdrop.addEventListener('click', (ev) => {
  if (ev.target === vsBtcBackdrop) closeVsBtcChart();
});
document.addEventListener('keydown', (ev) => {
  if (vsBtcChartOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeVsBtcChart();
  }
});

// ---------------------------------------------------------------------------
// Spec 0105: botão "Expectativa de Mercado" (à direita do "Top 50 Marketcap vs BTC") e modal do reservatório de 3 camadas.
// Cima (verde): zona atual acima do par de 2 zonas mais ativas vizinhas; meio (branco): dentro do par;
// baixo (vermelho): abaixo do par. As bolhas flutuam (elemento interno) e deslizam entre repartimentos (elemento externo).

const expectationBtn = $<HTMLButtonElement>('#market-expectation');
const expectationIcon = $<HTMLSpanElement>('#market-expectation-icon');
const expectationBackdrop = $<HTMLDivElement>('#expectation-reservoir-backdrop');
const expectationCloseBtn = $<HTMLButtonElement>('#expectation-reservoir-close');
const expectationMetaEl = $<HTMLSpanElement>('#expectation-reservoir-meta');
const expectationBody = $<HTMLDivElement>('#expectation-reservoir-body');
let expectationReservoirOpen = false;
let expectationTank: HTMLDivElement | undefined;
let expectationEmpty: HTMLDivElement | undefined;
const expectationCountEls = new Map<number, HTMLElement>();
/** Bolhas existentes, por símbolo: o mesmo elemento é reaproveitado e desliza até a nova posição. */
const expectationDotEls = new Map<string, { dot: HTMLDivElement; inner: HTMLDivElement; label: HTMLSpanElement }>();
expectationIcon.innerHTML = EXPECTATION_RESERVOIR_ICON;

/** Largura da coluna de rótulos dos repartimentos ("Acima", "Dentro", "Abaixo" e contagem). */
const EXPECTATION_LABEL_WIDTH = 84;

const EXPECTATION_BAND_CLASS: Readonly<Record<ExpectationLevel, string>> = {
  3: 'expectation-band--top',
  2: 'expectation-band--mid',
  1: 'expectation-band--bottom',
};
const EXPECTATION_DOT_CLASS: Readonly<Record<ExpectationLevel, string>> = {
  3: 'expectation-dot--top',
  2: 'expectation-dot--mid',
  1: 'expectation-dot--bottom',
};

/** Spec 0114: segunda linha visual dos rótulos laterais, indicando a relação com o par. */
const EXPECTATION_PAIR_CAPTION: Readonly<Record<ExpectationLevel, string>> = {
  3: 'do par',
  2: 'no par',
  1: 'do par',
};

function buildExpectationReservoir(): void {
  if (expectationTank) return;
  const tank = document.createElement('div');
  tank.id = 'expectation-reservoir-tank';
  tank.className = 'expectation-tank reservoir-tank';
  const bands = document.createElement('div');
  bands.className = 'expectation-bands reservoir-zones';
  for (let level = EXPECTATION_LEVEL_COUNT; level >= 1; level--) {
    const info = EXPECTATION_LEVEL_LABELS[level as ExpectationLevel];
    const band = document.createElement('div');
    band.className = 'expectation-band ' + EXPECTATION_BAND_CLASS[level as ExpectationLevel] + ' reservoir-zone';
    band.dataset.level = String(level);
    band.title = info.tip;
    const side = document.createElement('div');
    side.className = 'expectation-side reservoir-side accumulation-reservoir-side';
    const name = document.createElement('span');
    name.className = 'expectation-name accumulation-reservoir-name';
    name.textContent = info.name;
    const short = document.createElement('span');
    short.className = 'expectation-short accumulation-reservoir-short';
    short.textContent = EXPECTATION_PAIR_CAPTION[level as ExpectationLevel];
    const count = document.createElement('span');
    count.className = 'expectation-count reservoir-count';
    count.textContent = '0';
    side.append(name, short, count);
    band.append(side);
    bands.append(band);
    expectationCountEls.set(level, count);
  }
  const bubbles = document.createElement('div');
  bubbles.id = 'expectation-reservoir-bubbles';
  bubbles.className = 'expectation-bubbles reservoir-bubbles';
  tank.append(bands, bubbles);
  const empty = document.createElement('div');
  empty.id = 'expectation-reservoir-empty';
  empty.className = 'reservoir-empty';
  empty.hidden = true;
  expectationBody.append(tank, empty);
  expectationTank = tank;
  expectationEmpty = empty;
}

function showExpectationEmpty(message: string | undefined): void {
  const empty = expectationEmpty!;
  const tank = expectationTank!;
  if (message === undefined) {
    if (!empty.hidden) empty.hidden = true;
    if (tank.hidden) tank.hidden = false;
    return;
  }
  if (empty.textContent !== message) empty.textContent = message;
  if (empty.hidden) empty.hidden = false;
  if (!tank.hidden) tank.hidden = true;
}

function clearExpectationDots(): void {
  for (const v of expectationDotEls.values()) v.dot.remove();
  expectationDotEls.clear();
}

/** Redesenha o reservatório de Expectativa de Mercado com o último snapshot. */
function renderExpectationReservoir(): void {
  buildExpectationReservoir();
  const tank = expectationTank!;
  const layer = tank.querySelector<HTMLDivElement>('.expectation-bubbles')!;
  if (!snapshot) {
    showExpectationEmpty(expectationReservoirEmptyMessage(true));
    return;
  }
  const snap = snapshot;
  const entries = expectationReservoirEntries(snap.rows);
  const counts = [0, 0, 0];
  for (const e of entries) counts[e.zone - 1]++;
  const meta = expectationReservoirMeta(snap.timeframe, counts, entries.length, snap.lastCycleAt);
  if (expectationMetaEl.textContent !== meta) expectationMetaEl.textContent = meta;
  if (entries.length === 0) {
    showExpectationEmpty(expectationReservoirEmptyMessage(snap.loading));
    clearExpectationDots();
    return;
  }
  showExpectationEmpty(undefined);
  const width = tank.clientWidth;
  const height = tank.clientHeight;
  if (!(width > 0) || !(height > 0)) return;
  const layout = layoutReservoir(entries, { width, height }, EXPECTATION_LEVEL_COUNT, EXPECTATION_LABEL_WIDTH);
  for (let level = 1; level <= EXPECTATION_LEVEL_COUNT; level++) {
    const el = expectationCountEls.get(level)!;
    const text = String(layout.counts[level - 1]);
    if (el.textContent !== text) el.textContent = text;
  }
  const entryOf = new Map(entries.map((e) => [e.symbol, e]));
  const rowOf = new Map(snap.rows.map((r) => [r.symbol, r]));
  const seen = new Set<string>();
  for (const b of layout.bubbles) {
    seen.add(b.symbol);
    let v = expectationDotEls.get(b.symbol);
    if (!v) {
      const dot = document.createElement('div');
      dot.className = 'expectation-dot';
      dot.dataset.symbol = b.symbol;
      const inner = document.createElement('div');
      inner.className = 'expectation-dot-inner';
      const label = document.createElement('span');
      inner.append(label);
      dot.append(inner);
      v = { dot, inner, label };
      expectationDotEls.set(b.symbol, v);
      layer.append(dot);
    }
    const size = b.d + 'px';
    if (v.dot.style.width !== size) {
      v.dot.style.width = size;
      v.dot.style.height = size;
    }
    const fs = bubbleFontSize(b.label, b.d) + 'px';
    if (v.inner.style.fontSize !== fs) v.inner.style.fontSize = fs;
    if (v.label.textContent !== b.label) v.label.textContent = b.label;
    const level = b.zone as ExpectationLevel;
    const row = rowOf.get(b.symbol);
    const divergence = row !== undefined ? expectationReservoirDivergence(row) : undefined;
    const cls = 'expectation-dot ' + EXPECTATION_DOT_CLASS[level] +
      (divergence !== undefined ? ' expectation-dot--divergence' : '');
    if (v.dot.className !== cls) v.dot.className = cls;
    if (v.dot.dataset.level !== String(level)) v.dot.dataset.level = String(level);
    const entry = entryOf.get(b.symbol);
    if (entry) {
      const zoneBorderColor = zoneBorder(entry.actualZone);
      if (v.inner.style.getPropertyValue('--expectation-zone-border') !== zoneBorderColor) {
        v.inner.style.setProperty('--expectation-zone-border', zoneBorderColor);
      }
      const tip = expectationBubbleTooltip(entry) + expectationDivergenceTooltip(divergence);
      if (v.dot.title !== tip) v.dot.title = tip;
    }
    const tr = 'translate3d(' + b.x.toFixed(1) + 'px, ' + b.y.toFixed(1) + 'px, 0)';
    if (v.dot.style.transform !== tr) v.dot.style.transform = tr;
  }
  for (const [symbol, v] of expectationDotEls) {
    if (!seen.has(symbol)) {
      v.dot.remove();
      expectationDotEls.delete(symbol);
    }
  }
}

function openExpectationReservoir(): void {
  expectationReservoirOpen = true;
  expectationBackdrop.hidden = false;
  buildExpectationReservoir();
  renderExpectationReservoir();
  expectationCloseBtn.focus();
}

function closeExpectationReservoir(): void {
  if (!expectationReservoirOpen) return;
  expectationReservoirOpen = false;
  expectationBackdrop.hidden = true;
  expectationBtn.focus();
}

expectationBtn.addEventListener('click', () => openExpectationReservoir());
expectationCloseBtn.addEventListener('click', () => closeExpectationReservoir());
expectationBackdrop.addEventListener('click', (ev) => {
  if (ev.target === expectationBackdrop) closeExpectationReservoir();
});
document.addEventListener('keydown', (ev) => {
  if (expectationReservoirOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeExpectationReservoir();
  }
});
window.addEventListener('resize', () => {
  if (expectationReservoirOpen) renderExpectationReservoir();
});
