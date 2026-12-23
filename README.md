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

From those candles it computes the 8 logarithmic zones of the TradingView Pine Script indicator *"Movement Exhaustion Model in Candlesticks"* and the activity of each zone. The results are shown in a sortable table with 11 columns: **#** (row numbering), **Par**, **Variação**, **vs BTC**, **Zona**, **3 Mais Ativas**, **2 Menos Ativas**, **Extremo**, **Acumulação**, **Sinal** and **Detalhe**. When the app starts, the table is ordered by market cap (from the CoinMarketCap listing).

The window title is "Crypto Seism". The top bar shows the program logo on the left, the timeframe combobox ("Tempo gráfico") and the "BTCUSDT:" label followed by a 15-position queue of the recent daily change readings of BTCUSDT.

Below it, the status line shows, on the left, the loading progress text, pairs with error, the update interval, the time of the last cycle and any pause caused by the exchange rate limit. At its right end, 9 indicators appear in this order: the bull and bear icons with the percentage of pairs with a buy or sell signal in the "Sinal" column, the Support and Resistance percentages, the "Sobrecomprado" and "Sobrevendido" buttons with their percentages, the "Lateralização" button with its percentage, the "Zona de Acumulação" button with its percentage, and the market weather icon with the percentage of pairs with a positive daily change. The three filter buttons ("Sobrecomprado", "Sobrevendido" and "Lateralização") and the "Zona de Acumulação" button replaced the former checkboxes of the filter row. The "Zona de Acumulação" button no longer filters the table: it opens the "Reservatório de Zona de Acumulação" modal, with 5 levels. The weather button opens the "Reservatório de zonas" modal.

The filter row below offers a real-time pair text filter, the "Ordem por marketcap" button and, at its right end, the loading progress bar ("N/136 carregadas").

## 🛠️ Technologies used

