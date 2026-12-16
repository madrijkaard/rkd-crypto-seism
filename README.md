# 📈 rkd-crypto-seism

<p align="center">
  <img src="https://img.shields.io/badge/platform-Electron-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Platform: Electron">
  <img src="https://img.shields.io/badge/runtime-Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Runtime: Node.js">
  <img src="https://img.shields.io/badge/language-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="Language: TypeScript">
  <img src="https://img.shields.io/badge/language-HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="Language: HTML5">
  <img src="https://img.shields.io/badge/language-CSS3-1572B6?style=for-the-badge&logo=css&logoColor=white" alt="Language: CSS3">
  <img src="https://img.shields.io/badge/format-SVG-FFB13B?style=for-the-badge&logo=svg&logoColor=black" alt="Format: SVG">
  <img src="https://img.shields.io/badge/format-JSON-000000?style=for-the-badge&logo=json&logoColor=white" alt="Format: JSON">
  <img src="https://img.shields.io/badge/tool-Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Tool: Vitest">
  <img src="https://img.shields.io/badge/data-Binance%20API-F0B90B?style=for-the-badge&logo=binance&logoColor=black" alt="Data: Binance API">
  <img src="https://img.shields.io/badge/data-CoinMarketCap-3861FB?style=for-the-badge&logo=coinmarketcap&logoColor=white" alt="Data: CoinMarketCap">
</p>

## 📖 About the project

**rkd-crypto-seism** (*The Crypto Market Seismograph*) is a desktop application built with Node.js, TypeScript and Electron that monitors crypto pairs on Binance and shows, for each one, where the price sits inside a set of logarithmic zones.

The app reads a JSON configuration file, connects to the public Binance API (no API key required) and keeps the last N candles (currently 200 candles of 15 minutes) of every configured pair in memory. It refreshes the most recent, still-open candle at a configurable interval and drops the oldest candle whenever a new one opens, so each pair always holds the configured number of candles.

From those candles it computes the 8 logarithmic zones of the TradingView Pine Script indicator *"Movement Exhaustion Model in Candlesticks"* and displays the results in a sortable table with the columns **Par**, **Variação**, **vs BTC**, **Zona**, **Extremo**, **Acumulação** and **Detalhe**. When the app starts, the table is ordered by market cap (from the CoinMarketCap listing). The screen also offers a real-time pair filter, two zone-pattern filters, a market weather icon and a timeframe combobox that reloads every pair with a progress bar.

## 🛠️ Technologies used

| Technology | What it is used for |
| --- | --- |
| Electron | Desktop shell that opens the monitoring window and connects the screen to the zone monitor through IPC and a sandboxed preload script with context isolation. |
| Node.js | Runs the main process, the extraction, the zone monitor and the headless command-line tools; provides the built-in `fetch` used to call the Binance and CoinMarketCap APIs. Requires Node.js 20 or newer. |
| TypeScript | Language of all application code (`app/`) and tests (`test/`), compiled to `dist/` in strict mode. |
| HTML5 | Structure of the monitoring screen (`static/index.html`): toolbar with timeframe combobox and progress bar, filter row and the zones table. |
| CSS3 | Styling of the screen (`static/styles.css`): dark theme, progress bar, green/red values, zone badges, filter controls and hover tooltip. |
| SVG | Inline vector graphics used for the view (eye) icon in the "Detalhe" column and for the five market weather icons. |
| JSON | Format of the configuration file `config/app.config.json` and of the optional snapshot saved by the headless monitor. |
| Vitest | Runs the automated unit tests in `test/`. |
| Binance API | Public REST API (no API key) that provides the candles (`/api/v3/klines`), the daily candle used for the daily change, the tradable spot pairs (`/api/v3/exchangeInfo`) and the current prices (`/api/v3/ticker/price`) used by the "vs BTC" column. |
| CoinMarketCap | The site's data API (`data-api/v3/cryptocurrency/listing`, not officially documented, no API key) is called once at startup to get the market cap used for the default table order. |

## ✨ Mapped features

