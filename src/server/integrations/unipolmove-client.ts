import { randomUUID } from "node:crypto";

const BASE = "https://www.unipolmove.it";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

// IBM API Connect client credentials published in the public SPA environment.json.
// They are not user secrets, but the provider may rotate them.
export const UNIPOLMOVE_US_CLIENT_ID = "035c8aa2-51fd-4f44-8d87-9535a1d4f8b6";
export const UNIPOLMOVE_US_CLIENT_SECRET =
  "Y1oO6hC0oQ5fC3wL5bL6qB5oE8jN5mD0dL1jC5pC0iW5jR7mL6";
export const UNIPOLMOVE_TENANT =
  "5bad72249da045345ead3a3e3f57272f00d792cd016d6a879b345ce448efb88f";

const LOGIN_REFERER = `${BASE}/app/login`;
const POST_SALES_REFERER = `${BASE}/app/post-vendita/homepage/home`;

const CONTRACTS_PATH = "/api/us/prv/tpd/telepedaggio-us/vendita/v3/catalogo/widget?isCompany=PF";

export class UnipolmoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnipolmoveError";
  }
}

export class UnipolmoveAuthError extends UnipolmoveError {
  constructor(message = "UnipolMove login failed") {
    super(message);
    this.name = "UnipolmoveAuthError";
  }
}

export interface UnipolmoveContract {
  idContratto: string;
  stato?: string;
  tipo?: string;
  tipoOfferta?: string;
  targhe: { idDispositivo?: string; targa?: string; tipologia?: string }[];
}

export interface UnipolmoveInvoice {
  numeroFattura: string;
  importo?: string | number;
  stato?: string;
  idDocumento?: string;
  dataFattura?: string;
  dataGenerazionePdfFattura?: string;
  meseCompetenzaFattura?: string;
  contractId?: string;
}

export interface UnipolmovePdf {
  bytes: Buffer;
  filename: string | null;
}

export interface UnipolmoveClient {
  login(): Promise<void>;
  listContracts(): Promise<UnipolmoveContract[]>;
  listInvoices(contractId: string): Promise<UnipolmoveInvoice[]>;
  downloadInvoicePdf(contractId: string, idDocumento: string): Promise<UnipolmovePdf>;
}

class CookieJar {
  private cookies = new Map<string, string>();

  absorb(response: Response): void {
    const headers = response.headers as Headers & { getSetCookie?: () => string[] };
    for (const raw of headers.getSetCookie?.() ?? []) {
      const pair = raw.split(";")[0];
      const index = pair.indexOf("=");
      if (index > 0) {
        this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
      }
    }
  }

  header(): string {
    return Array.from(this.cookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function optionalString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

export function parseUnipolmoveContracts(payload: unknown): UnipolmoveContract[] {
  const body = asRecord(payload);
  const list = body?.contratti;
  if (!Array.isArray(list)) {
    throw new UnipolmoveError("contracts: unexpected response shape");
  }
  const contracts: UnipolmoveContract[] = [];
  for (const item of list) {
    const record = asRecord(item);
    const idContratto = optionalString(record?.idContratto)?.trim();
    if (!record || !idContratto) continue;
    const plates = Array.isArray(record.targhe) ? record.targhe : [];
    contracts.push({
      idContratto,
      stato: optionalString(record.stato),
      tipo: optionalString(record.tipo),
      tipoOfferta: optionalString(record.tipoOfferta),
      targhe: plates
        .map((plate) => asRecord(plate))
        .filter((plate): plate is Record<string, unknown> => Boolean(plate))
        .map((plate) => ({
          idDispositivo: optionalString(plate.idDispositivo),
          targa: optionalString(plate.targa),
          tipologia: optionalString(plate.tipologia),
        })),
    });
  }
  return contracts;
}

export function parseUnipolmoveInvoiceList(payload: unknown): UnipolmoveInvoice[] {
  const body = asRecord(payload);
  const list = body?.invoiceList;
  if (!Array.isArray(list)) {
    throw new UnipolmoveError("invoices: unexpected response shape");
  }
  const invoices: UnipolmoveInvoice[] = [];
  for (const item of list) {
    const record = asRecord(item);
    const numeroFattura = optionalString(record?.numeroFattura)?.trim();
    if (!record || !numeroFattura) continue;
    invoices.push({
      numeroFattura,
      importo:
        typeof record.importo === "number" || typeof record.importo === "string"
          ? record.importo
          : undefined,
      stato: optionalString(record.stato),
      idDocumento: optionalString(record.idDocumento),
      dataFattura: optionalString(record.dataFattura),
      dataGenerazionePdfFattura: optionalString(record.dataGenerazionePdfFattura),
      meseCompetenzaFattura: optionalString(record.meseCompetenzaFattura),
    });
  }
  return invoices;
}

export function parseUnipolmoveAmountMinor(value: unknown): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.round(value * 100);
  }
  if (typeof value !== "string") return 0;
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0;
  return Math.round(Number(normalized) * 100);
}

export function normalizeUnipolmoveDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export function competenceMonthLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})$/);
  return match ? `${match[2]}/${match[1]}` : null;
}

