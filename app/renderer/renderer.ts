import {
  PROBABILITY_THRESHOLDS, THEME_IDS,
  THEME_LABELS,
  cloneAppSettings,
  defaultAlarmBlock,
  defaultAppSettings,
  type AlarmSide,
  type AppSettings,
  type ThemeId,
} from '../shared/app-settings.js';
// Tela de monitoramento de zonas (processo de renderização, sem acesso ao Node).
import { sortRows, SortDir, SortKey } from '../shared/table-sort.js';
import { hasMarketCaps, marketCapRankMap, sortByMarketCap, MarketCaps } from '../shared/market-cap-sort.js';
import { cryptoLogoInitial, type CryptoLogos } from '../shared/crypto-logos.js';
import { marketWeather, weatherTooltip } from '../shared/market-weather.js';
import { WEATHER_ICONS, WEATHER_NEUTRAL } from '../shared/market-weather-icons.js';
import { filterRows, parseFilterTerms } from '../shared/table-filter.js';
// Spec 0048: ícone de mola da "Zona de Acumulação".
import { ACCUMULATION_ICON } from '../shared/accumulation-icon.js';
// Spec 0049 e 0128: indicador do botão de mola "Zona de Acumulação".
import { accumulationCounts, accumulationCountsTooltip, accumulationCountTexts, expectationReservoirCounts, expectationReservoirCountsTooltip, type AccumulationCounts } from '../shared/accumulation-counts.js';
import { rowHighlightClass, zoneHighlights, type ZoneHighlights } from '../shared/zone-highlights.js';
import { zoneColor } from '../shared/zone-colors.js';
// Spec 0052: modal do reservatório de zonas, aberto pelo botão de previsão do tempo.
import { bubbleFontSize, layoutReservoir, reservoirEntries, reservoirMeta } from '../shared/reservoir-layout.js';
// Spec 0058: Acumulação em 3 Zonas mais Ativas (5 níveis), aberto pelo botão "Zona de Acumulação".
import {
  ACCUMULATION_LEVEL_COUNT,
  ACCUMULATION_LEVEL_LABELS,
  AccumulationLevel,
  accumulationLevelLabel,
  accumulationReservoirEmptyMessage,
  accumulationReservoirEntries,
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
// Spec 0082: tela "Criptos em Sobrecompra ou Sobrevenda".
import { LAYERS_ICON } from '../shared/layers-icon.js';
// Spec 0105: reservatório de 3 camadas "Acumulação em 2 Zonas mais Ativas".
import { EXPECTATION_RESERVOIR_ICON } from '../shared/expectation-reservoir-icon.js';
import {
  EXPECTATION_LEVEL_COUNT,
  EXPECTATION_LEVEL_LABELS,
  ExpectationLevel,
  expectationBubbleTooltip,
  expectationConfluenceTooltip,
  expectationDivergenceTooltip,
  expectationReservoirConfluence,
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
import {
  zoneChartPoints,
  zoneChartXRatio,
  zoneChartPointTooltip,
  zoneChartRegion,
  zoneChartSortPoints,
  zoneChartLayoutSize,
  ZONE_CHART_ZONES,
  type ZoneChartPoint,
  type ZoneChartRegion,
} from '../shared/zone-chart.js';
// Spec 0082; spec 0118: utilitários da tela "Criptos em Sobrecompra ou Sobrevenda".
import {
  stackChartEmptyMessage,
  STACK_CHART_Y_TICKS,
} from '../shared/stack-chart.js';
import type { MonitorRow, MonitorSnapshot } from '../shared/monitor-types.js';
// Spec 0127: panorama do BTCUSDT por tempo gráfico.
import { BTC_PANORAMA_ICON } from '../shared/btc-panorama-icon.js';
import {
  BTC_PANORAMA_COLUMNS,
  BTC_PANORAMA_IPC_ERROR,
  btcPanoramaCells,
  btcPanoramaColumnMessage,
  btcPanoramaMeta,
  btcPanoramaTooltip,
  type BtcPanoramaColumn,
} from '../shared/btc-panorama.js';
import { zoneChartCountTexts, zoneChartShare, zoneChartShareTooltip } from '../shared/zone-chart-share.js';
// Spec 0132: probabilidades de alta e de baixa no botão do panorama do BTCUSDT.
import {
  btcPanoramaProbability,
  btcPanoramaColumnScore,
  btcPanoramaProbabilityTooltip,
  formatBtcPanoramaPct,
} from '../shared/btc-panorama-probability.js';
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
  /** Spec 0134: contêiner da coluna "Par" com o logo e o código. */
  pairLabel: HTMLSpanElement;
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
  /** Spec 0137: célula da coluna "Probabilidade". */
  probability: HTMLTableCellElement;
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
// Spec 0048: botão de mola "Zona de Acumulação", à esquerda da previsão do tempo; substitui o check-box.
const accumulationBtn = $<HTMLButtonElement>('#market-accumulation');
$<HTMLSpanElement>('#market-accumulation-icon').innerHTML = ACCUMULATION_ICON;
const accumulationPctEl = $<HTMLSpanElement>('#market-accumulation-pct');
const tooltip = $<HTMLDivElement>('#tooltip');
const btcQueueBox = $<HTMLDivElement>('#btc-variation-queue');
const btcQueueCells = Array.from(btcQueueBox.querySelectorAll<HTMLSpanElement>('.btc-queue-cell'));

let snapshot: MonitorSnapshot | undefined;
/** Coluna escolhida; undefined = ordem padrão por marketcap decrescente. */
let sortKey: SortKey | undefined;
/** Marketcap por paridade (buscado uma vez pelo processo main); {} até chegar ou se a busca falhou. */
let marketCaps: MarketCaps = {};
/** Spec 0134: logos por paridade e URLs que falharam nesta tela. */
let cryptoLogos: CryptoLogos = {};
const failedCryptoLogos = new Set<string>();
let sortDir: SortDir = 'asc';
let hoveredSymbol: string | undefined;
let hoveredAnchor: HTMLElement | undefined;
const views = new Map<string, RowView>();
let currentOrder: string[] = [];
let filterQuery = '';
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
  td.colSpan = 13;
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


// Spec 0137: coluna "Probabilidade" de cada cripto da tabela principal.
function updateProbabilityCell(v: RowView, row: MonitorRow, snap: MonitorSnapshot): void {
  const td = v.probability;
  if (row.symbol === 'BTCUSDT') {
    if (td.dataset.probability !== 'reference') {
      td.dataset.probability = 'reference';
      td.replaceChildren(document.createTextNode('—'));
      td.title = 'A probabilidade do BTCUSDT é mostrada no botão da barra de status';
    }
    return;
  }
  let button = td.querySelector<HTMLButtonElement>('button.row-probability');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'row-probability';
    button.dataset.probabilitySymbol = row.symbol;
    // Spec 0138: o botão da linha mostra somente os percentuais, sem o ícone.
    const pct = document.createElement('span');
    pct.className = 'row-probability-pct';
    const up = document.createElement('span');
    up.className = 'panorama-share-up';
    const sep = document.createElement('span');
    sep.className = 'panorama-share-separator';
    sep.textContent = ' / ';
    const indecision = document.createElement('span');
    indecision.className = 'panorama-share-indecision';
    const sep2 = document.createElement('span');
    sep2.className = 'panorama-share-separator';
    sep2.textContent = ' / ';
    const down = document.createElement('span');
    down.className = 'panorama-share-down';
    pct.append(up, sep, indecision, sep2, down);
    button.append(pct);
    td.replaceChildren(button);
    td.title = '';
  }
  const panorama = snap.cryptoPanoramas?.[row.symbol];
  const p = btcPanoramaProbability(panorama);
  const ready = row.status === 'ok' && p.complete;
  const upText = ready ? formatBtcPanoramaPct(p.upPct) : '—';
  const downText = ready ? formatBtcPanoramaPct(p.downPct) : '—';
  const indecisionText = ready ? formatBtcPanoramaPct(p.indecisionPct) : '—';
  const key = upText + '|' + downText;
  if (td.dataset.probability !== key) {
    td.dataset.probability = key;
    button.querySelector<HTMLSpanElement>('.panorama-share-up')!.textContent = upText;
    button.querySelector<HTMLSpanElement>('.panorama-share-indecision')!.textContent = indecisionText;
    button.querySelector<HTMLSpanElement>('.panorama-share-down')!.textContent = downText;
  }
  const tip = row.symbol + '\n' + btcPanoramaProbabilityTooltip(p);
  if (button.title !== tip) {
    button.title = tip;
    button.setAttribute('aria-label', row.symbol + ': ' + tip.split('\n').slice(1).join(' · '));
  }
  button.setAttribute('aria-haspopup', 'dialog');
}

function createView(symbol: string): RowView {
  const tr = document.createElement('tr');
  tr.dataset.symbol = symbol;
  // Spec 0042: a primeira célula é a numeração "#", à esquerda de "Par". Spec 0093: 12 células, com "Variação Zona".
  const cells = Array.from({ length: 13 }, () => document.createElement('td'));
  cells.forEach((td) => tr.appendChild(td));
  const [idx, sym, change, btc, zone, zoneVar, most, least, extreme, since, signal, eye, probability] = cells;
  probability.className = 'probability-cell';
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
  const pairLabel = document.createElement('span');
  pairLabel.className = 'pair-label';
  const pairCode = document.createElement('span');
  pairCode.className = 'pair-code';
  pairCode.textContent = symbol;
  pairLabel.append(createPairLogoFallback(symbol), pairCode);
  sym.appendChild(pairLabel);
  change.className = 'num';
  btc.className = 'num';
  zone.className = 'center';
  most.className = 'center zone-list';
  least.className = 'center zone-list';
  extreme.className = 'center';
  since.className = 'num';
  signal.className = 'center signal';
  eye.className = 'center';
  return { tr, index: idx, symbol: sym, pairLabel, change, btc, zone, most, least, extreme, zoneVar, zoneVarBox, zoneVarWater, zoneVarPct, zoneVarShownFlash: 'none', zoneVarShownKey: undefined, since, signal, eye, probability };
}

// Spec 0134: logo circular imediatamente à esquerda do código, somente na tabela principal.
function createPairLogoFallback(symbol: string): HTMLSpanElement {
  const fallback = document.createElement('span');
  fallback.className = 'pair-logo-fallback';
  fallback.setAttribute('aria-hidden', 'true');
  fallback.textContent = cryptoLogoInitial(symbol);
  return fallback;
}

function renderPairLogo(view: RowView, symbol: string): void {
  const url = Object.prototype.hasOwnProperty.call(cryptoLogos, symbol) ? cryptoLogos[symbol] : undefined;
  const current = view.pairLabel.firstElementChild as HTMLElement | null;
  if (url && !failedCryptoLogos.has(url)) {
    if (current instanceof HTMLImageElement && current.dataset.logo === url) return;
    const img = document.createElement('img');
    img.className = 'pair-logo';
    img.width = 20;
    img.height = 20;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.draggable = false;
    img.referrerPolicy = 'no-referrer';
    img.dataset.logo = url;
    img.addEventListener('error', () => {
      failedCryptoLogos.add(url);
      if (img.parentElement === view.pairLabel) img.replaceWith(createPairLogoFallback(symbol));
    });
    img.src = url;
    if (current) current.replaceWith(img);
    else view.pairLabel.prepend(img);
  } else if (!current || !current.classList.contains('pair-logo-fallback')) {
    const fallback = createPairLogoFallback(symbol);
    if (current) current.replaceWith(fallback);
    else view.pairLabel.prepend(fallback);
  }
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
    // Spec 0077; spec 0118: contornos aplicados pelo mesmo auxiliar usado no painel da tela "Criptos em Sobrecompra ou Sobrevenda".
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
  // Spec 0133: o botão só mostra o ícone de casa; a dica e o nome acessível explicam a função.
  setTip(
    marketCapSortBtn,
    available
      ? 'Início — ordem por marketcap. Ordena da maior para a menor capitalização de mercado (padrão ao abrir o app)'
      : 'Início — ordem por marketcap. Marketcap indisponível (a busca na CoinMarketCap não retornou dados)',
  );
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

// Spec 0128: contagens dos compartimentos extremos, calculadas sobre todas as linhas do snapshot,
// sem considerar os filtros da tabela.
function setAccumulationCounts(el: HTMLElement, counts: AccumulationCounts): void {
  const [top, bottom] = accumulationCountTexts(counts);
  setShareText(el.querySelector<HTMLSpanElement>('.accumulation-count-top')!, top);
  setShareText(el.querySelector<HTMLSpanElement>('.accumulation-count-bottom')!, bottom);
}

function renderAccumulation(rows: readonly MonitorRow[], loading: boolean): void {
  const counts = accumulationCounts(rows);
  setAccumulationCounts(accumulationPctEl, counts);
  setTip(accumulationBtn, accumulationCountsTooltip(counts, loading));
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
      renderPairLogo(v, row.symbol);
    }
    updateView(v, row);
    updateProbabilityCell(v, row, snap);
  }
  // Tempo do mercado (todas as paridades, independente dos filtros).
  renderWeather(snap.rows);
  // Spec 0052: com o modal aberto, o reservatório acompanha cada atualização.
  if (reservoirOpen) renderReservoir(false);
  // Spec 0058: com o modal da Zona de Acumulação aberto, o reservatório de 5 níveis acompanha cada atualização.
  if (accOpen) renderAccumulationReservoir();
  // Spec 0082: com o modal aberto, o plano de zonas acompanha cada atualização.
  if (zoneChartOpen) renderZoneChart();
  // Spec 0105: com o modal aberto, o reservatório da Acumulação em 2 Zonas mais Ativas acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
  // Spec 0127: com o modal aberto, o panorama do BTCUSDT acompanha cada atualização.
  if (btcPanoramaOpen) renderBtcPanorama();
  renderBtcPanoramaProbability(snap);
  renderSignalShare(snap.rows);
  // Suporte e Resistência na linha de status (todas as paridades, independente dos filtros).
  renderSupportResistance(snap.rows);
  // Zona de Acumulação na linha de status (todas as paridades, independente dos filtros).
  renderAccumulation(snap.rows, snap.loading);
  // Spec 0123: Criptos em Sobrecompra ou Sobrevenda na linha de status (todas as paridades, independente dos filtros).
  renderZoneChartShare(snap);
  // Spec 0125: Acumulação em 2 Zonas mais Ativas na linha de status (todas as paridades, independente dos filtros).
  renderExpectationReservoirShare(snap);
  syncSupportResistanceButtons();
  syncSignalFilterButtons();
  // Ordena e depois filtra a lista já ordenada pelo texto atual da busca.
  // Sem coluna escolhida, vale a ordem por marketcap decrescente (sem marketcap: ordem atual).
  const ordered = sortKey ? sortRows(snap.rows, sortKey, sortDir, zoneVariationFillMap(zoneVariationState)) : sortByMarketCap(snap.rows, marketCaps);
  const textFiltered = filterRows(ordered, filterQuery);
  // Spec 0092: a etapa de filtragem da Lateralização foi removida junto com o botão.
  // Spec 0130: a etapa de filtragem de Sobrevendido e Sobrecomprado foi removida junto com os botões.
  // Spec 0072: Suporte e/ou Resistência (OU entre eles), em interseção com os demais filtros.
  const srFiltered = filterSupportResistance(textFiltered, supportOnly, resistanceOnly);
  // Spec 0058: o botão "Zona de Acumulação" não filtra mais a tabela; ele abre a Acumulação em 3 Zonas mais Ativas.
  // Spec 0116: Touro e/ou Urso (OU entre eles), última etapa da filtragem da tabela principal.
  const visible = filterMarketSignals(srFiltered, bullOnly, bearOnly);
  const filterActive = parseFilterTerms(filterQuery).length > 0 || supportOnly || resistanceOnly || bullOnly || bearOnly;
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

// Spec 0133: botão de início (ícone de casa), antigo "Ordem por marketcap": limpa a coluna escolhida e volta à ordem padrão.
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
  const signal = marketSoundAlarmGate.check(snap, Date.now(), savedSettings.soundAlarm);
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
    // Spec 0058: com o modal aberto, Acumulação em 3 Zonas mais Ativas também é redesenhada quando o marketcap chega.
    if (accOpen) renderAccumulationReservoir();
  // Spec 0082: com o modal aberto, o plano de zonas acompanha cada atualização.
  if (zoneChartOpen) renderZoneChart();
  // Spec 0105: com o modal aberto, o reservatório da Acumulação em 2 Zonas mais Ativas acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
    render();
  })
  .catch((err) => {
    console.error('Falha ao obter o marketcap:', err);
  });