| Feature | What it does | Status |
| --- | --- | --- |
| Parametrizable configuration | Reads and validates `config/app.config.json` with `exchange`, `timeframe`, `timeframes`, `candleCount`, `symbols` (or a single legacy `symbol`), `pollIntervalSeconds`, `dailyChangeTimeZone`, `maxConcurrentRequests`, and the optional `baseUrl` and `marketCap.cmcIds`. Reports every invalid field at once and stops the app when the configuration is invalid. Another file can be used with `--config=<path>` or `APP_CONFIG_PATH`. | COMPLETE |
| Exchange-agnostic candle source | Defines the `CandleSource` interface and a source registry so other exchanges can be added, with a Binance adapter for the public `/api/v3/klines` endpoint (candles, daily candle with time zone, tradable spot pairs via `exchangeInfo`, batch current prices via `/api/v3/ticker/price`) and typed errors for network, HTTP, rate limit (429), ban (418), invalid symbol and timeout. | COMPLETE |
| Parametrizable candle extraction: initial load, periodic polling and sliding window | For a single pair, loads the last `candleCount` candles, then every `pollIntervalSeconds` fetches the 2 latest candles, updates the open candle, adds a new candle and removes the oldest one to keep the window size, and reloads on a gap in the sequence. Errors keep the current data and are retried on the next cycle. | COMPLETE |
| Logarithmic 8-zone analysis | Replicates the Pine Script model: highest high and lowest low of the window, which extreme is the most recent, 8 zones of equal percentage width between them, the zone of the current close ("Zona"), the zone path since the last extreme without consecutive repeats ("Detalhe") and the percentage of candles since that extreme over `candleCount` ("Acumulação"). | COMPLETE |
| Multi-pair zone monitor | Loads and monitors every configured pair with a concurrency pool limited by `maxConcurrentRequests`, marks pairs not traded on the spot market as unavailable, computes the daily change from the daily candle open, updates each pair's sliding window on every cycle, pauses all requests on HTTP 429/418 until the retry time and reloads every pair when the timeframe changes. | COMPLETE |
| Removal of unavailable pairs | The four pairs that Binance reports with status `BREAK` (BEAMUSDT, BTTUSDT, LITUSDT, XMRUSDT) were removed from `symbols`, leaving 136 pairs. The monitor still marks any pair that is not tradable as unavailable. | COMPLETE |
| Real-time pair filter | A text box ("Filtrar paridade…") in the filter row filters the table by pair name as you type (case-insensitive substring match, ignoring leading/trailing spaces). It keeps working across refresh cycles, timeframe changes and sorting, and clearing the text shows the full list again; when nothing matches, a "Nenhuma paridade encontrada" row is shown. | COMPLETE |
| Daily change ("Variação") | Shows the percentage change of each pair since the open of the daily candle, in the time zone set by `dailyChangeTimeZone` (green when positive, red when negative). | COMPLETE |
| Change against BTC ("vs BTC") | Shows how much each coin gained or lost against Bitcoin today (green = outperforming BTC). When the `XXXBTC` pair is trading on Binance spot (discovered from the same `exchangeInfo` call), it uses that pair's real daily change; otherwise it is computed as `(1 + XXXUSDT change) / (1 + BTCUSDT change) - 1` and marked with an asterisk `*`, with a tooltip and no dimming. BTCUSDT itself shows "—" as the reference. Pair prices come from a single batched request per cycle that goes through the existing rate gate and 429/418 handling. | COMPLETE |
| "Zonas Repetidas 4x" filter | A checkbox in the filter row keeps only the pairs with status ok whose zone path (the one shown in "Detalhe") alternates between two neighbouring zones 4 times in a row (e.g. Z2, Z3, Z2, Z3, Z2, Z3, Z2, Z3, in either order), anywhere in the history, after merging consecutive repeats. Unchecking it restores the list filtered only by the other active filters. | COMPLETE |
| "4 Zonas Sequenciais" filter | A checkbox next to "Zonas Repetidas 4x" keeps only the pairs with status ok whose zone path has a strictly rising or strictly falling stretch covering at least 4 zones. Skipped zones count as implicit, so jumps are allowed (e.g. Z1, Z2, Z3, Z4; Z1, Z3, Z4; Z8, Z5; Z5, Z7, Z8). A change of direction breaks the stretch. | COMPLETE |
| Filter intersection | The text filter and the two zone checkboxes combine with AND logic: a row is shown only if it matches every active filter, regardless of the order in which the filters are applied. | COMPLETE |
| Table sorting by column headers | Clicking a column header (Par, Variação, vs BTC, Zona, Extremo, Acumulação) sorts the rows by it, ascending or descending; rows without a value always go to the end and ties are broken by pair name. | COMPLETE |
| Default order by market cap | When the app starts, the main process makes a single request to the CoinMarketCap listing (no API key, 15 s timeout), resolves the market cap of every configured pair and the table opens sorted from the highest to the lowest market cap. Pairs without a market cap go to the end. Duplicated symbols resolve to the coin with the lowest valid `cmcRank`, unless an ID is pinned in `marketCap.cmcIds`. The "Ordem por marketcap" button in the filter row returns to this order after sorting by a column; it is disabled if the request failed, in which case the table keeps its current order. No column is added. | COMPLETE |
| Market weather icon | An icon at the far right of the filter row summarizes the whole market by the share of pairs with a positive daily change ("Variação"). It considers every loaded pair with status ok and a valid daily change, regardless of the filters: radiant sun above 80%, sun with white clouds above 60% up to 80%, only white clouds above 40% up to 60%, dark clouds with raindrops above 20% up to 40%, and dark clouds with rain and lightning at 20% or below. A short percentage is shown next to the icon, and the tooltip gives the situation name, the percentage and the count. While no pair has a valid daily change, "—" is shown. | COMPLETE |
| Renamed table headers | The table headers use the short names "Par", "Variação", "vs BTC", "Zona", "Extremo", "Acumulação" and "Detalhe", keeping the same columns and sorting keys. | COMPLETE |
| Electron monitoring screen | Window with a timeframe combobox (15m, 30m, 1h, 4h), a loading progress bar and a status line, the filter row and the table. "Zona" shows a colored badge, "Extremo" shows an arrow (green up for top, red down for bottom), and the view icon in "Detalhe" shows the zone path on hover with the Pine Script zone colors. | PARTIAL |
| Headless command-line tools | `start:headless` runs the single-pair extraction in plain Node, `start:monitor-headless` runs the zone monitor and prints a summary table including the "vs BTC" value (optionally saving a JSON snapshot), and `verify:binance` checks the Binance adapter and extraction against the real API. | PARTIAL |

