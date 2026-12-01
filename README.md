# nfl-td-tools

NFL touchdown scorer tool.

- `recorder/record_prices.py` runs every hour (see `.github/workflows/record-prices.yml`) and saves bet365 NFL prices from Odds-API.io into `data/prices/`. A row is written the first time a price appears and every time it changes, so each price can be followed from release to kick-off.
- `data/prices/last_run.json` shows when it last ran and what it found.

The Odds-API key is stored as the repository secret `ODDS_API_KEY`. It is never written into any file here.