export function endOfCompetenceMonth(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  // Day 0 of the next month in UTC is the last day of the competence month.
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

export function resolveUnipolmoveExpenseDate(invoice: UnipolmoveInvoice): string | null {
  return (
    endOfCompetenceMonth(invoice.meseCompetenzaFattura) ??
    normalizeUnipolmoveDate(invoice.dataFattura) ??
    null
  );
}

export function buildUnipolmoveInvoiceDescription(invoice: UnipolmoveInvoice): string {
  const issueDate = normalizeUnipolmoveDate(invoice.dataFattura);
  const label =
    competenceMonthLabel(invoice.meseCompetenzaFattura) ??
    competenceMonthLabel(issueDate ? issueDate.slice(0, 7) : null) ??
    invoice.numeroFattura;
  return `UnipolMove – Pedaggio ${label}`;
}

/** The provider returns `idDocumento` wrapped in braces; encode them in the path. */
export function buildUnipolmoveInvoicePdfUrl(contractId: string, idDocumento: string): string {
  return (
    `${BASE}/api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/` +
    `${encodeURIComponent(contractId)}/fatture/id/${encodeURIComponent(idDocumento)}`
  );
}

function pdfFilenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const match = disposition.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? null;
}

export class UnipolmoveHttpClient implements UnipolmoveClient {
  private readonly jar = new CookieJar();

  constructor(
    private readonly username: string,
    private readonly password: string
  ) {}

  private async request(url: string, init: RequestInit = {}, timeoutMs = 120_000): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("user-agent", USER_AGENT);
    if (!headers.has("accept")) {
      headers.set("accept", "application/json, application/pdf, application/octet-stream, */*");
    }
    headers.set("accept-language", "it-IT,it;q=0.9,en;q=0.8");
    headers.set("x-unipol-requestid", randomUUID());
    headers.set("x-unipol-sequenceid", "0");
    headers.set("x-unipol-canale", "WEB");
    const cookie = this.jar.header();
    if (cookie) headers.set("cookie", cookie);
    const response = await fetch(url, {
      ...init,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    this.jar.absorb(response);
    return response;
  }

  private async apiGet(path: string, headers: Record<string, string>, what: string): Promise<unknown> {
    const response = await this.request(`${BASE}${path}`, { headers });
    if (response.status !== 200) {
      throw new UnipolmoveError(`${what}: HTTP ${response.status}`);
    }
    try {
      return await response.json();
    } catch {
      throw new UnipolmoveError(`${what}: invalid JSON response`);
    }
  }

  async login(): Promise<void> {
    const response = await this.request(`${BASE}/login`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        referer: LOGIN_REFERER,
      },
      body: new URLSearchParams({
        username: this.username,
        password: this.password,
      }).toString(),
    });
    if (response.status !== 200) {
      throw new UnipolmoveAuthError(`login: HTTP ${response.status}`);
    }
    if (!this.jar.header()) {
      throw new UnipolmoveAuthError("login did not return session cookies");
    }
  }

  async listContracts(): Promise<UnipolmoveContract[]> {
    const payload = await this.apiGet(
      CONTRACTS_PATH,
      {
        referer: LOGIN_REFERER,
        "x-ibm-client-id": UNIPOLMOVE_US_CLIENT_ID,
        "x-ibm-client-secret": UNIPOLMOVE_US_CLIENT_SECRET,
        "x-unipol-tenant": UNIPOLMOVE_TENANT,
      },
      "contracts"
    );
    return parseUnipolmoveContracts(payload);
  }

  async listInvoices(contractId: string): Promise<UnipolmoveInvoice[]> {
    const path = `/api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/${encodeURIComponent(
      contractId
    )}/fatture`;
    const payload = await this.apiGet(
      path,
      {
        referer: POST_SALES_REFERER,
        "x-ibm-client-id": UNIPOLMOVE_US_CLIENT_ID,
        "x-ibm-client-secret": UNIPOLMOVE_US_CLIENT_SECRET,
      },
      "invoices"
    );
    return parseUnipolmoveInvoiceList(payload);
  }

  async downloadInvoicePdf(contractId: string, idDocumento: string): Promise<UnipolmovePdf> {
    const response = await this.request(buildUnipolmoveInvoicePdfUrl(contractId, idDocumento), {
      headers: {
        referer: POST_SALES_REFERER,
        accept: "application/pdf, application/octet-stream, */*",
        "x-ibm-client-id": UNIPOLMOVE_US_CLIENT_ID,
        "x-ibm-client-secret": UNIPOLMOVE_US_CLIENT_SECRET,
      },
    });
    if (response.status !== 200) {
      throw new UnipolmoveError(`download invoice: HTTP ${response.status}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
      throw new UnipolmoveError("download invoice: response is not a PDF");
    }
    return {
      bytes,
      filename: pdfFilenameFromDisposition(response.headers.get("content-disposition")),
    };
  }
}
