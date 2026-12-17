# 📈 Crypto Seism

<p align="center">
  <img src="assets/logo.png" alt="Crypto Seism logo" width="180">
</p>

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

**Crypto Seism** (repository `rkd-crypto-seism`) is a desktop application built with Node.js, TypeScript and Electron that monitors crypto pairs on Binance and shows, for each one, where the price sits inside a set of logarithmic zones and how active each zone has been.

The app reads a JSON configuration file, connects to the public Binance API (no API key required) and keeps the last N candles (currently 200 candles of 15 minutes) of every configured pair in memory. It refreshes the most recent, still-open candle at a configurable interval and drops the oldest candle whenever a new one opens, so each pair always holds the configured number of candles.

From those candles it computes the 8 logarithmic zones of the TradingView Pine Script indicator *"Movement Exhaustion Model in Candlesticks"* and the activity of each zone. The results are shown in a sortable table with 10 columns: **Par**, **Variação**, **vs BTC**, **Zona**, **3 Mais Ativas**, **2 Menos Ativas**, **Extremo**, **Acumulação**, **Sinal** and **Detalhe**. When the app starts, the table is ordered by market cap (from the CoinMarketCap listing).

The window title is "Crypto Seism", and the top bar shows the program logo on the left, the timeframe combobox ("Tempo gráfico"), the "BTCUSDT:" label followed by a 12-position queue of the recent daily change readings of BTCUSDT and, at its right end, the bull and bear icons with the percentage of pairs with a buy or sell signal in the "Sinal" column, and the market weather icon with the percentage of pairs with a positive daily change. The filter row below offers a real-time pair text filter, the "Ordem por marketcap" button, three zone-pattern checkboxes ("Zonas Repetidas 4x", "5 Zonas Sequenciais" and "Apenas Vizinhos") and, at its right end, the loading progress bar ("N/136 carregadas").

## 🛠️ Technologies used

