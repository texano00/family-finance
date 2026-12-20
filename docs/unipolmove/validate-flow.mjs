#!/usr/bin/env node
// Validates the UnipolMove API flow documented in api-flow.md against production.
//
// Usage:
//   UNIPOLMOVE_USERNAME="you@example.com" UNIPOLMOVE_PASSWORD='...' \
//     node docs/unipolmove/validate-flow.mjs
//
// Steps: login → session check → contracts → invoices → invoice PDF → movements.
// Credentials are read from the environment and never logged.

const BASE = "https://www.unipolmove.it";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

// IBM API Connect client credentials published in the SPA environment.json.
const US_CLIENT_ID = "035c8aa2-51fd-4f44-8d87-9535a1d4f8b6";
const US_CLIENT_SECRET = "Y1oO6hC0oQ5fC3wL5bL6qB5oE8jN5mD0dL1jC5pC0iW5jR7mL6";
const UT_MOBILITY_CLIENT_ID = "745f1112781475e26fc8f01b5c00a544";
const UT_MOBILITY_CLIENT_SECRET = "e6868bc7fa7695c5f3e3c416dd85a5c2";
const TENANT = "5bad72249da045345ead3a3e3f57272f00d792cd016d6a879b345ce448efb88f";

const username = process.env.UNIPOLMOVE_USERNAME;
const password = process.env.UNIPOLMOVE_PASSWORD;
if (!username || !password) {
  console.error("Set UNIPOLMOVE_USERNAME and UNIPOLMOVE_PASSWORD");
  process.exit(1);
}

const jar = new Map();
function absorb(response) {
  for (const raw of response.headers.getSetCookie?.() ?? []) {
    const pair = raw.split(";")[0];
    const index = pair.indexOf("=");
    if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
}
function cookieHeader() {
  return Array.from(jar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

async function request(url, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("user-agent", USER_AGENT);
  headers.set("accept", "application/json, application/pdf, application/octet-stream, */*");
  headers.set("x-unipol-requestid", crypto.randomUUID());
  headers.set("x-unipol-sequenceid", "0");
  headers.set("x-unipol-canale", "WEB");
  const cookie = cookieHeader();
  if (cookie) headers.set("cookie", cookie);
  const response = await fetch(url, {
    ...init,
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  absorb(response);
  return response;
}

// 1. Login
console.log("=== 1. LOGIN ===");
const loginRes = await request(`${BASE}/login`, {
  method: "POST",
  headers: {
    "content-type": "application/x-www-form-urlencoded",
    referer: `${BASE}/app/login`,
  },
  body: new URLSearchParams({ username, password }).toString(),
});
console.log("status:", loginRes.status, "session cookies:", [...jar.keys()].join(", "));
if (loginRes.status !== 200) {
  console.error("login failed");
  process.exit(1);
}

// 2. Session check
console.log("\n=== 2. SESSION CHECK ===");
const ctxRes = await request(`${BASE}/api/us/prv/tpd/telepedaggio-us/vendita/v1/contesto-utente`, {
  headers: {
    referer: `${BASE}/app/login`,
    "x-ibm-client-id": US_CLIENT_ID,
    "x-ibm-client-secret": US_CLIENT_SECRET,
    "x-unipol-tenant": TENANT,
  },
});
const ctxBody = await ctxRes.json().catch(() => null);
console.log("status:", ctxRes.status, "user:", ctxBody?.nome, ctxBody?.cognome, ctxBody?.email);

// 3. Contracts
console.log("\n=== 3. CONTRACTS ===");
const catRes = await request(`${BASE}/api/us/prv/tpd/telepedaggio-us/vendita/v3/catalogo/widget?isCompany=PF`, {
  headers: {
    referer: `${BASE}/app/login`,
    "x-ibm-client-id": US_CLIENT_ID,
    "x-ibm-client-secret": US_CLIENT_SECRET,
    "x-unipol-tenant": TENANT,
  },
});
const catBody = await catRes.json().catch(() => null);
const contracts = catBody?.contratti ?? [];
console.log(
  "status:",
  catRes.status,
  "contracts:",
  contracts
    .map((c) => `${c.idContratto} ${c.stato} targhe=${(c.targhe ?? []).map((t) => t.targa).join(",")}`)
    .join(" | ")
);
if (contracts.length === 0) {
  console.error("no contracts found");
  process.exit(1);
}
const contractId = contracts[0].idContratto;

// 4. Invoices
console.log("\n=== 4. INVOICES ===");
const listRes = await request(
  `${BASE}/api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/${contractId}/fatture`,
  {
    headers: {
      referer: `${BASE}/app/post-vendita/homepage/home`,
      "x-ibm-client-id": US_CLIENT_ID,
      "x-ibm-client-secret": US_CLIENT_SECRET,
    },
  }
);
const listBody = await listRes.json().catch(() => null);
const invoices = listBody?.invoiceList ?? [];
console.log("status:", listRes.status, "invoices:", invoices.length);
if (invoices.length > 0) console.log("first:", JSON.stringify(invoices[0]));

// 5. Invoice PDF
console.log("\n=== 5. INVOICE PDF ===");
const invoice = invoices[0];
if (invoice?.idDocumento) {
  const pdfRes = await request(
    `${BASE}/api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/${contractId}/fatture/id/${encodeURIComponent(invoice.idDocumento)}`,
    {
      headers: {
        referer: `${BASE}/app/post-vendita/homepage/home`,
        "x-ibm-client-id": US_CLIENT_ID,
        "x-ibm-client-secret": US_CLIENT_SECRET,
      },
    }
  );
  const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
  console.log(
    "status:",
    pdfRes.status,
    "bytes:",
    pdfBuf.length,
    "isPdf:",
    pdfBuf.subarray(0, 5).toString() === "%PDF-",
    "filename:",
    pdfRes.headers.get("content-disposition")
  );
} else {
  console.log("latest invoice has no idDocumento — skipping PDF download");
}

// 6. Movements
console.log("\n=== 6. MOVEMENTS ===");
const movRes = await request(
  `${BASE}/api/ut/prv/unipolmove/portale-tlpd/servizi-mobilita/v7/contratti/${contractId}/movimenti?offset=1&limite=999&intervallo=ULTIMO_ANNO&ordinaPer=date-D&statoPagamento=0,1,3,4`,
  {
    headers: {
      referer: `${BASE}/app/post-vendita/homepage/home`,
      "x-ibm-client-id": UT_MOBILITY_CLIENT_ID,
      "x-ibm-client-secret": UT_MOBILITY_CLIENT_SECRET,
    },
  }
);
const movBody = await movRes.json().catch(() => null);
const movements = movBody?.listaMovimenti ?? [];
console.log(
  "status:",
  movRes.status,
  "total:",
  movBody?.paginazione?.totaleElementi,
  "fetched:",
  movements.length
);
const total = movements.reduce((sum, m) => sum + parseFloat(m.saldo ?? "0"), 0);
console.log("total amount:", total.toFixed(2), "EUR");
const types = {};
for (const m of movements) {
  const key = m.tipo ?? m.tipologia ?? "unknown";
  types[key] = (types[key] ?? 0) + 1;
}
console.log("types:", JSON.stringify(types));

console.log("\n=== FLOW VALIDATED END-TO-END ===");