// Spec 0134: logos pedidos uma única vez; ao chegar, só a coluna "Par" é atualizada.
void window.seism
  .getCryptoLogos()
  .then((logos) => {
    cryptoLogos = logos ?? {};
    for (const [symbol, view] of views) renderPairLogo(view, symbol);
  })
  .catch((err) => {
    console.error('Falha ao obter os logos das criptomoedas:', err);
  });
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
// Spec 0058: modal da Acumulação em 3 Zonas mais Ativas (5 níveis), aberto pelo botão "Zona de Acumulação".
// Mesmo padrão do reservatório de zonas (spec 0052): mesmo visual, mesmo posicionamento (layoutReservoir com 5 faixas),
// e mesmas cores pelo último movimento.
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

/** Redesenha a Acumulação em 3 Zonas mais Ativas com o último snapshot. */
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
  const layout = layoutReservoir(entries, { width, height }, ACCUMULATION_LEVEL_COUNT, ACCUMULATION_LABEL_WIDTH);
  for (let level = 1; level <= ACCUMULATION_LEVEL_COUNT; level++) {
    const el = accCountEls.get(level)!;
    const text = String(layout.counts[level - 1]);
    if (el.textContent !== text) el.textContent = text;
  }
  const zoneOf = new Map(snap.rows.map((r) => [r.symbol, r.zone ?? 0]));
  // Linha do snapshot atual por símbolo, para avaliar a divergência e a confluência.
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
    const row = rowOf.get(b.symbol);
    // Spec 0112: recalculada a cada renderização, pois o círculo é reaproveitado.
    const divergence = row !== undefined ? accumulationReservoirDivergence(row) : undefined;
    el.classList.toggle('reservoir-bubble--divergence', divergence !== undefined);
    // Spec 0117: recalculada a cada renderização, pois o círculo é reaproveitado.
    const confluence = row !== undefined ? accumulationReservoirConfluence(row) : undefined;
    el.classList.toggle('reservoir-bubble--confluence', confluence !== undefined);
    const level = b.zone as AccumulationLevel;
    const tip =
      b.symbol + ' · Z' + zone + ' · ' + accumulationLevelLabel(level) + ' · ' + movementLabel(movement) +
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
// Spec 0118: auxiliares mantidos para a tela "Criptos em Sobrecompra ou Sobrevenda" (a tela "Volatilidade por Acumulação" foi removida).

