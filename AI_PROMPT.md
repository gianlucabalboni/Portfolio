# Prompt AI per generare il JSON di Portfolio

Copia il prompt qui sotto in qualsiasi AI (ChatGPT, Gemini, Claude, ecc.) e aggiungi in fondo la descrizione in linguaggio naturale del tuo portafoglio.

---

```text
Agisci come un generatore rigoroso di JSON per l'app "Portfolio".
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
    - "expectedReturn": rendimento annuo atteso % specifico per questo asset (se diverso dal default di categoria)
- "snapshots": array di fotografie cronologiche. L'ultimo snapshot è lo stato attuale. Ogni snapshot ha:
  - "date": "YYYY-MM-DD"
  - "assets": array delle posizioni a quella data:
    - Per strumenti a quote (etf, stock, crypto, bond a quote):
      { "id": <id>, "qty": <quantità>, "buyPrice": <prezzo medio acquisto>, "price": <prezzo attuale> }
      (NON inserire "total" o "invested": vengono ricalcolati!)
    - Per liquidità (cash):
      { "id": <id>, "total": <importo> }
    - Per bond/strumenti di cui si conosce solo il controvalore:
      { "id": <id>, "invested": <capitale investito>, "total": <valore attuale> }
- "recurring" (opzionale): investimenti periodici / PAC:
  [{ "assetId": <id>, "amount": <importo nella valuta dell'asset>, "frequency": "weekly" | "monthly" | "quarterly" | "yearly" }]
- "targetAllocation" (opzionale): percentuali target per categoria (somma 100), es:
  { "cash": 15, "etf": 55, "stock": 10, "bond": 15, "crypto": 5 }
- "projections" (opzionale):
  { "horizonYears": 15, "inflationRate": 2.0, "expectedAnnualReturn": { "cash": 2, "bond": 3.5, "etf": 7, "stock": 8, "crypto": 12 } }

Restituisci SOLO il blocco JSON valido, pronto da salvare come portfolio.json.

Ecco la descrizione del mio portafoglio:
[DESCRIVI QUI I TUOI CONTI, BROKER, ASSET, QUANTITÀ/PREZZI E PAC]
```