| Technology | What it is used for |
| --- | --- |
| Electron | Desktop shell that opens the "Crypto Seism" monitoring window and connects the screen to the zone monitor through IPC and a sandboxed preload script with context isolation. |
| Node.js | Runs the main process, the extraction, the zone monitor and the headless command-line tools; provides the built-in `fetch` used to call the Binance and CoinMarketCap APIs. Requires Node.js 20 or newer. |
| TypeScript | Language of all application code (`app/`) and tests (`test/`), compiled to `dist/` in strict mode. |
| HTML5 | Structure of the monitoring screen (`static/index.html`): top bar with the logo, timeframe combobox, "BTCUSDT:" label with the 12-position queue, bull and bear signal percentages and market weather icon, status line, filter row with the progress bar and the zones table. |
| CSS3 | Styling of the screen (`static/styles.css`): dark theme, logo size, progress bar, green/red values, zone badges, filter controls, hover tooltip with the white aura on highlighted zone badges, "BTCUSDT:" queue with its green/red trend backgrounds, bull and bear percentages, and the green, red and yellow row backgrounds of the active zone patterns. |
| SVG | Inline vector graphics used for the view (eye) icon in the "Detalhe" column, the five market weather icons and the geometric bear and bull icons used in the "Sinal" column and in the signal percentages of the top bar. |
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
| Daily change ("Variação") | Shows the percentage change of each pair since the open of the daily candle, in the time zone set by `dailyChangeTimeZone` (green when positive, red when negative). | COMPLETE |
| Change against BTC ("vs BTC") | Shows how much each coin gained or lost against Bitcoin today (green = outperforming BTC). When the `XXXBTC` pair is trading on Binance spot (discovered from the same `exchangeInfo` call), it uses that pair's real daily change; otherwise it is computed as `(1 + XXXUSDT change) / (1 + BTCUSDT change) - 1` and marked with an asterisk `*`, with a tooltip and no dimming. BTCUSDT itself shows "—" as the reference. Pair prices come from a single batched request per cycle that goes through the existing rate gate and 429/418 handling. | COMPLETE |
| Zone activity by candle body ("3 Mais Ativas" and "2 Menos Ativas") | For each zone, adds up the candle body (green and red, ignoring the wicks) that passed through it, in price points, over the last `candleCount` candles, splitting bodies that cross several zones. "3 Mais Ativas" lists the 3 zones with the largest sum, from the most to the least active; "2 Menos Ativas" lists the 2 zones with the smallest sum, from the least active, without repeating the most active ones. Ties go to the lower zone number. Each zone is shown as a colored badge with the same colors used in "Zona" and "Detalhe", and a tooltip gives the points of each zone. | COMPLETE |
| Signal column ("Sinal") | Shows a red bear icon (#ef5350, indicates selling) when the current zone is below all of the 3 most active zones and is one of the 2 least active ones, and a green bull icon (#26a69a, indicates buying) when the current zone is above all of the 3 most active zones and is one of the 2 least active ones. In every other case the cell is empty. Each icon is a geometric, faceted front-facing silhouette drawn as inline SVG (the bear with short ears and angry eyebrows, the bull with angular horns and slit eyes), keeping the same colors and size. Each icon has a tooltip ("Urso: indica venda" / "Touro: indica compra"). The column is sortable, and rows without a signal always go to the end. | COMPLETE |
| Table columns and headers | The table has 10 columns, in this order: "Par", "Variação", "vs BTC", "Zona", "3 Mais Ativas", "2 Menos Ativas", "Extremo", "Acumulação", "Sinal" and "Detalhe". "Zona" shows a colored badge, "Extremo" shows an arrow (green up for top, red down for bottom), and the view icon in "Detalhe" shows the zone path on hover with the Pine Script zone colors. | COMPLETE |
| White aura on the zone badges of "Detalhe" | In the tooltip opened by the view icon of the "Detalhe" column, every zone badge that belongs to a "Zonas Repetidas 4x" stretch and/or a "5 Zonas Sequenciais" stretch gets a white aura (white outline and glow drawn with a shadow, without changing the badge layout). It uses the same rules as the two filters and is shown regardless of whether the checkboxes are checked. Each highlighted badge has a tooltip with the name of the pattern or patterns it belongs to. | COMPLETE |
| Real-time pair filter | A text box ("Filtrar paridade…") in the filter row filters the table by pair name as you type (case-insensitive substring match, ignoring leading/trailing spaces). The typed text is kept on the screen and applied again on every redraw, so the filter keeps working across refresh cycles, timeframe changes and sorting. Clearing the text shows the full list again; when nothing matches, a "Nenhuma paridade encontrada" row is shown. The checkboxes are not saved to disk. | COMPLETE |
| "Zonas Repetidas 4x" filter | A checkbox in the filter row keeps only the pairs with status ok whose zone path (the one shown in "Detalhe") alternates between two neighbouring zones 4 times in a row (8 entries alternating A and B with \|A−B\| = 1, e.g. Z2, Z3, Z2, Z3, Z2, Z3, Z2, Z3, in either order), anywhere in the history, after merging consecutive repeats. | COMPLETE |
| "5 Zonas Sequenciais" filter | A checkbox next to "Zonas Repetidas 4x" keeps only the pairs with status ok whose zone path has a strictly rising or strictly falling stretch that covers at least 5 zones. Skipped zones count as implicit, so jumps of any size are allowed as long as \|last − first\| ≥ 4 (e.g. Z1, Z2, Z3, Z4, Z5; Z1, Z5; Z2, Z4, Z6; Z8, Z4). A change of direction breaks the stretch. | COMPLETE |
| "Apenas Vizinhos" filter | A checkbox after "5 Zonas Sequenciais" keeps only the pairs with status ok whose 3 most active zones ("3 Mais Ativas") are 3 distinct zones that form a contiguous block, i.e. largest minus smallest equals 2, in any order (e.g. Z5, Z3, Z4; Z8, Z6, Z7; Z4, Z3, Z5). | COMPLETE |
| Filter intersection | The text filter and the three zone checkboxes combine with AND logic: a row is shown only if it matches every active filter, regardless of the order in which the filters are applied. Unchecking a filter restores the list filtered only by the other active filters. | COMPLETE |
| Table sorting by column headers | Clicking a column header (Par, Variação, vs BTC, Zona, 3 Mais Ativas, 2 Menos Ativas, Extremo, Acumulação, Sinal) sorts the rows by it, ascending or descending. The activity columns are sorted by the first zone listed, and "Sinal" orders bear and bull with rows without a signal at the end. Rows without a value always go to the end. | COMPLETE |
| Default order by market cap | When the app starts, the main process makes a single request to the CoinMarketCap listing (no API key, 15 s timeout), resolves the market cap of every configured pair and the table opens sorted from the highest to the lowest market cap. Pairs without a market cap go to the end. Duplicated symbols resolve to the coin with the lowest valid `cmcRank`, unless an ID is pinned in `marketCap.cmcIds`. The "Ordem por marketcap" button in the filter row returns to this order after sorting by a column; it is disabled if the request failed, in which case the table keeps its current order. No column is added. | COMPLETE |
| Market weather icon with percentage | An icon at the right end of the top bar, after the timeframe combobox, summarizes the whole market by the share of pairs with a positive daily change ("Variação"). It considers every loaded pair with status ok and a valid daily change, regardless of the filters: radiant sun above 80%, sun with white clouds above 60% up to 80%, only white clouds above 40% up to 60%, dark clouds with raindrops above 20% up to 40%, and dark clouds with rain and lightning at 20% or below. The percentage is shown next to the icon, and the tooltip gives the situation name, the percentage and the count. While no pair has a valid daily change, "—" is shown. | COMPLETE |
| "BTCUSDT:" variation queue (12 positions) | In the top bar, right after the timeframe combobox, the "BTCUSDT:" label is followed by a queue of 12 fixed positions showing the daily change ("Variação") of BTCUSDT, formatted like the "Variação" column. One entry is added per completed update (the end of a load, including a timeframe change, or each periodic cycle); partial progress snapshots during loading and repeated snapshots of the same state are ignored. The newest value enters on the right and pushes the previous ones to the left, and the oldest one leaves on the left after 12 entries. Redraws caused by filters, search, sorting or market cap do not add entries. Each position has a tooltip with its position, how recent it is, the value and the comparison with the previous reading. | COMPLETE |
| Trend background of the "BTCUSDT:" queue | Each filled position gets a green background when its value improved compared with the last reading collected before it, a red background when it got worse, and no trend background when it is the first reading collected or equal to the previous one. The trend and the previous value are stored in the entry when it enters on the right and stay with it while it is pushed to the left, including when it reaches the first position on the far left. The value text is shown in a light color over the colored backgrounds. | COMPLETE |
| Bull and bear signal percentages | In the top bar, to the left of the market weather icon, the same geometric bull and bear icons of the "Sinal" column show the percentage of loaded pairs (status ok) whose "Sinal" is bull (buy) and bear (sell), in the order bull, bear, weather. The total of loaded pairs is 100%, pairs without a signal count in the total, and the filters are not considered. The percentages are rounded to whole numbers, and each tooltip shows the exact count and the rounded percentage (e.g. "Sinais de compra (Touro): 12/136 (9%)"). While no pair is loaded, "—" is shown. | COMPLETE |
| Row highlight for active "5 Zonas Sequenciais" | When the current zone of a pair with status ok completes a "5 Zonas Sequenciais" stretch, i.e. the last sequential stretch of its zone path ends at the current zone, the background of that row in the table is painted green if the sequence is rising and red if it is falling, with a 3 px bar on the left edge. When the current zone is no longer part of the sequence, the row returns to the default background. The highlight is reevaluated on every update and does not depend on the "5 Zonas Sequenciais" checkbox. | COMPLETE |
| Row highlight for active "Zonas Repetidas 4x" | While the current zone of a pair with status ok completes or keeps a "Zonas Repetidas 4x" alternation, i.e. a valid alternation stretch of its zone path ends at the current zone, the background of that row in the table is painted yellow, with a 3 px yellow bar on the left edge. When the zone is updated and the pair leaves the alternation, the row returns to the default background; if the pair enters the situation again in a later update, the row becomes yellow again. The highlight does not depend on the "Zonas Repetidas 4x" checkbox. If both patterns were active, the yellow highlight would take priority. | COMPLETE |
| Loading progress bar | A progress bar at the right end of the filter row shows "Carregando N/136" while the pairs are loading and "N/136 carregadas" when the load is finished. | COMPLETE |
| Status line | A line below the top bar shows the number of pairs ok, unavailable and with error, the candle count, the update interval, the time of the last cycle and, when the exchange rate limit is hit, the pause until the next retry. | PARTIAL |
| Window title and logo | The window title (page `<title>` and `BrowserWindow`) is "Crypto Seism". On the left of the top bar, the program logo (`static/logo.png`, a copy of `assets/logo.png`) is shown with a fixed height of 30 px and its proportions preserved, with "Crypto Seism" as its alternative text. The old name "Crypto Seismograph" and the text "zonas logarítmicas" are no longer shown. | COMPLETE |
| Electron monitoring screen | Window with the timeframe combobox (15m, 30m, 1h, 4h), which reloads every pair when changed, the status line, the filter row and the table, all updated in real time through snapshots sent by the main process. The layout of its elements is checked by tests, but the interactive behavior of the window itself is not covered by automated tests. | PARTIAL |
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
| `candleCount` | `200` | Number of most recent candles kept per pair; also the 100% used in "Acumulação" and the window used for the zone activity. Maximum 1000 for Binance. |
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
