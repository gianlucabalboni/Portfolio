# Portfolio

A lightweight, **100% client-side** web dashboard for visualizing, updating, and forecasting your investment portfolio (**cash, ETFs, mutual funds, stocks, bonds, insurance policies, and crypto**) across multiple brokers—powered by a single, minimal, human- and AI-friendly JSON file.

> **Privacy-first:** No backend, no accounts, no database, no tracking. Your financial data never leaves your browser.

---

## Features

- **7 Asset Classes & Multi-Broker**: Track `cash`, `etf`, `fund`, `stock`, `bond`, `insurance`, and `crypto` across any number of banks, brokers, and wallets.
- **Minimal, Normalized JSON Schema**:
  - `assets`: static instrument metadata (name, type, broker, optional ticker/ISIN/region/TER/yields).
  - `snapshots`: chronological snapshots storing only non-recalculable values (`qty`, `buyPrice`, `price` for quoted assets; `total` for cash; `invested` + `total` for lump-sum positions). The latest snapshot automatically represents your current portfolio state.
  - `recurring`: recurring investments / DCA plans linked directly to individual `assetId`s.
- **On-Demand Multi-Currency FX**: Zero network requests for single-currency portfolios. When multi-currency assets are present, free keyless exchange rates are fetched automatically from [Frankfurter (ECB)](https://frankfurter.dev/) (with fallback to `open.er-api.com`), plus manual offline overrides.
- **In-App Editing & Export**:
  - Load via drag & drop, file picker, or **Paste JSON** (with automatic stripping of AI markdown code fences).
  - Add, edit, or delete assets; rename your portfolio inline; record new snapshots pre-filled from the latest one; manage DCA plans and target allocations; and export the clean, minimal `.json` file anytime.
- **Analytics & Growth Forecasts**:
  - Historical performance (*Total Value vs Invested* and *By Category*).
  - Allocation donuts by category and broker, geographic exposure, estimated passive income, weighted TER, and target rebalancing deltas.
  - Multi-scenario compound growth simulator (Conservative, Base Nominal, Base Real net of inflation, Optimistic) with per-category returns and DCA compounding.
- **AI-Friendly**: Includes a built-in **Copy AI Prompt** button (and [AI_PROMPT.md](./AI_PROMPT.md)) to convert a plain-language description of your portfolio into a valid `portfolio.json`.
- **Multi-Language & Adaptive Theme**: Italian & English UI (`IT / EN`) and automatic **System / Light / Dark** mode.

---

## Minimal JSON Example

See [`public/portfolio.template.json`](./public/portfolio.template.json) for a full template:

```json
{
  "name": "My Portfolio",
  "currency": "EUR",
  "assets": [
    { "id": 1, "name": "Savings Account", "type": "cash", "broker": "BBVA", "apy": 3.0 },
    { "id": 2, "name": "Vanguard FTSE All-World", "type": "etf", "broker": "Directa", "ticker": "VWCE", "ter": 0.22, "region": "Global" },
    { "id": 3, "name": "Apple Inc.", "type": "stock", "broker": "Fineco", "ticker": "AAPL", "currency": "USD" }
  ],
  "snapshots": [
    {
      "date": "2026-12-15",
      "assets": [
        { "id": 1, "total": 12000 },
        { "id": 2, "qty": 250, "buyPrice": 108.5, "price": 126.4 },
        { "id": 3, "qty": 15, "buyPrice": 180.0, "price": 225.0 }
      ]
    }
  ],
  "recurring": [
    { "assetId": 2, "amount": 500, "frequency": "monthly" }
  ]
}
```

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

---

## GitHub Pages Deployment

This repository includes a ready-to-use GitHub Actions workflow at [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml):

1. Push to the `main` branch.
2. In your GitHub repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Every push to `main` automatically builds and deploys the app to `https://gianlucabalboni.github.io/portfolio/`.
