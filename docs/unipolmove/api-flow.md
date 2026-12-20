# UnipolMove (unipolmove.it) — Toll-road bills API flow

Reverse-engineered from a HAR capture of `https://www.unipolmove.it/app/privateArea`
and **validated live** against the production API on 2026-12-20. This document
describes how to programmatically read the toll-road (pedaggio) history: contracts,
invoices (with PDF download) and individual toll movements.

> ⚠️ **Unofficial integration.** Not affiliated with, endorsed by or supported by
> UnipolSai / UnipolMove. Endpoints, client credentials and payloads may change at
> any time. Use only with accounts you are allowed to access and follow the
> provider's terms of service.

## Overview

```
POST /login                                    → session cookies (BigIP / Radware)
GET  /api/.../vendita/v1/contesto-utente       → session check + user profile
GET  /api/.../vendita/v3/catalogo/widget       → contracts (idContratto, plates)
GET  /api/.../post-vendita/v1/contratti/:id/fatture        → invoice list
GET  /api/.../post-vendita/v1/contratti/:id/fatture/id/:docId → invoice PDF
GET  /api/ut/.../v7/contratti/:id/movimenti    → toll movements (paginated)
GET  /api/ut/.../v1/contratti/:id/costiAggregati → aggregated costs
```

All endpoints are on the same origin (`https://www.unipolmove.it`). Authentication
is **cookie-based**: `POST /login` sets `LastMRH_Session` and `MRHSession` cookies
(Radware Bot Manager session), which must be sent on every subsequent request.

## Authentication

### `POST /login`

```
POST https://www.unipolmove.it/login
Content-Type: application/x-www-form-urlencoded
Referer: https://www.unipolmove.it/app/login

username=<urlencoded email>&password=<urlencoded password>
```

- Response: `200` with empty body; session cookies are set via `Set-Cookie`.
- Capture and replay the cookies (`LastMRH_Session`, `MRHSession`) on all
  subsequent calls.
- No reCAPTCHA is required for the login POST itself (the login page loads
  reCAPTCHA for registration flows, not for sign-in).

### Required headers on API calls

| Header | Value | Notes |
| --- | --- | --- |
| `Cookie` | session cookies from login | required |
| `X-UNIPOL-REQUESTID` | random UUID | per-request id |
| `X-UNIPOL-SEQUENCEID` | `0` | |
| `X-UNIPOL-CANALE` | `WEB` | **required** — omitting it makes `catalogo/widget` return 400 |
| `x-ibm-client-id` / `x-ibm-client-secret` | per-API-gateway credentials | see below |
| `x-unipol-tenant` | tenant hash | required on `vendita/*` endpoints |
| `Referer` | app page URL | e.g. `https://www.unipolmove.it/app/post-vendita/homepage/home` |
| `User-Agent` | browser UA | |

### IBM API Connect client credentials