## 🚀 How to run the project

### Requirements

- **Node.js 20 or newer** and **npm** (`engines.node` is `>=20`). No `.nvmrc` is provided.
- **Internet access** to the Binance public API (`https://api.binance.com`) and to the CoinMarketCap listing (`https://api.coinmarketcap.com`). No API key is needed.
- A **graphical desktop environment** to open the Electron window. On servers without a display, use the headless commands instead.
- Git, to clone the repository.

### Installation

```bash
git clone https://github.com/madrijkaard/rkd-crypto-seism.git
cd rkd-crypto-seism
npm install
```

### Configuration

Edit `config/app.config.json` before starting, if you want to change the defaults:

| Field | Current value | What to edit and why |
| --- | --- | --- |
| `exchange` | `"binance"` | Exchange adapter to use. Only `binance` is registered. |
| `timeframe` | `"15m"` | Default timeframe, selected when the app opens. |
| `timeframes` | `["15m", "30m", "1h", "4h"]` | Timeframes offered in the combobox; must include `timeframe`. |
| `candleCount` | `200` | Number of most recent candles kept per pair; also the 100% used in "Acumulação". Maximum 1000 for Binance. |
| `symbols` | 136 pairs (e.g. `"BTCUSDT"`, `"ETHUSDT"`) | Pairs monitored on the screen. Add or remove pairs here; pairs not traded on the Binance spot market are shown as unavailable. |
| `pollIntervalSeconds` | `10` | How often, in seconds, the most recent candle is fetched. |
| `dailyChangeTimeZone` | `"0"` | Time zone that defines the start of the day for "Variação" (`"0"` = UTC). Use `"-3"` for Brasília time. |
| `maxConcurrentRequests` | `10` | Maximum simultaneous requests to the exchange (1 to 20). |
| `baseUrl` | not set | Optional alternative API base URL, for networks where the default Binance address is not reachable. |
| `marketCap.cmcIds` | not set | Optional map `{ "SYMBOL": id }` that pins the CoinMarketCap coin ID used for a symbol shared by several coins (e.g. `"marketCap": { "cmcIds": { "UNI": 7083 } }`). It takes priority over the lowest `cmcRank` rule and affects the default order by market cap. |

To use another configuration file, pass `--config=<path>` or set the `APP_CONFIG_PATH` environment variable.

### Running

Open the Electron monitoring screen:

```bash
npm start
```

Run the zone monitor without a window and print the summary table:

```bash
npm run start:monitor-headless
```

Extra options can be passed after `--`, for example:

```bash
npm run start:monitor-headless -- --timeframe=1h --cycles=2 --json=snapshot.json
```

Run the single-pair extraction in plain Node (first pair of `symbols`), logging each cycle to the terminal:

```bash
npm run start:headless
```

Check the Binance adapter and extraction against the real API:

```bash
npm run verify:binance -- --cycles=3 --interval=10
```

### Building, type checking and testing

```bash
npm run build
npm run typecheck
npm test
```