const STACK_SELECTION_HINT = 'Clique em um círculo para ver as zonas contabilizadas';
function stackEl(cls: string, text?: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

window.addEventListener('resize', () => {
  // Spec 0082: com o modal aberto, o plano de zonas acompanha cada atualização.
  if (zoneChartOpen) renderZoneChart();
  // Spec 0105: com o modal aberto, o reservatório da Acumulação em 2 Zonas mais Ativas acompanha cada atualização.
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
// Spec 0082: botão de camadas e modal da tela "Criptos em Sobrecompra ou Sobrevenda".

const layersBtn = $<HTMLButtonElement>('#market-layers');
const layersIcon = $<HTMLSpanElement>('#market-layers-icon');
const zoneBackdrop = $<HTMLDivElement>('#zone-chart-backdrop');
const zoneCloseBtn = $<HTMLButtonElement>('#zone-chart-close');
const zoneMetaEl = $<HTMLSpanElement>('#zone-chart-meta');
const zoneBody = $<HTMLDivElement>('#zone-chart-body');
let zoneChartOpen = false;
let zoneSelectedSymbol: string | undefined;
let zoneSelectionEl: HTMLDivElement | undefined;
let zoneDetailEl: HTMLDivElement | undefined;
let zoneChart: HTMLDivElement | undefined;
let zonePlot: HTMLDivElement | undefined;
const zoneListEls = new Map<ZoneChartRegion, HTMLDivElement>();
const zoneListEmptyEls = new Map<ZoneChartRegion, HTMLDivElement>();
const zoneCircleEls = new Map<string, HTMLDivElement>();
layersIcon.innerHTML = LAYERS_ICON;

// Spec 0123: botão de camadas, atualizado com o modal aberto ou fechado. Spec 0140: quantidade de criptos.
// Spec 0139: à esquerda, em azul, a sobrecompra (quadrado laranja do modal); à direita, em laranja, a sobrevenda (quadrado azul do modal).
const layersPctEl = $<HTMLSpanElement>('#market-layers-pct');
const layersBlueEl = layersPctEl.querySelector<HTMLSpanElement>('.layers-share-blue')!;
const layersOrangeEl = layersPctEl.querySelector<HTMLSpanElement>('.layers-share-orange')!;

function renderZoneChartShare(snap: MonitorSnapshot): void {
  const share = zoneChartShare(snap.rows);
  const [overbought, oversold] = zoneChartCountTexts(share);
  setShareText(layersBlueEl, overbought);
  setShareText(layersOrangeEl, oversold);
  setTip(layersBtn, zoneChartShareTooltip(share, snap.loading));
}

function buildZoneChart(): void {
  if (zoneChart) return;
  const chart = document.createElement('div');
  chart.id = 'zone-chart';
  chart.className = 'stack-chart zone-chart';
  const plot = document.createElement('div');
  plot.className = 'stack-chart-plot';
  // Spec 0122: círculos lado a lado dentro dos quadrados azul e laranja.
  for (const region of ['blue', 'orange'] as ZoneChartRegion[]) {
    const list = document.createElement('div');
    list.className = 'zone-chart-list zone-chart-list--' + region;
    const message = document.createElement('div');
    message.className = 'zone-chart-list-empty';
    message.hidden = true;
    list.append(message);
    plot.append(list);
    zoneListEls.set(region, list);
    zoneListEmptyEls.set(region, message);
  }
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
  chart.append(plot);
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
}

function renderZoneChart(): void {
  buildZoneChart();
  const plot = zonePlot!;
  // Spec 0122: analisa todas as criptos válidas do snapshot, sem recorte por marketcap.
  const points = snapshot ? zoneChartPoints(snapshot.rows) : [];
  const meta = snapshot ? reservoirMeta(snapshot.timeframe, points.length, snapshot.lastCycleAt) : '';
  if (zoneMetaEl.textContent !== meta) zoneMetaEl.textContent = meta;

  for (const el of Array.from(plot.querySelectorAll<HTMLElement>(':scope > :not(.zone-chart-list):not(.zone-chart-highlight)'))) el.remove();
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

  const loading = !snapshot || (snapshot.loading && points.length === 0);
  const byRegion: Record<ZoneChartRegion, ZoneChartPoint[]> = { blue: [], orange: [] };
  for (const p of points) {
    const region = zoneChartRegion(p);
    if (region) byRegion[region].push(p);
  }
  const shownPoints: ZoneChartPoint[] = [];
  const seen = new Set<string>();
  for (const region of ['blue', 'orange'] as ZoneChartRegion[]) {
    const list = zoneListEls.get(region)!;
    const message = zoneListEmptyEls.get(region)!;
    const items = zoneChartSortPoints(byRegion[region]);
    shownPoints.push(...items);
    const size = zoneChartLayoutSize(items.length, list.clientWidth, list.clientHeight);
    for (const p of items) {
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
      }
      if (el.parentElement !== list) list.append(el);
      if (el.textContent !== p.label) el.textContent = p.label;
      el.classList.toggle('zone-chart-circle--top', p.lastExtreme === 'top');
      el.classList.toggle('zone-chart-circle--bottom', p.lastExtreme === 'bottom');
      const tip = zoneChartPointTooltip(p);
      if (el.title !== tip) el.title = tip;
      const diameter = size.diameter + 'px';
      if (el.style.width !== diameter) {
        el.style.width = diameter;
        el.style.height = diameter;
      }
      const fontSize = size.fontSize + 'px';
      if (el.style.fontSize !== fontSize) el.style.fontSize = fontSize;
      const borderWidth = size.borderWidth + 'px';
      if (el.style.borderWidth !== borderWidth) el.style.borderWidth = borderWidth;
    }
    // Mantém a ordem alfabética sem recriar os círculos que já estão no lugar.
    let cursor: ChildNode | null = message.nextSibling;
    for (const p of items) {
      const el = zoneCircleEls.get(p.symbol)!;
      if (cursor === el) {
        cursor = cursor.nextSibling;
      } else {
        list.insertBefore(el, cursor);
      }
    }
    const text = items.length === 0 ? (loading ? stackChartEmptyMessage(true) : 'Nenhuma cripto') : '';
    if (message.textContent !== text) message.textContent = text;
    message.hidden = text === '';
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
  renderZoneDetail(shownPoints);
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
  for (const list of zoneListEls.values()) list.scrollTop = 0;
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
  // Spec 0105: com o modal aberto, o reservatório da Acumulação em 2 Zonas mais Ativas acompanha cada atualização.
  if (expectationReservoirOpen) renderExpectationReservoir();
});


// ---------------------------------------------------------------------------
// Spec 0105: botão "Acumulação em 2 Zonas mais Ativas" (à direita do botão da tela "Acumulação em 3 Zonas mais Ativas", spec 0125) e modal do reservatório de 3 camadas.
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

// Spec 0128: contagens do botão da tela "Acumulação em 2 Zonas mais Ativas", com o modal aberto ou fechado.
const expectationPctEl = $<HTMLSpanElement>('#market-expectation-pct');

function renderExpectationReservoirShare(snap: MonitorSnapshot): void {
  const counts = expectationReservoirCounts(snap.rows);
  setAccumulationCounts(expectationPctEl, counts);
  setTip(expectationBtn, expectationReservoirCountsTooltip(counts, snap.loading));
}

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

/** Redesenha o reservatório da Acumulação em 2 Zonas mais Ativas com o último snapshot. */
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
  const meta = expectationReservoirMeta(snap.timeframe, entries.length, snap.lastCycleAt);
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
    const confluence = row !== undefined ? expectationReservoirConfluence(row) : undefined;
    const cls = 'expectation-dot ' + EXPECTATION_DOT_CLASS[level] +
      (divergence !== undefined ? ' expectation-dot--divergence' : '') +
      (confluence !== undefined ? ' expectation-dot--confluence' : '');
    if (v.dot.className !== cls) v.dot.className = cls;
    if (v.dot.dataset.level !== String(level)) v.dot.dataset.level = String(level);
    const entry = entryOf.get(b.symbol);
    if (entry) {
      const zoneBorderColor = zoneBorder(entry.actualZone);
      if (v.inner.style.getPropertyValue('--expectation-zone-border') !== zoneBorderColor) {
        v.inner.style.setProperty('--expectation-zone-border', zoneBorderColor);
      }
      const tip = expectationBubbleTooltip(entry) + expectationDivergenceTooltip(divergence) + expectationConfluenceTooltip(confluence);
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

// ---------------------------------------------------------------------------
// Spec 0127: botão e modal "Probabilidade de Alta ou Baixa" (título desde a spec 0133).
// Grade de 8 zonas (Z8 no topo, Z1 embaixo) por 4 tempos gráficos (15min, 30min, 1h, 4h), somente do BTCUSDT.
// Cada célula reserva dois espaços: à esquerda, azul (mais ativa) ou laranja (menos ativa); à direita, branco (preço atual).

const panoramaBtn = $<HTMLButtonElement>('#market-panorama');
const panoramaIcon = $<HTMLSpanElement>('#market-panorama-icon');
const panoramaBackdrop = $<HTMLDivElement>('#btc-panorama-backdrop');
const panoramaCloseBtn = $<HTMLButtonElement>('#btc-panorama-close');
const panoramaMetaEl = $<HTMLSpanElement>('#btc-panorama-meta');
const panoramaBody = $<HTMLDivElement>('#btc-panorama-body');
let btcPanoramaOpen = false;
/** Spec 0137: cripto exibida no modal. */
let panoramaSymbol = 'BTCUSDT';
let panoramaOpener: HTMLElement | undefined;
let panoramaBuilt = false;
let panoramaIpcError = false;
const panoramaStatusEls = new Map<string, HTMLElement>();
/** Spec 0143: cabeçalhos e pontuações de cada tempo gráfico. */
const panoramaHeadEls = new Map<string, { head: HTMLElement; score: HTMLElement; description: HTMLElement }>();
const panoramaCellEls = new Map<string, { left: HTMLElement; right: HTMLElement }>();
let panoramaErrorEl: HTMLDivElement | undefined;

panoramaIcon.innerHTML = BTC_PANORAMA_ICON;
// Spec 0132: percentuais do botão, atualizados com o modal aberto ou fechado.
const panoramaPctEl = $<HTMLSpanElement>('#market-panorama-pct');
const panoramaUpEl = panoramaPctEl.querySelector<HTMLSpanElement>('.panorama-share-up')!;
const panoramaIndecisionEl = panoramaPctEl.querySelector<HTMLSpanElement>('.panorama-share-indecision')!;
const panoramaDownEl = panoramaPctEl.querySelector<HTMLSpanElement>('.panorama-share-down')!;

function renderBtcPanoramaProbability(snap: MonitorSnapshot): void {
  const p = btcPanoramaProbability(snap.btcPanorama);
  setShareText(panoramaUpEl, formatBtcPanoramaPct(p.upPct));
  setShareText(panoramaIndecisionEl, formatBtcPanoramaPct(p.indecisionPct));
  setShareText(panoramaDownEl, formatBtcPanoramaPct(p.downPct));
  setTip(panoramaBtn, btcPanoramaProbabilityTooltip(p));
}

function buildBtcPanorama(): void {
  if (panoramaBuilt) return;
  panoramaBuilt = true;
  const error = document.createElement('div');
  error.className = 'btc-panorama-error';
  error.hidden = true;
  panoramaErrorEl = error;

  const columns = document.createElement('div');
  columns.className = 'btc-panorama-columns';
  columns.setAttribute('role', 'row');
  const corner = document.createElement('div');
  corner.className = 'btc-panorama-corner';
  corner.setAttribute('role', 'columnheader');
  corner.textContent = 'Zona';
  columns.append(corner);
  for (const col of BTC_PANORAMA_COLUMNS) {
    const head = document.createElement('div');
    head.className = 'btc-panorama-column';
    head.setAttribute('role', 'columnheader');
    const label = document.createElement('div');
    label.className = 'btc-panorama-column-label';
    label.textContent = col.label;
    const score = document.createElement('span');
    score.className = 'btc-panorama-column-score';
    score.hidden = true;
    score.setAttribute('aria-hidden', 'true');
    const heading = document.createElement('div');
    heading.className = 'btc-panorama-column-heading';
    heading.append(label, score);
    const description = document.createElement('span');
    description.className = 'btc-panorama-score-description';
    const status = document.createElement('div');
    status.className = 'btc-panorama-column-status';
    head.append(heading, description, status);
    columns.append(head);
    panoramaStatusEls.set(col.timeframe, status);
    panoramaHeadEls.set(col.timeframe, { head, score, description });
  }

  const tank = document.createElement('div');
  tank.id = 'btc-panorama-tank';
  tank.className = 'reservoir-tank btc-panorama-tank';
  const grid = document.createElement('div');
  grid.className = 'btc-panorama-grid';
  grid.setAttribute('role', 'table');
  grid.setAttribute('aria-label', 'Probabilidade de Alta ou Baixa: ' + panoramaSymbol + ' por zona e tempo gráfico');
  for (let zone = 8; zone >= 1; zone--) {
    const rowLabel = document.createElement('div');
    rowLabel.className = 'btc-panorama-rowlabel reservoir-label';
    rowLabel.setAttribute('role', 'rowheader');
    rowLabel.dataset.zone = String(zone);
    rowLabel.style.color = zoneColor(zone);
    rowLabel.textContent = 'Z' + zone;
    grid.append(rowLabel);
    for (const col of BTC_PANORAMA_COLUMNS) {
      const cell = document.createElement('div');
      cell.className = 'btc-panorama-cell' + (zone % 2 === 0 ? ' btc-panorama-row--even' : '');
      cell.setAttribute('role', 'cell');
      cell.dataset.zone = String(zone);
      cell.dataset.timeframe = col.timeframe;
      const left = document.createElement('span');
      left.className = 'btc-panorama-slot btc-panorama-slot--left';
      const right = document.createElement('span');
      right.className = 'btc-panorama-slot btc-panorama-slot--right';
      cell.append(left, right);
      grid.append(cell);
      panoramaCellEls.set(col.timeframe + ':' + zone, { left, right });
    }
  }
  tank.append(grid);

  const legend = document.createElement('div');
  legend.className = 'btc-panorama-legend';
  const items: [string, string][] = [
    ['most', '3 zonas mais ativas'],
    ['least', '2 zonas menos ativas'],
    ['price', 'Preço atual'],
  ];
  for (const [kind, text] of items) {
    const item = document.createElement('span');
    const dot = document.createElement('i');
    dot.className = 'btc-panorama-circle--' + kind;
    const label = document.createElement('span');
    label.textContent = text;
    item.append(dot, label);
    legend.append(item);
  }
  panoramaBody.append(error, columns, tank, legend);

  // Spec 0143: o cabeçalho e a área dos círculos são irmãos; a camada se estende até a base da grade.
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => updatePanoramaOverlays());
    observer.observe(panoramaBody);
    observer.observe(columns);
    observer.observe(tank);
    observer.observe(grid);
  }
}

function updatePanoramaOverlays(): void {
  if (!btcPanoramaOpen) return;
  const grid = panoramaBody.querySelector<HTMLElement>('.btc-panorama-grid');
  if (!grid) return;
  const bottom = grid.getBoundingClientRect().bottom;
  for (const { head } of panoramaHeadEls.values()) {
    const rect = head.getBoundingClientRect();
    if (rect.height === 0) continue;
    const value = Math.max(0, bottom - rect.bottom) + 'px';
    if (head.style.getPropertyValue('--btc-panorama-overlay-extension') !== value) {
      head.style.setProperty('--btc-panorama-overlay-extension', value);
    }
  }
}

function setPanoramaCircle(slot: HTMLElement, kind: 'most' | 'least' | 'price' | undefined, tip: string): void {
  const current = slot.firstElementChild as HTMLElement | null;
  if (!kind) {
    if (current) slot.replaceChildren();
    return;
  }
  const cls = 'btc-panorama-circle btc-panorama-circle--' + kind;
  if (current && current.className === cls) {
    if (current.title !== tip) {
      current.title = tip;
      current.setAttribute('aria-label', tip);
    }
    return;
  }
  const circle = document.createElement('span');
  circle.className = cls;
  circle.setAttribute('role', 'img');
  circle.title = tip;
  circle.setAttribute('aria-label', tip);
  slot.replaceChildren(circle);
}

function renderBtcPanoramaColumn(column: BtcPanoramaColumn | undefined, timeframe: string): void {
  const header = panoramaHeadEls.get(timeframe);
  if (header) {
    const def = BTC_PANORAMA_COLUMNS.find((c) => c.timeframe === timeframe);
    const score = btcPanoramaColumnScore(column, def?.label ?? timeframe);
    const el = header.score;
    const cls = 'btc-panorama-column-score' + (score.direction ? ' btc-panorama-column-score--' + score.direction : '');
    if (el.textContent !== score.text) el.textContent = score.text;
    if (el.className !== cls) el.className = cls;
    const hidden = score.text === '';
    if (el.hidden !== hidden) el.hidden = hidden;
    const tip = hidden ? '' : score.description;
    for (const attr of ['title', 'aria-label']) {
      if (tip) {
        if (el.getAttribute(attr) !== tip) el.setAttribute(attr, tip);
      } else if (el.hasAttribute(attr)) {
        el.removeAttribute(attr);
      }
    }
    if (header.description.textContent !== score.description) header.description.textContent = score.description;
    if (header.head.classList.contains('btc-panorama-column--no-score') !== score.noScore) {
      header.head.classList.toggle('btc-panorama-column--no-score', score.noScore);
    }
  }
  const statusEl = panoramaStatusEls.get(timeframe);
  if (statusEl) {
    const msg = column ? btcPanoramaColumnMessage(column) : { text: 'Carregando…', tip: '' };
    if (statusEl.textContent !== msg.text) statusEl.textContent = msg.text;
    if (statusEl.title !== msg.tip) statusEl.title = msg.tip;
  }
  const data = column && column.status !== 'unavailable' ? column.data : undefined;
  const cells = data ? btcPanoramaCells(data) : [];
  const label = column?.label ?? timeframe;
  for (let zone = 1; zone <= 8; zone++) {
    const slots = panoramaCellEls.get(timeframe + ':' + zone);
    if (!slots) continue;
    const cell = cells.find((c) => c.zone === zone);
    if (!data || !cell) {
      setPanoramaCircle(slots.left, undefined, '');
      setPanoramaCircle(slots.right, undefined, '');
      continue;
    }
    setPanoramaCircle(
      slots.left,
      cell.left,
      cell.left ? btcPanoramaTooltip(data, label, zone, cell.left, cell.leftRank) : '',
    );
    setPanoramaCircle(slots.right, cell.price ? 'price' : undefined, cell.price ? btcPanoramaTooltip(data, label, zone, 'price') : '');
  }
}

function renderBtcPanorama(): void {
  if (!btcPanoramaOpen) return;
  buildBtcPanorama();
  const grid = panoramaBody.querySelector('.btc-panorama-grid');
  const label = 'Probabilidade de Alta ou Baixa: ' + panoramaSymbol + ' por zona e tempo gráfico';
  if (grid && grid.getAttribute('aria-label') !== label) grid.setAttribute('aria-label', label);
  const panorama = panoramaSymbol === 'BTCUSDT' ? snapshot?.btcPanorama : snapshot?.cryptoPanoramas?.[panoramaSymbol];
  const meta = btcPanoramaMeta(panorama?.updatedAt, panoramaSymbol);
  if (panoramaMetaEl.textContent !== meta) panoramaMetaEl.textContent = meta;
  if (panoramaErrorEl) {
    panoramaErrorEl.hidden = !panoramaIpcError;
    panoramaErrorEl.textContent = panoramaIpcError ? 'Não foi possível carregar o panorama de ' + panoramaSymbol : '';
  }
  for (const col of BTC_PANORAMA_COLUMNS) {
    renderBtcPanoramaColumn(panorama?.columns.find((c) => c.timeframe === col.timeframe), col.timeframe);
  }
  updatePanoramaOverlays();
}

function openBtcPanorama(symbol = 'BTCUSDT', opener?: HTMLElement): void {
  panoramaSymbol = symbol;
  panoramaOpener = opener;
  btcPanoramaOpen = true;
  panoramaIpcError = false;
  panoramaBackdrop.hidden = false;
  buildBtcPanorama();
  renderBtcPanorama();
  panoramaCloseBtn.focus();
  if (symbol !== 'BTCUSDT') {
    void window.seism.setCryptoPanoramaOpen(symbol).catch((err) => console.error('Falha ao priorizar o panorama de ' + symbol + ':', err));
  }
  void window.seism
    .setBtcPanoramaOpen(true)
    .then((panorama) => {
      if (!btcPanoramaOpen) return;
      if (snapshot) {
        snapshot = { ...snapshot, btcPanorama: panorama };
        renderBtcPanoramaProbability(snapshot);
      }
      panoramaIpcError = false;
      renderBtcPanorama();
    })
    .catch((err) => {
      console.error('Falha ao abrir o panorama do BTCUSDT:', err);
      if (!btcPanoramaOpen) return;
      panoramaIpcError = true;
      renderBtcPanorama();
    });
}

function closeBtcPanorama(): void {
  if (!btcPanoramaOpen) return;
  btcPanoramaOpen = false;
  panoramaBackdrop.hidden = true;
  const opener = panoramaOpener;
  panoramaOpener = undefined;
  if (opener && opener.isConnected) opener.focus();
  else panoramaBtn.focus();
  if (panoramaSymbol !== 'BTCUSDT') {
    void window.seism.setCryptoPanoramaOpen(null).catch((err) => console.error('Falha ao encerrar a prioridade do panorama:', err));
  }
  panoramaSymbol = 'BTCUSDT';
  void window.seism.setBtcPanoramaOpen(false).catch((err) => console.error('Falha ao fechar o panorama do BTCUSDT:', err));
}

panoramaBtn.addEventListener('click', () => openBtcPanorama('BTCUSDT', panoramaBtn));
panoramaCloseBtn.addEventListener('click', () => closeBtcPanorama());
panoramaBackdrop.addEventListener('click', (ev) => {
  if (ev.target === panoramaBackdrop) closeBtcPanorama();
});
document.addEventListener('keydown', (ev) => {
  if (btcPanoramaOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeBtcPanorama();
  }
});

document.getElementById('rows')!.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement | null;
  const button = target?.closest<HTMLButtonElement>('button.row-probability');
  const symbol = button?.dataset.probabilitySymbol;
  if (!button || !symbol) return;
  ev.stopPropagation();
  openBtcPanorama(symbol, button);
});