The gateway routes are grouped by prefix and each group has its own client
id/secret pair (published in the SPA's `environment.json`):

| Prefix | Endpoint family | client id | client secret |
| --- | --- | --- | --- |
| `us/prv` | telepedaggio (contracts, invoices) | `035c8aa2-51fd-4f44-8d87-9535a1d4f8b6` | `Y1oO6hC0oQ5fC3wL5bL6qB5oE8jN5mD0dL1jC5pC0iW5jR7mL6` |
| `ut/prv` (mobility) | movimenti, costiAggregati | `745f1112781475e26fc8f01b5c00a544` | `e6868bc7fa7695c5f3e3c416dd85a5c2` |
| `ut/prv` (bff) | domains, normalization | `5df10627-961f-49ed-b7be-430c050a2a10` | `S7iJ0eK7uJ8uH8iX5lX2wI0kE5mR2jK3dS4bW0eO6uF0lW7nB0` |
| `ut/pub` | public bff | `0d8ec856-c1cf-4155-81a8-56c991512913` | `uF3sP4nP3cE4uB7iS5wY4wO3cK6yG2xH5mQ0tQ0gV0lY8xT2bG` |

Tenant header value: `5bad72249da045345ead3a3e3f57272f00d792cd016d6a879b345ce448efb88f`.

> These credentials are static values embedded in the public SPA bundle; they are
> not user secrets, but they may be rotated by the provider.

## Step 1 — Session check (optional)

```
GET /api/us/prv/tpd/telepedaggio-us/vendita/v1/contesto-utente
x-ibm-client-id/secret: us/prv pair
x-unipol-tenant: <tenant>
Referer: https://www.unipolmove.it/app/login
```

Response (200):

```json
{
  "tipo": "PF",
  "statoAccount": "REGISTRATO",
  "nome": "YURI",
  "cognome": "BACCIARINI",
  "email": "user@example.com",
  "cf": "...",
  "partyId": "6488173"
}
```

Useful to verify the session is alive before doing work.

## Step 2 — Contracts

```
GET /api/us/prv/tpd/telepedaggio-us/vendita/v3/catalogo/widget?isCompany=PF
x-ibm-client-id/secret: us/prv pair
x-unipol-tenant: <tenant>
X-UNIPOL-CANALE: WEB
Referer: https://www.unipolmove.it/app/login
```

Response (200):

```json
{
  "nuovoAcquisto": true,
  "contratti": [
    {
      "idContratto": "P000254149",
      "dataAttivazione": "2022-08-09T08:21:40.013Z",
      "tipo": "PRIVATO",
      "stato": "ATTIVO",
      "tipoOfferta": "BASE",
      "targhe": [
        { "idDispositivo": "55277519", "targa": "GV981GM", "tipologia": "OBU_PRINCIPALE" }
      ]
    }
  ]
}
```

`idContratto` is the key for all invoice/movement endpoints. Iterate over all
contracts to cover every device/plate.

## Step 3 — Invoice list

```
GET /api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/:idContratto/fatture
x-ibm-client-id/secret: us/prv pair
Referer: https://www.unipolmove.it/app/post-vendita/homepage/home
```

Response (200):

```json
{
  "invoiceList": [
    {
      "numeroFattura": "916571714",
      "importo": "38.1",
      "stato": "DA_ADDEBITARE",
      "idDocumento": "{50243AA2-0000-C31B-BEF9-D8F97F728AAA}",
      "dataFattura": "2026-12-01",
      "dataGenerazionePdfFattura": "2026-12-03",
      "meseCompetenzaFattura": "2026-11"
    }
  ]
}
```

Notes:

- `importo` is a decimal string in EUR (e.g. `"38.1"` = 38.10 €).
- `stato`: `DA_ADDEBITARE` (pending charge) or `ADDEBITATO` (charged).
- `meseCompetenzaFattura` (`YYYY-MM`) is the **competence month** — the best date
  to book the expense against; fall back to `dataFattura` when absent (older
  invoices omit it).
- `idDocumento` is required to download the PDF. It is present on recent
  invoices; very old ones may omit it (PDF not available).
- There is also a `v2` endpoint (`.../post-vendita/v2/contratti/:id/fatture`) and
  a business variant (`fatture-business`) used for FNC contracts; the `v1`
  endpoint above is sufficient for private contracts.

## Step 4 — Invoice PDF

```
GET /api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/:idContratto/fatture/id/:idDocumento
x-ibm-client-id/secret: us/prv pair
Accept: application/pdf, application/octet-stream, */*
Referer: https://www.unipolmove.it/app/post-vendita/homepage/home
```

- `:idDocumento` must be URL-encoded **including the braces**, e.g.
  `%7B50243AA2-0000-C31B-BEF9-D8F97F728AAA%7D`.
- Response: `200`, `Content-Type: application/octet-stream`, body is the raw PDF
  (`%PDF-1.4` magic), `Content-Disposition: attachment; filename="Document_<contract>_<invoice>.pdf"`.
- Validated: 293 841 bytes, 6 pages for invoice `916571714`.

> Do **not** use `GET .../fatture/:numeroFattura/pdf` — it returns 404. The
> correct path segment is `fatture/id/:idDocumento`.

## Step 5 — Toll movements

```
GET /api/ut/prv/unipolmove/portale-tlpd/servizi-mobilita/v7/contratti/:idContratto/movimenti
     ?offset=1&limite=999&intervallo=ULTIMO_ANNO&ordinaPer=date-D&statoPagamento=0,1,3,4
x-ibm-client-id/secret: ut/prv mobility pair
X-UNIPOL-CANALE: WEB
Referer: https://www.unipolmove.it/app/post-vendita/homepage/home
```

Query parameters:

| Param | Meaning | Values seen |
| --- | --- | --- |
| `offset` | 1-based page number | `1`, `2`, … |
| `limite` | page size | `10` (UI), `999` works for full export |
| `intervallo` | time window | `ULTIMO_ANNO`, `CUSTOM` (with `dataInizio`/`dataFine`) |
| `ordinaPer` | sort | `date-D` (newest first) |
| `statoPagamento` | payment-state filter | `0,1,3,4` (all non-anomalous states) |

Response (200):

```json
{
  "dispositivi": ["55277519"],
  "listaMovimenti": [ { ... } ],
  "listaNoEntrataMovimenti": [],
  "paginazione": { "limite": "999", "offset": "1", "totaleElementi": "74" },
  "tipologia": ["PA", "PARKINGS"]
}
```

Paginate with `offset = 1, 2, …` until `offset * limite >= totaleElementi`.
Validated: `limite=999` returns all 74 movements in one call.

### Movement payload — highway transit (`tipo: "PA"`)

```json
{
  "dataIngresso": "2026-12-08",
  "dataUscita": "2026-12-08",
  "oraIngresso": "14:54",
  "oraUscita": "16:45",
  "dispositivo": "55277519",
  "inizioTratta": "PORTOGRUARO",
  "fineTratta": "BOLOGNA ARCOVEGGIO",
  "saldo": "19.0",
  "statoSaldo": "DA ADDEBITARE",
  "tipologia": "PA",
  "tipo": "PA",
  "valuta": "EURO",
  "targa": "GV981GM",
  "codiceCaselloEntrata": "100508",
  "codiceCaselloUscita": "100101",
  "totaleNonScontato": "19.0",
  "sconti": [],
  "isAnomaly": false
}
```

### Movement payload — parking (`tipologia: "PARKINGS"`)

```json
{
  "dataIngresso": "2026-02-14",
  "dataUscita": "2026-02-14",
  "nomeStruttura": "Parcheggio Saba Sant'Orsola",
  "descrizioneMovimento": "Ingresso parcheggio: Parcheggio Saba Sant'Orsola",
  "saldo": "3.2",
  "statoSaldo": "ADDEBITATO",
  "movimentoId": "20003151212",
  "numeroFattura": "903154999"
}
```

Notes:

- `saldo` is the amount in EUR as a decimal string.
- `statoSaldo`: `DA ADDEBITARE` (pending) or `ADDEBITATO` (charged).
- Parking movements carry `movimentoId` and `numeroFattura`; highway transits do
  not (they are billed in aggregate on the monthly invoice).
- Anomalous movements are served by a separate endpoint
  (`.../v7/contratti/:id/movimentiAnomali?offset=1&limite=999&onlyAnomalyTransits=true&statoPagamento=0&intervallo=CUSTOM&dataInizio=...&dataFine=...`).

## Step 6 — Aggregated costs (optional)

```
GET /api/ut/prv/unipolmove/portale-tlpd/servizi-mobilita/v1/contratti/:idContratto/costiAggregati
x-ibm-client-id/secret: ut/prv mobility pair
```

```json
{
  "importoTransiti": 44.5,
  "importoScontatoTransiti": 44.5,
  "importoAreaC": 0.0,
  "importoParcheggi": 0.0,
  "importoTraghetti": 0.0
}
```

## Validation results (2026-12-20)

| Step | Endpoint | Result |
| --- | --- | --- |
| Login | `POST /login` | 200, cookies `LastMRH_Session`, `MRHSession` |
| Session check | `contesto-utente` | 200, user profile returned |
| Contracts | `catalogo/widget?isCompany=PF` | 200, 1 contract `P000254149` (ATTIVO, plate GV981GM) |
| Invoices | `post-vendita/v1/contratti/:id/fatture` | 200, 10 invoices |
| Invoice PDF | `fatture/id/:idDocumento` | 200, 293 841 bytes, valid `%PDF-1.4` |
| Movements | `v7/contratti/:id/movimenti?limite=999` | 200, 74 movements, 533.10 € total (73 `PA` + 1 `PARKINGS`) |

### Negative results (do not use)

| Attempted endpoint | Result |
| --- | --- |
| `GET .../fatture/:num/pdf` (+ query variants) | 404 |
| `GET .../fatture/:num/documento|download|stampaPdf|scaricaPdf|generaPdf|visualizzaPdf` | 404 |
| `GET|POST .../documenti/:idDocumento/pdf` | 404 |
| `GET|POST /api/us/prv/gestione-documenti/...` | 404 |
| `POST /api/us/prv/tpd/.../vendita/v2/documenti/download` | 405 (that endpoint is for NORME/PRIVACY docs, not invoices) |
| `catalogo/widget` without `X-UNIPOL-CANALE: WEB` | 400 |

## Reference implementation

A working Node.js probe is kept at `docs/unipolmove/validate-flow.mjs`. Run:

```bash
UNIPOLMOVE_USERNAME="you@example.com" UNIPOLMOVE_PASSWORD='...' \
  node docs/unipolmove/validate-flow.mjs
```

It performs the full flow (login → contracts → invoices → PDF → movements) and
prints the results of each step.

## Integration notes for FamilyFinance

- **Expense mapping**: one expense per invoice (`numeroFattura` as the
  deduplication key), `expenseDate = meseCompetenzaFattura`-end or `dataFattura`,
  description like `UnipolMove – Pedaggio <mese competenza>`, source
  `unipolmove`, PDF stored like the Eni Plenitude bills.
- **Alternative mapping**: one expense per movement (`movimentoId` for parkings;
  for highway transits there is no stable id — use
  `dataUscita|inizioTratta|fineTratta|saldo` as the key). Movements give finer
  detail but highway transits are billed in aggregate, so invoice-level import is
  the safer default.
- **Session lifetime**: the Radware session cookies appear short-lived; re-login
  on each sync (cheap: one POST) rather than persisting cookies.
- **Rate limiting**: keep a small delay between PDF downloads (the web app does
  the same); movements export in a single call.
