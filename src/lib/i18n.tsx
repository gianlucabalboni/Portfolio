import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AssetType, Frequency } from '../types/portfolio';

export type Language = 'it' | 'en';

export const LANGUAGES: { code: Language; label: string; locale: string }[] = [
  { code: 'it', label: 'IT', locale: 'it-IT' },
  { code: 'en', label: 'EN', locale: 'en-US' },
];

const AI_PROMPTS: Record<Language, string> = {
  it: `Agisci come un generatore rigoroso di JSON per l'app "Portfolio".
Converti la descrizione del mio portafoglio in un file JSON valido rispettando ESATTAMENTE questo schema minimale (senza commenti, senza campi ricalcolabili o ridondanti):

1. Struttura radice:
- "name": stringa (nome del portafoglio)
- "currency": codice ISO 4217 della valuta base (es. "EUR")
- "assets": array dell'anagrafica statica degli strumenti. Ogni oggetto ha:
  - "id": numero intero progressivo (1, 2, 3...)
  - "name": nome leggibile dell'asset
  - "type": uno tra "cash", "etf", "fund", "stock", "bond", "insurance", "crypto"
  - "broker": nome della banca, broker o wallet
  - Campi opzionali (includi solo se noti):
    - "currency": codice valuta (OMISSO se uguale alla valuta base del portafoglio)
    - "ticker": simbolo (es. "VWCE", "AAPL", "BTC")
    - "isin": codice ISIN
    - "region": es. "Global", "USA", "Europe", "Emerging"
    - "sector": es. "Technology", "Finance"
    - "ter": costo annuo % per ETF (es. 0.22)
    - "apy": rendimento annuo % per liquidità/staking (es. 3.0)
    - "dividendYield": dividendo annuo % (es. 1.5)
    - "couponRate": cedola annua % per obbligazioni (es. 4.1)
    - "maturityDate": scadenza obbligazione "YYYY-MM-DD"
    - "expectedReturn": rendimento annuo atteso % specifico per questo asset
- "snapshots": array di fotografie cronologiche. L'ultimo snapshot è lo stato attuale. Ogni snapshot ha:
  - "date": "YYYY-MM-DD"
  - "assets": array delle posizioni a quella data:
    - Per strumenti a quote (etf, stock, crypto, bond a quote):
      { "id": <id>, "qty": <quantità>, "buyPrice": <prezzo medio acquisto>, "price": <prezzo attuale> }
      (NON inserire "total" o "invested": vengono ricalcolati!)
    - Per liquidità (cash):
      { "id": <id>, "total": <importo> }
    - Per bond/polizze/strumenti di cui si conosce solo il controvalore:
      { "id": <id>, "invested": <capitale investito>, "total": <valore attuale> }
    - Campo opzionale per qualsiasi strumento (es. bond o ETF a distribuzione):
      "income": <cedole o proventi netti incassati cumulati fino a questa data, finiti in liquidità>
- "recurring" (opzionale): investimenti periodici / PAC:
  [{ "assetId": <id>, "amount": <importo nella valuta dell'asset>, "frequency": "weekly" | "monthly" | "quarterly" | "yearly" }]
- "targetAllocation" (opzionale): percentuali target per categoria (somma 100), es:
  { "cash": 15, "etf": 55, "stock": 10, "bond": 15, "crypto": 5 }
- "projections" (opzionale):
  { "horizonYears": 15, "inflationRate": 2.0, "expectedAnnualReturn": { "cash": 2, "bond": 3.5, "etf": 7, "stock": 8, "crypto": 12 } }

Restituisci SOLO il blocco JSON valido, pronto da salvare come portfolio.json.

Ecco la descrizione del mio portafoglio:
[DESCRIVI QUI I TUOI CONTI, BROKER, ASSET, QUANTITÀ/PREZZI E PAC]`,

  en: `Act as a strict JSON generator for the "Portfolio" app.
Convert my portfolio description into a valid JSON file following THIS EXACT minimal schema (no comments, no redundant or recalculable fields):

1. Root structure:
- "name": string (portfolio name)
- "currency": ISO 4217 base currency code (e.g. "EUR", "USD")
- "assets": array of static instrument definitions. Each item has:
  - "id": progressive integer (1, 2, 3...)
  - "name": human-readable asset name
  - "type": one of "cash", "etf", "fund", "stock", "bond", "insurance", "crypto"
  - "broker": bank, broker, or wallet name
  - Optional fields (include only if known):
    - "currency": currency code (OMIT if equal to portfolio base currency)
    - "ticker": symbol (e.g. "VWCE", "AAPL", "BTC")
    - "isin": ISIN code
    - "region": e.g. "Global", "USA", "Europe", "Emerging"
    - "sector": e.g. "Technology", "Finance"
    - "ter": annual expense ratio % for ETFs (e.g. 0.22)
    - "apy": annual yield % for cash/staking (e.g. 3.0)
    - "dividendYield": annual dividend yield % (e.g. 1.5)
    - "couponRate": annual coupon % for bonds (e.g. 4.1)
    - "maturityDate": bond maturity "YYYY-MM-DD"
    - "expectedReturn": custom expected annual return % for this asset
- "snapshots": array of chronological snapshots. The latest snapshot is the current state. Each snapshot has:
  - "date": "YYYY-MM-DD"
  - "assets": array of holdings on that date:
    - For unit-based assets (etf, stock, crypto, quoted bonds):
      { "id": <id>, "qty": <quantity>, "buyPrice": <average buy price>, "price": <current price> }
      (Do NOT include "total" or "invested": they are recalculated!)
    - For cash:
      { "id": <id>, "total": <amount> }
    - For bonds/policies/assets where only total value is known:
      { "id": <id>, "invested": <invested amount>, "total": <current value> }
    - Optional field for any asset (e.g. bonds or distributing ETFs):
      "income": <cumulative net coupons or distributions received up to this date, added to cash>
- "recurring" (optional): recurring investments / DCA plans:
  [{ "assetId": <id>, "amount": <amount in asset currency>, "frequency": "weekly" | "monthly" | "quarterly" | "yearly" }]
- "targetAllocation" (optional): target percentages by category (sum 100), e.g.:
  { "cash": 15, "etf": 55, "stock": 10, "bond": 15, "crypto": 5 }
- "projections" (optional):
  { "horizonYears": 15, "inflationRate": 2.0, "expectedAnnualReturn": { "cash": 2, "bond": 3.5, "etf": 7, "stock": 8, "crypto": 12 } }

Return ONLY the valid JSON block, ready to save as portfolio.json.

Here is my portfolio description:
[DESCRIBE YOUR ACCOUNTS, BROKERS, ASSETS, QUANTITIES/PRICES AND RECURRING PLANS HERE]`,
};