// ---------------------------------------------------------------------------
// Spec 0141: modal de configurações, temas e alerta sonoro configurável.

let savedSettings: AppSettings = defaultAppSettings();
let draftSettings: AppSettings = cloneAppSettings(savedSettings);
let settingsOpen = false;

const settingsOpenBtn = $<HTMLButtonElement>('#settings-open');
const settingsBackdrop = $<HTMLDivElement>('#settings-backdrop');
const settingsCloseBtn = $<HTMLButtonElement>('#settings-close');
const settingsCancelBtn = $<HTMLButtonElement>('#settings-cancel');
const settingsSaveBtn = $<HTMLButtonElement>('#settings-save');
const settingsBody = $<HTMLDivElement>('#settings-body');
const settingsError = $<HTMLSpanElement>('#settings-error');

const SETTINGS_THEME_SWATCHES: Record<ThemeId, [string, string, string, string]> = {
  'dark-default': ['#131722', '#1e222d', '#d1d4dc', '#2962ff'],
  'dark-graphite': ['#121212', '#1e1e1e', '#e0e0e0', '#4dabff'],
  'dark-deep-blue': ['#0b1220', '#111a2e', '#d6e0f0', '#38bdf8'],
};

function applyTheme(theme: ThemeId): void {
  if (theme === 'dark-default') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
}

