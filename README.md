<p align="center"><img src="assets/logo.png" alt="crypto-seism logo" width="360"></p>

# 📈 rkd-crypto-seism

<p align="center">
  <img src="https://img.shields.io/badge/platform-Electron-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Electron">
  <img src="https://img.shields.io/badge/runtime-Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/language-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/language-HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/language-CSS3-1572B6?style=for-the-badge&logo=css&logoColor=white" alt="CSS3">
  <img src="https://img.shields.io/badge/format-JSON-000000?style=for-the-badge&logo=json&logoColor=white" alt="JSON">
  <img src="https://img.shields.io/badge/tool-Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest">
</p>

## 📖 About the project

**rkd-crypto-seism** (*The Crypto Market Seismograph*) is a desktop application built with Node.js, TypeScript and Electron that monitors crypto pairs on an exchange and shows, for each one, where the price sits inside a set of logarithmic zones.

The app reads a JSON configuration file, connects to the public Binance API (no API key required) and keeps the last N candles (currently 200 candles of 15 minutes) of every configured pair in memory. It then refreshes the most recent, still-open candle at a configurable interval, dropping the oldest candle whenever a new one opens, so each pair always holds the configured number of candles.

From those candles it computes the 8 logarithmic zones of the TradingView Pine Script indicator *"Movement Exhaustion Model in Candlesticks"* and displays the results in a sortable table: daily change, daily change against Bitcoin, current zone, whether the last extreme was a top or a bottom, how much of the window has passed since that extreme, and the path of zones travelled since it. The timeframe can be changed from a combobox on the screen, which reloads every pair with a progress bar.

## 🛠️ Technologies used

| Technology | What it is used for |
| --- | --- |
| Node.js | Runs the extraction, the zone monitor and the headless command-line tools; provides the built-in `fetch` used to call the Binance API. Requires Node.js 20 or newer. |
| TypeScript | Language of all application code (`app/`) and tests (`test/`), compiled to `dist/` in strict mode. |
| Electron | Desktop shell that opens the monitoring window and connects the screen to the zone monitor through IPC and a sandboxed preload script with context isolation. |
| HTML5 | Structure of the monitoring screen (`static/index.html`): toolbar with timeframe combobox and progress bar, and the zones table. |
| CSS3 | Styling of the screen (`static/styles.css`): dark theme, progress bar, green/red values, zone badges and hover tooltip. |
| JSON | Format of the configuration file `config/app.config.json` and of the optional snapshot exported by the headless monitor. |
| Vitest | Runs the automated unit tests in `test/`. |

## ✨ Mapped features

