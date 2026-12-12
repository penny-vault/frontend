# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.3.0] - 2026-12-12

### Added

- **Search palette:** press Cmd+K (Ctrl+K on Windows and Linux) or `/`, or click the search box in the top bar, to find portfolios, portfolio views, strategies and common actions. Typing a portfolio and a view together, such as "growth risk", goes straight to that view.
- **Keyboard shortcuts:** `1` to `7` switch views in a portfolio, `[` and `]` step to the previous or next portfolio on the same view, `g p`, `g s` and `g h` go to Portfolios, Strategies and Help, and `n` starts a new portfolio. Press `?` for the full list.

### Fixed

- **Help:** the portfolio views section gives the correct number of views.

## [3.2.0] - 2026-12-06

### Added

- **Blog link:** a book icon in the top bar opens the Penny Vault Blog at blog.pennyvault.com in a new tab.

### Changed

- **Delete portfolio:** the section holding the delete button is labeled "Danger zone" instead of "Restricted · irreversible".

### Fixed

- **Predicted holdings weights:** the predicted holdings show weights as a share of the whole portfolio and list cash, like past snapshots. A short position no longer pushes the other weights past 100%. Needs pv-api with the prediction `portfolioValue` field; older servers show weights as before.

## [3.1.1] - 2026-12-03

### Fixed

- **Ticker search errors:** when ticker search fails, the ticker box now says so instead of showing nothing.
- **Ticker search order:** results always match what you last typed. A slower search for earlier text no longer replaces them.

## [3.1.0] - 2026-12-03

### Added

- **Returns page filter by security:**
  - A Securities menu lists the portfolio's most-held securities, with a ticker search over everything it has ever held. You can select several, and the selection is saved in the page address.
  - When filtered, the Returns page shows the selected securities' own return by default.
  - A Return / Contribution toggle switches to how much they contributed to the portfolio's return. Contributions across securities add up to the portfolio's return.
  - Months and years in which none of the selected securities were held are left blank and don't count toward the stats.
- **Return by security card:** shows each security's return and contribution over Max, 5Y, 3Y, 1Y or YTD. Clicking a row adds the security to the filter or removes it.
- **Strategy parameters:** each kind of parameter now has its own control:
  - weighted holdings: an allocation editor with weights in percent and the cash remainder;
  - tickers and ticker lists: ticker search;
  - numbers: inputs with their allowed range;
  - on/off settings: switches;
  - fixed options: single or multiple choice.

  Optional parameters can be left blank.

### Changed

- **Defaults first:** new portfolios start from the strategy's default settings. Choosing a preset resets to the defaults before applying it, so nothing carries over from a previously chosen preset.
- **Risk page:** the holdings chart shows each holding's plain contribution to the period return, including cash, along with the period return they add up to.
- **Year detail:** the year detail view measures from the prior year's close, matching the annual returns list.
- **Dependencies:** updated, including major upgrades to ECharts 6, Vue Router 5 and TypeScript 6.

### Fixed

- **Initial value:** the "Initial value" entered for a new portfolio is now used. Before, every backtest started from the default amount. Zero or negative values are rejected with a message.
- **Decimal parameters:** they are sent as numbers instead of text.
- **Partial presets:** a preset that sets only some parameters no longer leaves the others blank.
- **Ticker picker:** the selected ticker is no longer shown twice.

### Security

- **ECharts:** upgraded to 6.1 to fix a cross-site scripting advisory.

[Unreleased]: https://github.com/penny-vault/frontend/compare/v3.3.0...HEAD
[3.3.0]: https://github.com/penny-vault/frontend/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/penny-vault/frontend/compare/v3.1.1...v3.2.0
[3.1.1]: https://github.com/penny-vault/frontend/compare/v3.1.0...v3.1.1
[3.1.0]: https://github.com/penny-vault/frontend/releases/tag/v3.1.0