const translations = {
  it: {
    assetTypes: {
      cash: 'Liquidità',
      etf: 'ETF',
      fund: 'Fondi',
      stock: 'Azioni',
      bond: 'Obbligazioni',
      insurance: 'Polizze',
      crypto: 'Crypto',
    } as Record<AssetType, string>,
    assetTypesShort: {
      cash: 'Cash',
      etf: 'ETF',
      fund: 'Fondi',
      stock: 'Azioni',
      bond: 'Bond',
      insurance: 'Polizza',
      crypto: 'Crypto',
    } as Record<AssetType, string>,
    frequencies: {
      weekly: 'Settimanale',
      monthly: 'Mensile',
      quarterly: 'Trimestrale',
      yearly: 'Annuale',
    } as Record<Frequency, string>,

    // Landing
    badgePrivacy: '100% Locale nel browser · Nessun account · Nessun server',
    landingSubtitle:
      'Visualizza, aggiorna e proietta nel tempo i tuoi investimenti tra liquidità, ETF, azioni, obbligazioni e crypto partendo da un semplice file JSON.',
    dropzoneTitlePrefix: 'Trascina qui il tuo',
    dropzoneSub: 'oppure clicca per selezionarlo dal tuo dispositivo',
    btnDemo: 'Esplora Demo',
    btnPasteJson: 'Incolla JSON',
    btnCreateEmpty: 'Crea da zero',
    btnDownloadTemplate: 'Scarica Template',
    pasteModalTitle: 'Incolla il tuo JSON',
    pasteModalDesc:
      'Incolla qui il JSON generato da un\'AI o copiato da un file (eventuali blocchi ```json vengono puliti automaticamente).',
    pastePlaceholder: '{\n  "name": "Il mio Portafoglio",\n  "currency": "EUR",\n  ...\n}',
    btnPasteClipboard: 'Incolla dagli appunti',
    btnLoadJson: 'Carica Portafoglio',
    errEmptyPaste: 'Incolla un JSON prima di procedere.',
    aiCardTitle: "Genera il JSON con un'AI in 30 secondi",
    aiCardDesc:
      'Copia il prompt pronto, incollalo in ChatGPT, Gemini o Claude e descrivi il tuo portafoglio in linguaggio naturale.',
    btnCopyPrompt: 'Copia Prompt AI',
    btnPromptCopied: 'Prompt copiato!',
    feat1: 'Ripartizione per asset class, broker, area geografica e ribilanciamento target.',
    feat2: "Storico a snapshot minimali: aggiorna i valori nell'app e scarica il nuovo JSON.",
    feat3: 'Piani di accumulo (PAC) e proiezioni multi-scenario con inflazione.',

    // Header & Nav
    tabOverview: 'Panoramica',
    tabAssets: 'Asset & Broker',
    tabProjections: 'Previsioni & PAC',
    tabSnapshots: 'Aggiorna & Storico',
    fxOfflineSingle: '100% offline',
    fxLoading: 'Aggiornamento cambi...',
    fxOfflineError: 'Cambio offline (clicca per modificare)',
    fxRatesLabel: 'Tassi di cambio',
    btnClose: 'Chiudi',
    btnLoad: 'Carica',
    btnLoadTitle: 'Carica un altro file JSON',
    btnExport: 'Esporta JSON',
    btnSave: 'Salva',
    btnSaveTitle: 'Sovrascrivi {file} (Ctrl+S)',
    btnSaveAsTitle: 'Salva con nome / scarica copia',
    btnSaved: 'Salvato!',
    btnCopySummary: 'Copia riassunto',
    btnCopySummaryTitle: 'Copia riassunto testuale del portafoglio',
    btnSummaryCopied: 'Copiato!',
    unsavedTooltip: 'Modifiche non ancora salvate',
    btnClosePortfolio: 'Chiudi portafoglio',
    confirmCloseUnsaved: 'Ci sono modifiche non esportate. Tornare alla schermata iniziale?',
    errInvalidJson: 'Impossibile leggere il file: assicurati che sia un JSON valido.',
    errDemoLoad: 'Impossibile caricare il portafoglio demo.',
    defaultPortfolioName: 'Il mio Portafoglio',
    editPortfolioNameTitle: 'Modifica nome portafoglio',

    // Overview
    kpiTotal: 'Patrimonio Totale',
    kpiInvested: 'Investito',
    kpiPnl: 'Profitto / Perdita',
    kpiOnInvested: 'sul capitale investito',
    kpiPacMonthly: 'PAC Mensile',
    perMonth: '/mese',
    perYearScheduled: '/ anno programmati',
    kpiIncomeYear: 'Rendita Stimata / Anno',
    kpiYield: 'Yield',
    kpiAvgTer: 'TER medio',
    historyTitle: 'Andamento Storico',
    historySubSingle: 'Basato su 1 snapshot registrato',
    historySubPlural: 'Basato su {n} snapshot registrati',
    historyModeTotal: 'Valore vs Investito',
    historyModeStacked: 'Per Categoria',
    historyEmpty: "Aggiungi almeno 2 snapshot per visualizzare l'andamento storico nel tempo.",
    btnNewSnapshot: 'Registra nuovo Snapshot',
    chartTotalValue: 'Valore Totale',
    chartInvestedCapital: 'Capitale Investito',
    chartValue: 'Valore',
    tooltipVsPrev: 'vs snapshot prec.',
    tooltipWeight: 'Peso',
    tooltipYearOffset: 'Anno',
    tooltipCompoundBase: 'Guadagno composto (Base)',
    allocCategory: 'Allocazione per Categoria',
    allocBroker: 'Divisione per Broker',
    intermediaries: 'intermediari',
    rebalanceTitle: 'Ribilanciamento vs Target',
    btnEditTarget: 'Modifica target →',
    noTargetText: 'Nessuna allocazione target configurata. Impostala nella scheda',
    noTargetLink: 'Aggiorna & Storico',
    geoTitle: 'Esposizione Geografica',

    // Assets Tab
    filterAll: 'Tutti',
    searchPlaceholder: 'Cerca nome, ticker, ISIN...',
    allBrokers: 'Tutti i broker',
    btnAddAsset: 'Aggiungi Asset',
    filteredCount: 'Filtrati',
    filteredAssets: 'asset',
    totalLabel: 'Totale',
    colAsset: 'Asset',
    colBroker: 'Broker',
    colPosition: 'Posizione / Prezzi',
    colValue: 'Valore',
    colPnl: 'P&L',
    colWeight: 'Peso',
    colInfoPac: 'Info / PAC',
    colActions: 'Azioni',
    noAssetsMatch: 'Nessun asset trovato con i filtri correnti.',
    countervalue: 'Controvalore',
    avgPriceShort: 'PMC',
    invShort: 'Inv',
    couponLabel: 'Cedola',
    divLabel: 'Div',
    editAssetTitle: 'Modifica asset',
    deleteAssetTitle: 'Elimina asset',
    confirmDeleteAsset: 'Eliminare questo asset dal portafoglio (e da tutti gli snapshot e PAC)?',

    // Asset Modal
    modalEditAsset: 'Modifica Asset',
    modalNewAsset: 'Nuovo Asset',
    fieldAssetName: 'Nome Asset *',
    fieldCategory: 'Categoria *',
    fieldBroker: 'Broker / Banca *',
    fieldCurrency: 'Valuta',
    fieldTicker: 'Ticker (opzionale)',
    fieldCurrentSnapshotValue: 'Valore nello snapshot attuale',
    modeQuotes: 'Quote & Prezzi',
    modeFromValue: 'Da Valore Attuale',
    modeTotal: 'Solo Controvalore',
    fieldQty: 'Quantità',
    fieldBuyPrice: 'Prezzo Acquisto',
    fieldCurrentPrice: 'Prezzo Attuale',
    fieldCurrentValue: 'Valore Attuale',
    fieldInvestedOpt: 'Capitale Investito (opz.)',
    fieldIncomeReceived: 'Cedole / Proventi incassati (in liquidità, opz.)',
    incomeReceivedHint:
      'Somma delle cedole o dividendi già accreditati sul conto: si aggiunge al P&L dell\'asset senza falsare il valore della liquidità.',
    lblIncomeShort: 'Cedole',
    pnlCapitalShort: 'Cap',
    pnlIncomeShort: 'Ced',
    includesIncomeNote: 'Include {amount} di cedole/proventi',
    btnFetchPrice: 'Cerca prezzo',
    fetchingPrice: 'Ricerca...',
    priceFetchedMsg: 'Prezzo trovato: {price} ({symbol} · {source})',
    priceNotFoundMsg: 'Prezzo non trovato per "{ticker}". Prova con suffisso borsa (es. VWCE.DE o SWDA.MI).',
    calculatedQtyPreview: 'Quote calcolate e salvate',
    calculatedInvestedPreview: 'Investito stimato',
    fromValueHint: 'Le quote vengono calcolate come Valore Attuale ÷ Prezzo Attuale e salvate nello snapshot.',
    btnRefreshPrices: 'Aggiorna prezzi',
    refreshingPrices: 'Aggiornamento...',
    pricesUpdatedBanner: 'Aggiornati {ok}/{total} prezzi live',
    pricesNoneFound: 'Nessun prezzo aggiornato (verifica i ticker).',
    pricesNoTickers: 'Nessun asset con ticker da aggiornare.',
    optionalDetails: 'Dettagli opzionali (ISIN, area geografica, TER, rendimenti, scadenza)',
    fieldRegion: 'Area Geografica',
    fieldSector: 'Settore',
    fieldApy: 'APY / Interesse (%)',
    fieldDividend: 'Dividendo (%)',
    fieldCoupon: 'Cedola (%)',
    fieldMaturity: 'Scadenza',
    fieldCustomReturn: 'Rend. atteso custom (%)',
    placeholderDefaultCategory: 'Default categoria',
    btnCancel: 'Annulla',
    btnSaveAsset: 'Salva Asset',

    // Projections Tab
    pacTitle: 'Investimenti Periodici (PAC)',
    pacDesc:
      'Ogni PAC è collegato a uno specifico asset: alimenta automaticamente le previsioni rispettando i rendimenti della sua categoria.',
    perMonthSpaced: '/ mese',
    perYearSpaced: '/ anno',
    pacEmpty: 'Nessun PAC configurato. Aggiungine uno qui sotto per automatizzare le proiezioni di crescita.',
    removePacTitle: 'Rimuovi PAC',
    fieldAmount: 'Importo',
    fieldFrequency: 'Frequenza',
    btnAddPac: 'Aggiungi PAC',
    simParamsTitle: 'Parametri Previsione',
    includePacLabel: 'Includi PAC configurati',
    horizonLabel: 'Orizzonte temporale',
    yearsUnit: 'anni',
    inflationLabel: 'Inflazione annua stimata',
    extraContribLabel: 'Contributo extra simulato',
    expectedReturnsDesc: 'Rendimento annuo atteso per categoria (salvato nel JSON):',
    projEstimatedValue: 'Valore Stimato',
    projRange: 'Range',
    projRealValue: "Valore Reale (potere d'acquisto oggi)",
    projNetInflation: 'Al netto di {rate}% inflazione/anno',
    projTotalContributed: 'Capitale Complessivo Versato',
    projMonthlyContrib: 'Versamento mensile',
    projCompoundGain: 'Interesse Composto',
    projMultiplier: 'Moltiplicatore capitale',
    projChartTitle: 'Proiezione di Crescita ({years} anni)',
    scenarioOptimistic: 'Scenario Ottimistico',
    scenarioBaseNominal: 'Scenario Base (Nominale)',
    scenarioBaseReal: 'Scenario Base (Reale)',
    scenarioPessimistic: 'Scenario Prudente',
    scenarioContributed: 'Capitale Versato',
    legendOptimistic: 'Ottimistico',
    legendBase: 'Base',
    legendBaseReal: 'Base (Reale)',
    legendPessimistic: 'Prudente',
    legendContributed: 'Versato',
    projectedMixTitle: 'Composizione Proiettata nel {year} (Scenario Base)',

    // Snapshots Tab
    snapRecorderTitle: 'Registra o Aggiorna Snapshot',
    snapRecorderDesc:
      "Pre-compilato con l'ultimo snapshot: aggiorna solo prezzi, quantità o saldi cambiati e salva.",
    btnSaveSnapshot: 'Salva Snapshot',
    snapSavedMsg: 'Snapshot del {date} salvato! Ricordati di scaricare il JSON aggiornato.',
    colActive: 'Attivo',
    colMode: 'Modalità',
    colValuesNative: "Valori (nella valuta dell'asset)",
    modeBalance: 'Saldo',
    modeQuotesShort: 'Quote',
    lblQtyShort: 'Qtà',
    lblBuyShort: 'Acq.',
    lblCurrentShort: 'Attuale',
    lblTotalShort: 'Totale',
    lblInvestedShort: 'Investito',
    snapHistoryTitle: 'Cronologia Snapshot',
    positionsCount: 'posizioni',
    btnEdit: 'Modifica',
    deleteSnapTitle: 'Elimina snapshot',
    confirmDeleteSnap: 'Eliminare lo snapshot del {date}?',
    settingsTitle: 'Impostazioni & Allocazione Target',
    fieldPortfolioName: 'Nome Portafoglio',
    fieldBaseCurrency: 'Valuta Base',
    targetAllocationPct: 'Allocazione Target (%)',
    btnDownloadUpdatedJson: 'Scarica JSON Aggiornato',
    jsonPreviewSummary: "Anteprima JSON minimale (pronto per l'esportazione)",
  },

  en: {
    assetTypes: {
      cash: 'Cash',
      etf: 'ETF',
      fund: 'Funds',
      stock: 'Stocks',
      bond: 'Bonds',
      insurance: 'Insurance',
      crypto: 'Crypto',
    } as Record<AssetType, string>,
    assetTypesShort: {
      cash: 'Cash',
      etf: 'ETF',
      fund: 'Fund',
      stock: 'Stock',
      bond: 'Bond',
      insurance: 'Policy',
      crypto: 'Crypto',
    } as Record<AssetType, string>,
    frequencies: {
      weekly: 'Weekly',
      monthly: 'Monthly',
      quarterly: 'Quarterly',
      yearly: 'Yearly',
    } as Record<Frequency, string>,

    // Landing
    badgePrivacy: '100% Local in browser · No account · No server',
    landingSubtitle:
      'Visualize, update, and forecast your investments across cash, ETFs, stocks, bonds, and crypto from a simple JSON file.',
    dropzoneTitlePrefix: 'Drop your',
    dropzoneSub: 'or click to browse from your device',
    btnDemo: 'Explore Demo',
    btnPasteJson: 'Paste JSON',
    btnCreateEmpty: 'Start from Scratch',
    btnDownloadTemplate: 'Download Template',
    pasteModalTitle: 'Paste your JSON',
    pasteModalDesc:
      'Paste JSON generated by an AI or copied from a file (any ```json markdown fences are stripped automatically).',
    pastePlaceholder: '{\n  "name": "My Portfolio",\n  "currency": "EUR",\n  ...\n}',
    btnPasteClipboard: 'Paste from clipboard',
    btnLoadJson: 'Load Portfolio',
    errEmptyPaste: 'Please paste some JSON first.',
    aiCardTitle: 'Generate your JSON with AI in 30 seconds',
    aiCardDesc:
      'Copy the ready-made prompt, paste it into ChatGPT, Gemini, or Claude, and describe your portfolio in plain language.',
    btnCopyPrompt: 'Copy AI Prompt',
    btnPromptCopied: 'Prompt copied!',
    feat1: 'Breakdown by asset class, broker, geography, and target rebalancing.',
    feat2: 'Minimal snapshot history: update values in-app and download the updated JSON.',
    feat3: 'Recurring investments (DCA) and multi-scenario growth forecasts with inflation.',

    // Header & Nav
    tabOverview: 'Overview',
    tabAssets: 'Assets & Brokers',
    tabProjections: 'Forecasts & DCA',
    tabSnapshots: 'Update & History',
    fxOfflineSingle: '100% offline',
    fxLoading: 'Updating FX rates...',
    fxOfflineError: 'FX offline (click to edit)',
    fxRatesLabel: 'Exchange rates',
    btnClose: 'Close',
    btnLoad: 'Load',
    btnLoadTitle: 'Load another JSON file',
    btnExport: 'Export JSON',
    btnSave: 'Save',
    btnSaveTitle: 'Overwrite {file} (Ctrl+S)',
    btnSaveAsTitle: 'Save as / download copy',
    btnSaved: 'Saved!',
    btnCopySummary: 'Copy summary',
    btnCopySummaryTitle: 'Copy plain-text portfolio summary',
    btnSummaryCopied: 'Copied!',
    unsavedTooltip: 'Unsaved changes',
    btnClosePortfolio: 'Close portfolio',
    confirmCloseUnsaved: 'You have unexported changes. Return to the home screen?',
    errInvalidJson: 'Unable to read file: please make sure it is valid JSON.',
    errDemoLoad: 'Unable to load the demo portfolio.',
    defaultPortfolioName: 'My Portfolio',
    editPortfolioNameTitle: 'Edit portfolio name',

    // Overview
    kpiTotal: 'Total Net Worth',
    kpiInvested: 'Invested',
    kpiPnl: 'Profit / Loss',
    kpiOnInvested: 'on invested capital',
    kpiPacMonthly: 'Monthly DCA',
    perMonth: '/mo',
    perYearScheduled: '/ year scheduled',
    kpiIncomeYear: 'Est. Annual Income',
    kpiYield: 'Yield',
    kpiAvgTer: 'Avg TER',
    historyTitle: 'Historical Performance',
    historySubSingle: 'Based on 1 recorded snapshot',
    historySubPlural: 'Based on {n} recorded snapshots',
    historyModeTotal: 'Value vs Invested',
    historyModeStacked: 'By Category',
    historyEmpty: 'Add at least 2 snapshots to visualize performance over time.',
    btnNewSnapshot: 'Record new Snapshot',
    chartTotalValue: 'Total Value',
    chartInvestedCapital: 'Invested Capital',
    chartValue: 'Value',
    tooltipVsPrev: 'vs prev. snapshot',
    tooltipWeight: 'Weight',
    tooltipYearOffset: 'Year',
    tooltipCompoundBase: 'Compound gain (Base)',
    allocCategory: 'Allocation by Category',
    allocBroker: 'Breakdown by Broker',
    intermediaries: 'brokers',
    rebalanceTitle: 'Rebalancing vs Target',
    btnEditTarget: 'Edit target →',
    noTargetText: 'No target allocation configured. Set it in the',
    noTargetLink: 'Update & History',
    geoTitle: 'Geographic Exposure',

    // Assets Tab
    filterAll: 'All',
    searchPlaceholder: 'Search name, ticker, ISIN...',
    allBrokers: 'All brokers',
    btnAddAsset: 'Add Asset',
    filteredCount: 'Filtered',
    filteredAssets: 'assets',
    totalLabel: 'Total',
    colAsset: 'Asset',
    colBroker: 'Broker',
    colPosition: 'Position / Prices',
    colValue: 'Value',
    colPnl: 'P&L',
    colWeight: 'Weight',
    colInfoPac: 'Info / DCA',
    colActions: 'Actions',
    noAssetsMatch: 'No assets match the current filters.',
    countervalue: 'Total value',
    avgPriceShort: 'Avg',
    invShort: 'Inv',
    couponLabel: 'Coupon',
    divLabel: 'Div',
    editAssetTitle: 'Edit asset',
    deleteAssetTitle: 'Delete asset',
    confirmDeleteAsset: 'Delete this asset from the portfolio (and all snapshots and DCA plans)?',

    // Asset Modal
    modalEditAsset: 'Edit Asset',
    modalNewAsset: 'New Asset',
    fieldAssetName: 'Asset Name *',
    fieldCategory: 'Category *',
    fieldBroker: 'Broker / Bank *',
    fieldCurrency: 'Currency',
    fieldTicker: 'Ticker (optional)',
    fieldCurrentSnapshotValue: 'Value in current snapshot',
    modeQuotes: 'Units & Prices',
    modeFromValue: 'From Current Value',
    modeTotal: 'Total Value Only',
    fieldQty: 'Quantity',
    fieldBuyPrice: 'Buy Price',
    fieldCurrentPrice: 'Current Price',
    fieldCurrentValue: 'Current Value',
    fieldInvestedOpt: 'Invested Capital (opt.)',
    fieldIncomeReceived: 'Coupons / Income received (in cash, opt.)',
    incomeReceivedHint:
      'Total net coupons or dividends already paid into your cash account: added to the asset P&L without double-counting cash.',
    lblIncomeShort: 'Income',
    pnlCapitalShort: 'Cap',
    pnlIncomeShort: 'Inc',
    includesIncomeNote: 'Includes {amount} coupons/income',
    btnFetchPrice: 'Fetch price',
    fetchingPrice: 'Fetching...',
    priceFetchedMsg: 'Price found: {price} ({symbol} · {source})',
    priceNotFoundMsg: 'Price not found for "{ticker}". Try adding exchange suffix (e.g. VWCE.DE or SWDA.MI).',
    calculatedQtyPreview: 'Calculated & saved units',
    calculatedInvestedPreview: 'Est. invested',
    fromValueHint: 'Units are calculated as Current Value ÷ Current Price and saved in the snapshot.',
    btnRefreshPrices: 'Refresh prices',
    refreshingPrices: 'Refreshing...',
    pricesUpdatedBanner: 'Updated {ok}/{total} live prices',
    pricesNoneFound: 'No prices updated (check tickers).',
    pricesNoTickers: 'No assets with a ticker to refresh.',
    optionalDetails: 'Optional details (ISIN, region, TER, yields, maturity)',
    fieldRegion: 'Region',
    fieldSector: 'Sector',
    fieldApy: 'APY / Interest (%)',
    fieldDividend: 'Dividend (%)',
    fieldCoupon: 'Coupon (%)',
    fieldMaturity: 'Maturity',
    fieldCustomReturn: 'Custom expected return (%)',
    placeholderDefaultCategory: 'Category default',
    btnCancel: 'Cancel',
    btnSaveAsset: 'Save Asset',

    // Projections Tab
    pacTitle: 'Recurring Investments (DCA)',
    pacDesc:
      'Each DCA plan is linked to a specific asset and automatically feeds growth forecasts using its category return.',
    perMonthSpaced: '/ month',
    perYearSpaced: '/ year',
    pacEmpty: 'No recurring plans yet. Add one below to automate growth projections.',
    removePacTitle: 'Remove plan',
    fieldAmount: 'Amount',
    fieldFrequency: 'Frequency',
    btnAddPac: 'Add Plan',
    simParamsTitle: 'Forecast Parameters',
    includePacLabel: 'Include configured DCA plans',
    horizonLabel: 'Time horizon',
    yearsUnit: 'years',
    inflationLabel: 'Estimated annual inflation',
    extraContribLabel: 'Extra simulated contribution',
    expectedReturnsDesc: 'Expected annual return by category (saved in JSON):',
    projEstimatedValue: 'Estimated Value',
    projRange: 'Range',
    projRealValue: "Real Value (today's purchasing power)",
    projNetInflation: 'Net of {rate}% annual inflation',
    projTotalContributed: 'Total Capital Contributed',
    projMonthlyContrib: 'Monthly contribution',
    projCompoundGain: 'Compound Growth',
    projMultiplier: 'Capital multiplier',
    projChartTitle: 'Growth Projection ({years} years)',
    scenarioOptimistic: 'Optimistic Scenario',
    scenarioBaseNominal: 'Base Scenario (Nominal)',
    scenarioBaseReal: 'Base Scenario (Real)',
    scenarioPessimistic: 'Conservative Scenario',
    scenarioContributed: 'Contributed Capital',
    legendOptimistic: 'Optimistic',
    legendBase: 'Base',
    legendBaseReal: 'Base (Real)',
    legendPessimistic: 'Conservative',
    legendContributed: 'Contributed',
    projectedMixTitle: 'Projected Allocation in {year} (Base Scenario)',

    // Snapshots Tab
    snapRecorderTitle: 'Record or Update Snapshot',
    snapRecorderDesc:
      'Pre-filled from your latest snapshot: update only changed prices, quantities, or balances and save.',
    btnSaveSnapshot: 'Save Snapshot',
    snapSavedMsg: 'Snapshot for {date} saved! Remember to export your updated JSON.',
    colActive: 'Active',
    colMode: 'Mode',
    colValuesNative: 'Values (in asset currency)',
    modeBalance: 'Balance',
    modeQuotesShort: 'Units',
    lblQtyShort: 'Qty',
    lblBuyShort: 'Buy',
    lblCurrentShort: 'Now',
    lblTotalShort: 'Total',
    lblInvestedShort: 'Invested',
    snapHistoryTitle: 'Snapshot History',
    positionsCount: 'positions',
    btnEdit: 'Edit',
    deleteSnapTitle: 'Delete snapshot',
    confirmDeleteSnap: 'Delete snapshot for {date}?',
    settingsTitle: 'Settings & Target Allocation',
    fieldPortfolioName: 'Portfolio Name',
    fieldBaseCurrency: 'Base Currency',
    targetAllocationPct: 'Target Allocation (%)',
    btnDownloadUpdatedJson: 'Download Updated JSON',
    jsonPreviewSummary: 'Minimal JSON Preview (ready for export)',
  },
};

export type Translations = typeof translations.it;

interface I18nContextValue {
  lang: Language;
  locale: string;
  setLang: (lang: Language) => void;
  t: Translations;
  aiPrompt: string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function detectInitialLang(): Language {
  try {
    const saved = localStorage.getItem('portfolio_lang');
    if (saved === 'it' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('it')) {
    return 'it';
  }
  return 'en';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(detectInitialLang);

  const setLang = (next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem('portfolio_lang', next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const locale = LANGUAGES.find((l) => l.code === lang)?.locale ?? 'it-IT';

  return (
    <I18nContext.Provider
      value={{
        lang,
        locale,
        setLang,
        t: translations[lang],
        aiPrompt: AI_PROMPTS[lang],
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

export const LanguageSwitcher: React.FC = () => {
  const { lang, setLang } = useI18n();
  return (
    <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5 text-[11px] font-semibold">
      {LANGUAGES.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code)}
          className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
            lang === l.code
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
};