| Feature | What it does | Status |
| --- | --- | --- |
| Parametrizable configuration | Reads and validates `config/app.config.json` with `exchange`, `timeframe`, `timeframes`, `candleCount`, `symbols` (or a single legacy `symbol`), `pollIntervalSeconds`, `dailyChangeTimeZone`, `maxConcurrentRequests` and the optional `baseUrl`. Reports every invalid field at once and stops the app when the configuration is invalid. Another file can be used with `--config=<path>` or `APP_CONFIG_PATH`. | COMPLETE |
| Exchange-agnostic candle source | Defines the `CandleSource` interface and a source registry so other exchanges can be added, with a Binance adapter for the public `/api/v3/klines` endpoint (candles, daily candle with time zone, tradable spot pairs via `exchangeInfo`, batch current prices via `/api/v3/ticker/price`) and typed errors for network, HTTP, rate limit (429), ban (418), invalid symbol and timeout. | COMPLETE |
| Initial load, periodic polling and sliding window | For a single pair, loads the last `candleCount` candles, then every `pollIntervalSeconds` fetches the 2 latest candles, updates the open candle, adds a new candle and removes the oldest one to keep the window size, and reloads on a gap in the sequence. Errors keep the current data and are retried on the next cycle. | COMPLETE |
| Logarithmic 8-zone analysis | Replicates the Pine Script model: highest high and lowest low of the window, which extreme is the most recent, 8 zones of equal percentage width between them, the zone of the current close, the zone path since the last extreme (without consecutive repeats) and the percentage of candles since that extreme over `candleCount`. | COMPLETE |
| Multi-pair zone monitor | Loads and monitors every configured pair with a concurrency pool limited by `maxConcurrentRequests`, marks pairs not traded on the spot market as unavailable, computes the daily change from the daily candle open, updates each pair's sliding window on every cycle, pauses all requests on HTTP 429/418 until the retry time and reloads every pair when the timeframe changes. | COMPLETE |
| Daily change against BTC | A "Variação vs BTC" column between the daily change and the current zone shows how much each coin gained or lost against Bitcoin today (green = outperforming BTC). When the `XXXBTC` pair is trading on Binance spot (discovered from the same `exchangeInfo` call), it uses that pair's real daily change with the same daily-candle/time-zone rule; otherwise it is computed as `(1 + XXXUSDT change) / (1 + BTCUSDT change) - 1` and marked with an asterisk, with a tooltip. BTCUSDT itself shows "—" as the reference (and is still fetched for reference if it is not in the list). Pair prices come from a single batched request per cycle that goes through the existing rate gate and 429/418 handling. | COMPLETE |
| Real-time pair filter | A text box below the status line filters the table by pair name as you type (case-insensitive substring match, ignoring leading/trailing spaces). It keeps working across refresh cycles, timeframe changes and sorting, and clearing the text shows the full list again; when nothing matches, a "Nenhuma paridade encontrada" row is shown. | COMPLETE |
| Repeated zones filter | A "Zonas Repetidas 4x" checkbox next to the pair filter keeps only the pairs whose zone path (the same one shown by the view icon) alternates between two neighbouring zones 4 times in a row (e.g. Z2, Z3, Z2, Z3, Z2, Z3, Z2, Z3), after merging consecutive repeats. It combines with the text filter (both must match), stays active across refresh cycles, timeframe changes and sorting, and unchecking it restores the default list. | COMPLETE |
| Sequential zones filter | A "4 Zonas Sequenciais" checkbox next to "Zonas Repetidas 4x" keeps only the pairs whose zone path (the same one shown by the view icon) covers at least 4 zones in a stretch that keeps moving in the same direction, strictly rising or strictly falling, after merging consecutive repeats. Skipped zones count as implicit, so jumps are allowed and a single jump such as Z8 to Z5 or Z1 to Z4 already qualifies (e.g. Z1, Z2, Z3, Z4; Z1, Z3, Z4; Z8, Z5; Z5, Z7, Z8). A change of direction breaks the stretch. It intersects with the text filter and "Zonas Repetidas 4x" (all active filters must match, regardless of the order in which they are checked), stays active across refresh cycles, timeframe changes and sorting, and unchecking it restores the list filtered only by the other active filters. | COMPLETE |
| Market cap ordering | When the app starts, the main process makes a single request to the CoinMarketCap listing (no API key, 15 s timeout), resolves the market cap of every configured pair and the table opens sorted from the highest to the lowest market cap, so the most relevant coins come first. Pairs without a market cap go to the end in their current order. Duplicated symbols resolve to the coin with the lowest valid `cmcRank`, unless an ID is pinned in `marketCap.cmcIds`. Clicking another column header sorts by it as before, and the "Ordem por marketcap" button next to the filters returns to the market cap order. If the request fails, the error is logged and the table keeps its current order. The text filter and both zone checkboxes work on top of the new order. No column is added. | COMPLETE |
| Market weather icon | An icon at the far right of the filter row (roughly above the "Caminho" column) summarizes the whole market by the share of pairs whose daily change is positive (shown in green in the "Variação do dia" column; zero does not count as positive). It considers every loaded pair with status ok and a valid daily change, regardless of the text filter and the zone checkboxes: radiant sun with no clouds above 80%, sun with white clouds above 60% up to 80%, only white clouds above 40% up to 60%, dark clouds with a few raindrops above 20% up to 40%, and dark clouds with rain and lightning at 20% or below. A short percentage is shown next to the icon, and the tooltip gives the situation name, the percentage and the count (e.g. "85% positivas (115 de 136)"). While no pair has a valid daily change, a "—" with the tooltip "Calculando…" is shown. It is recalculated on every refresh and after a timeframe change. | COMPLETE |
| Table sorting | Sorts the table rows by pair, daily change, daily change against BTC, current zone, last extreme or percentage since the extreme, ascending or descending; rows without a value always go to the end and ties are broken by pair name. | COMPLETE |
| Electron monitoring screen | Window with a timeframe combobox (15m, 30m, 1h, 4h), a loading progress bar and a status line, and a table with pair, daily change (green/red), daily change against BTC (green/red, synthetic values marked with an asterisk), current zone, last-extreme arrow (green up for top, red down for bottom), percentage of candles since the extreme, and a view icon that shows the zone path on hover with the Pine Script zone colors. | PARTIAL |
| Headless command-line tools | `start:headless` runs the single-pair extraction in plain Node, `start:monitor-headless` runs the zone monitor and prints a summary table including the daily change against BTC (optionally saving a JSON snapshot), and `verify:binance` checks the Binance adapter and extraction against the real API. | PARTIAL |

## 🚀 How to run the project

### Requirements

- **Node.js 20 or newer** and **npm** (tested with Node.js 24).
- **Internet access** to the Binance public API (`https://api.binance.com`). No API key is needed.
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

| Field | Current value | Meaning |
| --- | --- | --- |
| `exchange` | `"binance"` | Exchange adapter to use. Only `binance` is registered. |
| `timeframe` | `"15m"` | Default timeframe, selected when the app opens. |
| `timeframes` | `["15m", "30m", "1h", "4h"]` | Timeframes offered in the combobox; must include `timeframe`. |
| `candleCount` | `200` | Number of most recent candles kept per pair; also the 100% used in the "candles since the extreme" percentage. Maximum 1000 for Binance. |
| `symbols` | 136 pairs (e.g. `"BTCUSDT"`, `"ETHUSDT"`) | Pairs monitored on the screen. Pairs not traded on the Binance spot market are shown as unavailable. |
| `pollIntervalSeconds` | `10` | How often, in seconds, the most recent candle is fetched. |
| `dailyChangeTimeZone` | `"0"` | Time zone that defines the start of the day for the daily change (`"0"` = UTC). Use `"-3"` for Brasília time. |
| `maxConcurrentRequests` | `10` | Maximum simultaneous requests to the exchange (1 to 20). |
| `baseUrl` | not set | Optional alternative API base URL, for networks where the default Binance address is not reachable. |
| `marketCap.cmcIds` | not set | Optional map `{ "SYMBOL": id }` that pins the CoinMarketCap coin ID used for a symbol shared by several coins (e.g. `{ "UNI": 7083 }`). It takes priority over the lowest `cmcRank` rule. |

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