| Technology | What it is used for |
| --- | --- |
| Electron | Desktop shell that opens the "Crypto Seism" monitoring window and connects the screen to the zone monitor through IPC and a sandboxed preload script with context isolation. |
| Node.js | Runs the main process, the extraction, the zone monitor and the headless command-line tools; provides the built-in `fetch` used to call the Binance and CoinMarketCap APIs. Requires Node.js 20 or newer. |
| TypeScript | Language of all application code (`app/`) and tests (`test/`), compiled to `dist/` in strict mode. |
| HTML5 | Structure of the monitoring screen (`static/index.html`): top bar with the logo, timeframe combobox and "BTCUSDT:" label with the 15-position queue, status line with the 9 indicators and filter buttons, filter row with the progress bar, the zones table, the "Reservatório de zonas" modal and the "Reservatório de Zona de Acumulação" modal. |
| CSS3 | Styling of the screen (`static/styles.css`): dark theme, logo size, progress bar, green/red values, zone badges, filter buttons, hover tooltip with the colored outlines on highlighted zone badges, "BTCUSDT:" queue with its green/red trend backgrounds, indicator percentages, the green, red and yellow row backgrounds of the active zone patterns, and the reservoir modals with their bubbles. |
| SVG | Inline vector graphics used for the view (eye) icon in the "Detalhe" column, the five market weather icons, the geometric bear and bull icons used in the "Sinal" column and in the status line, the Support and Resistance icons, the gauge icons of "Sobrecomprado" and "Sobrevendido", and the spring and zigzag icons of "Lateralização" and "Zona de Acumulação". |
| JSON | Format of the configuration file `config/app.config.json` and of the optional snapshot saved by the headless monitor. |
| Vitest | Runs the automated unit tests in `test/`. |
| Binance API | Public REST API (no API key) that provides the candles (`/api/v3/klines`), the daily candle used for the daily change, the tradable spot pairs (`/api/v3/exchangeInfo`) and the current prices (`/api/v3/ticker/price`) used by the "vs BTC" column. |
| CoinMarketCap | The site's data API (`data-api/v3/cryptocurrency/listing`, not officially documented, no API key) is called once at startup to get the market cap used for the default table order and for the top 10 outline in the reservoir. |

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
| Signal column ("Sinal") | Requires the 3 most active zones to be immediate neighbours. Shows a red bear icon (#ef5350, indicates selling) when the current zone is below all of the 3 most active zones and is one of the 2 least active ones, and a green bull icon (#26a69a, indicates buying) when the current zone is above all of the 3 most active zones and is one of the 2 least active ones. In every other case the cell is empty. Each icon is a geometric, faceted front-facing silhouette drawn as inline SVG (the bear with short ears and angry eyebrows, the bull with angular horns and slit eyes), keeping the same colors and size. Each icon has a tooltip ("Urso: indica venda" / "Touro: indica compra"). The column is sortable, and rows without a signal always go to the end. | COMPLETE |
| Table columns and row numbering | The table has 11 columns, in this order: "#", "Par", "Variação", "vs BTC", "Zona", "3 Mais Ativas", "2 Menos Ativas", "Extremo", "Acumulação", "Sinal" and "Detalhe". "#" numbers the displayed rows from 1, so the last number is the number of listed pairs. "Zona" shows a colored badge, "Acumulação" shows a vertical 5-level stack icon (option 3, 24×24 gradient battery: orange, yellow, lime, green and light blue from bottom to top) filled from the bottom according to the column percentage, each level worth 20%, with the percentage to its right; above 0% up to 20% lights 1 level, above 20% up to 40% lights 2, above 40% up to 60% lights 3, above 60% up to 80% lights 4, and above 80% up to 100% lights all 5, while unfilled levels are drawn in dark gray (#374151) and rows that are loading, unavailable, with error or without a value show no stack. "Extremo" shows an arrow (green up for top, red down for bottom), and the view icon in "Detalhe" shows the zone path on hover with the Pine Script zone colors. | COMPLETE |
| Outlines on the zone badges of "Detalhe" | In the tooltip opened by the view icon of the "Detalhe" column, every zone badge that belongs to a "Lateralização" (repeated zones 5x) stretch and/or a 5 sequential zones stretch gets an outline and glow drawn with a shadow, without changing the badge layout. The outline is blue (#4dabff) for overbought (rising) stretches, orange (#ff9f1c) for oversold (falling) stretches, and white for "Lateralização" and for a pivot zone that belongs to both a rising and a falling stretch (e.g. Z5 in Z1, Z2, Z3, Z4, Z5, Z4, Z3, Z2, Z1). For "Lateralização", the white outline starts when two neighbouring zones have alternated 5 complete times and then continues beyond 5 times only over complete pairs of the same pair of zones (6 times = 12 badges, 7 times = 14 badges, and so on). A lone first zone of a new repetition at the end, before its partner zone arrives, gets no white outline; once the partner zone completes the pair, both badges get the outline. For overbought and oversold, a stretch must still cover at least 5 zones (counting implicit zones in jumps) to get an outline, and then the blue or orange outline continues over every following zone of the same stretch while the price keeps advancing in the same direction, until the sequence stops or reverses (e.g. Z1..Z8 is fully outlined in blue). Each highlighted badge has a tooltip with the name of the pattern or patterns it belongs to. | COMPLETE |
| Real-time pair filter | A text box ("Filtrar paridade…") in the filter row filters the table by pair name as you type (case-insensitive substring match, ignoring leading/trailing spaces). The typed text is kept on the screen and applied again on every redraw, so the filter keeps working across refresh cycles, timeframe changes and sorting. Clearing the text shows the full list again; when nothing matches, a "Nenhuma paridade encontrada" row is shown. | PARTIAL |
| Status line layout | A line below the top bar shows, on the left, the loading text ("Carregando N/136" or "N/136 carregadas"), the number of pairs with error when there is any, the update interval, the time of the last cycle and, when the exchange rate limit is hit, the pause until the next retry. At its right end it shows the 9 indicators and buttons described below. | COMPLETE |
| Bull and bear signal percentages | At the right end of the status line, the same geometric bull and bear icons of the "Sinal" column show the percentage of loaded pairs (status ok) whose "Sinal" is bull (buy) and bear (sell). The total of loaded pairs is 100%, pairs without a signal count in the total, and the filters are not considered. The percentages are rounded to whole numbers, and each tooltip shows the exact count and the rounded percentage (e.g. "Sinais de compra (Touro): 12/136 (9%)"). While no pair is loaded, "—" is shown. | COMPLETE |
| Support and Resistance percentages | After the bear icon, two icons show the percentage of loaded pairs (status ok) in Support and in Resistance. Support: current zone above all of the 3 most active zones (neighbours or not) and no bull signal. Resistance: current zone below all of the 3 most active zones and no bear signal. The filters are not considered, and each tooltip shows the rule, the exact count and the rounded percentage. | COMPLETE |
| "Sobrecomprado" and "Sobrevendido" buttons | Two clickable gauge icons, shown without the former "2x" label and each followed by its percentage, that replaced the "Sobrecompra/Sobrevenda" checkbox. "Sobrecomprado" keeps only the pairs with status ok whose zone path has at least 1 overbought occurrence (rising stretches covering at least 5 zones, counting implicit zones); "Sobrevendido" does the same for oversold (falling) stretches. Each occurrence is one outlined group in "Detalhe". When both are on, they combine with OR logic. To the right of each icon, the percentage shows the share of loaded pairs (status ok) that meet that button's filter, over all loaded pairs (100%), regardless of the table filters, rounded to an integer, in the same pattern as the other status line percentages; with no loaded pairs it shows "—", and the tooltip shows the count as "X/Y (Z%)". | COMPLETE |
| "Lateralização" button | A clickable button with a spring icon (the drawing first used for "Zona de Acumulação"), shown without the former "2x" label and followed by its percentage, which replaced the "Lateralização" checkbox. It keeps only the pairs with status ok whose zone path has at least 1 "Lateralização" occurrence, where an occurrence is a stretch of two neighbouring zones alternating 5 times (the same rule as repeated zones 5x), counted as "Detalhe" shows it. To the right of the icon, the percentage shows the share of loaded pairs (status ok) that meet this filter, over all loaded pairs (100%), regardless of the table filters, rounded to an integer, in the same pattern as the "Sobrecomprado" and "Sobrevendido" percentages; with no loaded pairs it shows "—", and the tooltip shows the count as "X/Y (Z%)". | COMPLETE |
| "Zona de Acumulação" button with percentage | A clickable button with a zigzag arrow inside a channel icon (the drawing first used for "Lateralização") followed by its percentage, which replaced the "Zona de Acumulação" checkbox. It no longer filters the table: a click opens the "Reservatório de Zona de Acumulação" modal (see below). The percentage is the share of loaded pairs (status ok) that are in "Zona de Acumulação", i.e. whose 3 most active zones ("3 Mais Ativas") are 3 distinct zones that form a contiguous block, i.e. largest minus smallest equals 2, in any order (e.g. Z5, Z3, Z4; Z8, Z6, Z7; Z4, Z3, Z5), that have a valid current zone and that do not yet have a buy (bull) or sell (bear) signal in the "Sinal" column. It does not depend on the table filters, and the tooltip shows the rule (including "ainda sem sinal", i.e. not yet with a signal), the exact count and says that the click opens the reservoir. | COMPLETE |
| Icon swap between "Lateralização" and "Zona de Acumulação" | The two buttons exchanged their icons: "Lateralização" now shows the spring, and "Zona de Acumulação" now shows the zigzag arrow inside the amber channel. | COMPLETE |
| "Reservatório de Zona de Acumulação" modal | Clicking the "Zona de Acumulação" button opens a modal with the same look as the "Reservatório de zonas", with 5 horizontal levels, from level 5 at the top to level 1 at the bottom, each showing its name, a short description ("Acima", "Maior", "Meio", "Menor", "Abaixo") and the count of cryptos in it. Only loaded pairs (status ok) with a valid current zone whose 3 most active zones are immediate neighbours, without gaps, in any order, and that do not yet have a buy or sell signal, enter the reservoir, so it shows the cryptos that are probably closest to starting a signal; each one is shown as a circle with its code without the quote currency (e.g. "BTC"). The level compares the current zone with the 3 most active zones by position: level 5 if the current zone is above all 3; level 4 if it is the highest of the 3 (e.g. Z6 in Z4, Z6, Z5); level 3 if it is the middle one (e.g. Z7 in Z8, Z6, Z7); level 2 if it is the lowest one (e.g. Z3 in Z3, Z5, Z4); level 1 if it is below all 3. Levels 5 and 1 can still contain cryptos, when the current zone is above or below the 3 most active zones but is not among the 2 least active ones, so there is no signal; a row without valid data for the 2 least active zones has no signal and still enters. When a crypto gets a signal, it leaves the reservoir on the next update; when it loses the signal and is still eligible, it comes back. The reservoir considers every loaded pair, regardless of the table search and filters, and is redrawn on every update, on resize and when the market cap arrives, with the circles sliding to their new positions. The circles use the same colors by last movement as the zone reservoir. On levels 5 and 1, when the current zone is an immediate neighbour of one of the 2 least active zones on the same side of the 3 most active zones, so the crypto is only 1 zone away from a buy signal (level 5) or a sell signal (level 1), the crypto name inside the circle is shown in bright light blue, while the background and the outline stay the same; its tooltip adds "A 1 zona de sinal de compra" or "A 1 zona de sinal de venda". Only the cryptos that belong to the overall top 10 by market cap of the table (all loaded pairs) get the bright yellow outline; cryptos from the 11th position onwards never get it, even when fewer than 10 of the overall top 10 are in this reservoir. Each circle tooltip shows the symbol, the current zone, the level, the movement and, when applicable, "Top 10 por marketcap". The header shows the timeframe, the number of cryptos and the last cycle. When no crypto enters, the modal shows "Carregando…" while loading, or "Nenhuma cripto em Zona de Acumulação" afterwards. The modal closes with the close button, a click on the backdrop or the Escape key. The level rules, the entries and the layout are covered by tests; the opening, closing and drawing in the window are checked only by reading the source code in the tests. | PARTIAL |
| Filter intersection | The text filter and the three filter buttons of the status line ("Sobrecomprado", "Sobrevendido" and "Lateralização") combine with AND logic: a row is shown only if it matches every active filter, regardless of the order in which the filters are applied (the two direction buttons combine with OR between themselves). Turning a button off restores the list filtered only by the other active filters. The "Zona de Acumulação" button does not take part in the filters. | COMPLETE |
| Market weather icon with percentage | A button at the right end of the status line summarizes the whole market by the share of pairs with a positive daily change ("Variação"). It considers every loaded pair with status ok and a valid daily change, regardless of the filters: radiant sun above 80%, sun with white clouds above 60% up to 80%, only white clouds above 40% up to 60%, dark clouds with raindrops above 20% up to 40%, and dark clouds with rain and lightning at 20% or below. The percentage is shown next to the icon, and the tooltip gives the situation name, the percentage and the count. While no pair has a valid daily change, "—" is shown. | COMPLETE |
| Zone reservoir modal | Clicking the market weather button opens the "Reservatório de zonas" modal, with 8 horizontal bands from Z8 at the top to Z1 at the bottom and the count of pairs in each band. Every loaded pair with a valid zone is shown as a bubble with its code (without the quote currency), placed inside the band of its zone without overlap; bubbles slide to their new position on each update. The header shows the timeframe, the number of pairs and the last cycle. The modal closes with the close button, a click on the backdrop or the Escape key. | COMPLETE |
| Bubble colors by last movement | In the reservoir, a bubble is solid green when the pair's last movement between zones was up, solid red when it was down, and keeps the previous color when the zone did not change. On the first view, the movement comes from the last two zones of the path; with fewer than two zones the bubble is neutral and translucent. The tracking restarts when the timeframe changes. | COMPLETE |
| Top 10 by market cap in the reservoir | Among the pairs shown in the reservoir, the 10 largest by market cap get a single bright yellow (#ffe600) outline of 3 px, with a soft outer glow. The selection uses the same default market cap order as the table and ignores the table search, filters and sorting. Pairs without a market cap are not included. | COMPLETE |
| Table sorting by column headers | Clicking a column header (Par, Variação, vs BTC, Zona, 3 Mais Ativas, 2 Menos Ativas, Extremo, Acumulação, Sinal) sorts the rows by it, ascending or descending. The activity columns are sorted by the first zone listed, and "Sinal" orders bear and bull with rows without a signal at the end. Rows without a value always go to the end. | COMPLETE |
| Default order by market cap | When the app starts, the main process makes a single request to the CoinMarketCap listing (no API key, 15 s timeout), resolves the market cap of every configured pair and the table opens sorted from the highest to the lowest market cap. Pairs without a market cap go to the end. Duplicated symbols resolve to the coin with the lowest valid `cmcRank`, unless an ID is pinned in `marketCap.cmcIds`. The "Ordem por marketcap" button in the filter row returns to this order after sorting by a column; it is disabled if the request failed, in which case the table keeps its current order. No column is added. | COMPLETE |
| "BTCUSDT:" variation queue (15 positions) | In the top bar, right after the timeframe combobox, the "BTCUSDT:" label is followed by a queue of 15 fixed positions showing the daily change ("Variação") of BTCUSDT, formatted like the "Variação" column. One entry is added per completed update (the end of a load, including a timeframe change, or each periodic cycle); partial progress snapshots during loading and repeated snapshots of the same state are ignored. The newest value enters on the right and pushes the previous ones to the left, and the oldest one leaves on the left after 15 entries. Redraws caused by filters, search, sorting or market cap do not add entries. Each position has a tooltip with its position, how recent it is, the value and the comparison with the previous reading. | COMPLETE |
| Trend background of the "BTCUSDT:" queue | Each filled position gets a green background when its value improved compared with the last reading collected before it, a red background when it got worse, and no trend background when it is the first reading collected or equal to the previous one. The trend and the previous value are stored in the entry when it enters on the right and stay with it while it is pushed to the left, including when it reaches the first position on the far left. The value text is shown in a light color over the colored backgrounds. | COMPLETE |
| Row highlight for active 5 sequential zones | When the current zone of a pair with status ok completes a stretch of 5 sequential zones, i.e. the sequential stretch of its zone path reaches the point that covers 5 zones at the current zone, the background of that row in the table is painted green if the sequence is rising and red if it is falling, with a 3 px bar on the left edge. The highlight stays on after 5 zones while the current zone keeps advancing in the same sequence (6, 7, 8 or more zones), including while the price stays for several candles in the same zone. When the current zone is no longer part of the sequence, because the sequence stopped or reversed, the row returns to the default background. The highlight is reevaluated on every update and does not depend on the filter buttons. | COMPLETE |
| Row highlight for active "Lateralização" (repeated zones 5x) | While the current zone of a pair with status ok completes or keeps a repeated zones 5x alternation, i.e. a valid alternation stretch of its zone path ends at the current zone, the background of that row in the table is painted yellow, with a 3 px yellow bar on the left edge. The yellow highlight turns on when the alternation reaches 5 complete times and, beyond 5 times, is on only when the current zone completes a pair of the same two zones (6, 7 or more complete times), including while the price stays for several candles in the zone that completed the pair. When the current zone is only the first zone of a new repetition, the yellow highlight turns off until the partner zone completes the pair. When the zone is updated and the pair leaves the alternation, entering a zone outside the pair, the row returns to the default background; if the pair enters the situation again in a later update, the row becomes yellow again. The highlight does not depend on the filter buttons. If both patterns were active, the yellow highlight would take priority. | COMPLETE |
| Loading progress bar | A progress bar at the right end of the filter row shows the loading progress of the pairs. | PARTIAL |
| Window title and logo | The window title (page `<title>` and `BrowserWindow`) is "Crypto Seism". On the left of the top bar, the program logo (`static/logo.png`, a copy of `assets/logo.png`) is shown with a fixed height of 30 px and its proportions preserved, with "Crypto Seism" as its alternative text. The old name "Crypto Seismograph" and the text "zonas logarítmicas" are no longer shown. | COMPLETE |
| Electron monitoring screen | Window with the timeframe combobox (15m, 30m, 1h, 4h), which reloads every pair when changed, the status line, the filter row and the table, all updated in real time through snapshots sent by the main process over IPC and the sandboxed preload. The layout of its elements is checked by tests, but the window, the IPC bridge and the interactive behavior are not covered by automated tests. | PARTIAL |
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