function settingsIcon(svg: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'signal-share-icon';
  span.innerHTML = svg;
  return span;
}

function thresholdSelect(value: number, onChange: (v: number) => void): HTMLSelectElement {
  const select = document.createElement('select');
  for (let n = 1; n <= 100; n++) {
    const option = document.createElement('option');
    option.value = String(n);
    option.textContent = n + '%';
    select.append(option);
  }
  select.value = String(value);
  select.addEventListener('change', () => onChange(Number(select.value)));
  return select;
}

/** Spec 0145: somente os valores possíveis da Probabilidade de Alta ou Baixa. */
function probabilitySelect(value: number, onChange: (v: number) => void): HTMLSelectElement {
  const select = document.createElement('select');
  for (const n of PROBABILITY_THRESHOLDS) {
    const option = document.createElement('option');
    option.value = String(n);
    option.textContent = n + '%';
    select.append(option);
  }
  select.value = String(value);
  select.addEventListener('change', () => onChange(Number(select.value)));
  return select;
}

function pointsSelect(value: number, onChange: (v: number) => void): HTMLSelectElement {
  const select = thresholdSelect(value, onChange);
  for (const option of Array.from(select.options)) option.textContent = option.value;
  return select;
}

function radioGroup<T extends string>(
  name: string,
  options: [T, string][],
  value: T,
  onChange: (v: T) => void,
): HTMLSpanElement {
  const group = document.createElement('span');
  group.className = 'settings-radio-group';
  for (const [optionValue, label] of options) {
    const wrap = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = optionValue;
    input.checked = optionValue === value;
    input.addEventListener('change', () => { if (input.checked) onChange(optionValue); });
    wrap.append(input, document.createTextNode(label));
    group.append(wrap);
  }
  return group;
}

function labeled(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  if (text) label.append(document.createTextNode(text));
  label.append(control);
  return label;
}

interface SettingsRowSpec {
  icons: string[];
  name: string;
  enabled: boolean;
  fields: (fields: HTMLDivElement) => void;
  reset: () => void;
  setEnabled: (enabled: boolean) => void;
}

function settingsRow(spec: SettingsRowSpec): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'settings-row' + (spec.enabled ? '' : ' is-disabled');
  const icons = document.createElement('span');
  icons.className = 'settings-icons';
  for (const svg of spec.icons) icons.append(settingsIcon(svg));
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = spec.enabled;
  check.setAttribute('aria-label', 'Habilitar ' + spec.name);
  const name = document.createElement('span');
  name.className = 'settings-name';
  name.textContent = spec.name;
  const fields = document.createElement('div');
  fields.className = 'settings-fields';
  spec.fields(fields);
  const setDisabled = (disabled: boolean): void => {
    row.classList.toggle('is-disabled', disabled);
    for (const el of Array.from(fields.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select'))) el.disabled = disabled;
  };
  setDisabled(!spec.enabled);
  check.addEventListener('change', () => {
    // Desmarcar ou marcar volta os campos desta linha ao padrão.
    spec.reset();
    spec.setEnabled(check.checked);
    renderSettingsForm();
  });
  row.append(icons, check, name, fields);
  return row;
}

function blockRows(side: AlarmSide): SettingsRowSpec[] {
  const block = draftSettings.soundAlarm[side];
  const defaults = defaultAlarmBlock(side);
  const prefix = side + '-';
  const threshold = (key: 'bull' | 'bear' | 'weather', icons: string[], name: string): SettingsRowSpec => ({
    icons,
    name,
    enabled: block[key].enabled,
    fields: (fields) => fields.append(labeled('', thresholdSelect(block[key].min, (v) => { block[key].min = v; }))),
    reset: () => { block[key] = { ...defaults[key] }; },
    setEnabled: (enabled) => { block[key].enabled = enabled; },
  });
  return [
    threshold('bull', [SIGNAL_ICONS.bull], 'Touro'),
    threshold('bear', [SIGNAL_ICONS.bear], 'Urso'),
    {
      icons: [ACCUMULATION_ICON],
      name: 'Acumulação em 3 Zonas mais Ativas',
      enabled: block.accumulation3.enabled,
      fields: (fields) => {
        fields.append(radioGroup(prefix + 'a3-51', [
          ['level5>level1', 'Nível 5 > Nível 1'],
          ['level1>level5', 'Nível 1 > Nível 5'],
        ], block.accumulation3.level5VsLevel1, (v) => { block.accumulation3.level5VsLevel1 = v; }));
        fields.append(radioGroup(prefix + 'a3-42', [
          ['level4>level2', 'Nível 4 > Nível 2'],
          ['level2>level4', 'Nível 2 > Nível 4'],
        ], block.accumulation3.level4VsLevel2, (v) => { block.accumulation3.level4VsLevel2 = v; }));
      },
      reset: () => { block.accumulation3 = { ...defaults.accumulation3 }; },
      setEnabled: (enabled) => { block.accumulation3.enabled = enabled; },
    },
    {
      icons: [EXPECTATION_RESERVOIR_ICON],
      name: 'Acumulação em 2 Zonas mais Ativas',
      enabled: block.accumulation2.enabled,
      fields: (fields) => {
        fields.append(radioGroup(prefix + 'a2', [
          ['above>below', 'Acima > Abaixo'],
          ['below>above', 'Abaixo > Acima'],
        ], block.accumulation2.aboveVsBelow, (v) => { block.accumulation2.aboveVsBelow = v; }));
      },
      reset: () => { block.accumulation2 = { ...defaults.accumulation2 }; },
      setEnabled: (enabled) => { block.accumulation2.enabled = enabled; },
    },
    {
      icons: [LAYERS_ICON],
      name: 'Criptos em Sobrecompra ou Sobrevenda',
      enabled: block.overboughtOversold.enabled,
      fields: (fields) => {
        fields.append(radioGroup(prefix + 'oo', [
          ['overbought>oversold', 'Sobrecompra > Sobrevenda'],
          ['oversold>overbought', 'Sobrevenda > Sobrecompra'],
        ], block.overboughtOversold.criterion, (v) => { block.overboughtOversold.criterion = v; }));
      },
      reset: () => { block.overboughtOversold = { ...defaults.overboughtOversold }; },
      setEnabled: (enabled) => { block.overboughtOversold.enabled = enabled; },
    },
    {
      icons: [BTC_PANORAMA_ICON],
      name: 'Probabilidade de Alta ou Baixa',
      enabled: block.probability.enabled,
      fields: (fields) => {
        fields.append(labeled('Alta ', probabilitySelect(block.probability.upMin, (v) => { block.probability.upMin = v; })));
        fields.append(labeled('Baixa ', probabilitySelect(block.probability.downMin, (v) => { block.probability.downMin = v; })));
      },
      reset: () => { block.probability = { ...defaults.probability }; },
      setEnabled: (enabled) => { block.probability.enabled = enabled; },
    },
    threshold('weather', [WEATHER_ICONS[1]], 'Condição do Tempo'),
  ];
}

function renderSettingsForm(): void {
  settingsBody.replaceChildren();

  const themeSection = document.createElement('section');
  themeSection.className = 'settings-section';
  const themeTitle = document.createElement('h3');
  themeTitle.textContent = 'Tema';
  const themes = document.createElement('div');
  themes.className = 'settings-themes';
  for (const id of THEME_IDS) {
    const label = document.createElement('label');
    label.className = 'settings-theme';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'settings-theme';
    input.value = id;
    input.checked = draftSettings.theme === id;
    input.addEventListener('change', () => {
      if (!input.checked) return;
      draftSettings.theme = id;
      applyTheme(id);
    });
    const swatches = document.createElement('span');
    swatches.className = 'settings-swatches';
    for (const color of SETTINGS_THEME_SWATCHES[id]) {
      const sw = document.createElement('span');
      sw.className = 'settings-swatch';
      sw.style.background = color;
      swatches.append(sw);
    }
    label.append(input, document.createTextNode(THEME_LABELS[id]), swatches);
    themes.append(label);
  }
  themeSection.append(themeTitle, themes);

  const alarmSection = document.createElement('section');
  alarmSection.className = 'settings-section';
  const alarmTitle = document.createElement('h3');
  alarmTitle.textContent = 'Alerta sonoro';
  const shared = document.createElement('div');
  shared.className = 'settings-shared';
  const sharedTitle = document.createElement('h4');
  sharedTitle.textContent = 'Diferença Suporte × Resistência';
  const note = document.createElement('p');
  note.className = 'settings-note';
  note.textContent = 'Vale para os dois alarmes: Compra quando Suporte − Resistência ≥ N; Venda quando Resistência − Suporte ≥ N.';
  const diff = draftSettings.soundAlarm.supportResistanceDiff;
  shared.append(sharedTitle, note, settingsRow({
    icons: [SUPPORT_RESISTANCE_ICONS.support, SUPPORT_RESISTANCE_ICONS.resistance],
    name: 'Diferença mínima (pontos)',
    enabled: diff.enabled,
    fields: (fields) => fields.append(labeled('', pointsSelect(diff.min, (v) => { diff.min = v; }))),
    reset: () => { draftSettings.soundAlarm.supportResistanceDiff = { enabled: true, min: 25 }; },
    setEnabled: (enabled) => { draftSettings.soundAlarm.supportResistanceDiff.enabled = enabled; },
  }));

  const grid = document.createElement('div');
  grid.className = 'settings-alarm-grid';
  for (const side of ['buy', 'sell'] as AlarmSide[]) {
    const block = document.createElement('div');
    block.className = 'settings-block';
    block.dataset.side = side;
    const h = document.createElement('h4');
    h.textContent = side === 'buy' ? 'Compra' : 'Venda';
    block.append(h);
    for (const spec of blockRows(side)) block.append(settingsRow(spec));
    grid.append(block);
  }
  alarmSection.append(alarmTitle, shared, grid);
  settingsBody.append(themeSection, alarmSection);
}

function openSettings(): void {
  draftSettings = cloneAppSettings(savedSettings);
  settingsError.hidden = true;
  settingsError.textContent = '';
  renderSettingsForm();
  settingsOpen = true;
  settingsBackdrop.hidden = false;
  settingsCloseBtn.focus();
}

function closeSettings(revertTheme: boolean): void {
  if (revertTheme) applyTheme(savedSettings.theme);
  settingsOpen = false;
  settingsBackdrop.hidden = true;
  settingsOpenBtn.focus();
}

async function saveSettings(): Promise<void> {
  settingsSaveBtn.disabled = true;
  try {
    const result = await window.seism.saveSettings(cloneAppSettings(draftSettings));
    if (!result.ok || !result.settings) {
      settingsError.textContent = 'Não foi possível salvar as configurações.' + (result.error ? ' ' + result.error : '');
      settingsError.hidden = false;
      return;
    }
    savedSettings = cloneAppSettings(result.settings);
    applyTheme(savedSettings.theme);
    closeSettings(false);
  } catch (err) {
    settingsError.textContent = 'Não foi possível salvar as configurações.';
    settingsError.hidden = false;
    console.error('Falha ao salvar as configurações:', err);
  } finally {
    settingsSaveBtn.disabled = false;
  }
}

settingsOpenBtn.addEventListener('click', () => openSettings());
settingsCloseBtn.addEventListener('click', () => closeSettings(true));
settingsCancelBtn.addEventListener('click', () => closeSettings(true));
settingsSaveBtn.addEventListener('click', () => { void saveSettings(); });
settingsBackdrop.addEventListener('click', (ev) => {
  if (ev.target === settingsBackdrop) closeSettings(true);
});
document.addEventListener('keydown', (ev) => {
  if (settingsOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeSettings(true);
  }
});

void window.seism.getSettings().then((settings) => {
  savedSettings = cloneAppSettings(settings);
  applyTheme(savedSettings.theme);
}).catch((err) => console.error('Falha ao carregar as configurações:', err));
