const PORTAL_BASE = "https://www.coopalleanza3-0.it";
const RECEIPTS_URL = `${PORTAL_BASE}/authentication/dashboard/scontrini-digitali.html`;
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";

export class CoopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoopError";
  }
}

export class CoopSessionExpiredError extends CoopError {
  constructor() {
    super("session expired (redirected to login)");
    this.name = "CoopSessionExpiredError";
  }
}

export interface CoopReceipt {
  id: string | null;
  transactionId: string | null;
  userId: string | null;
  receiptDateRaw: string | null;
  raw: string;
}

export interface CoopReceiptPdf {
  bytes: Buffer;
  filename: string | null;
}

export interface CoopAlleanzaClient {
  listReceipts(): Promise<CoopReceipt[]>;
  downloadPdf(receiptId: string, transactionId: string): Promise<CoopReceiptPdf>;
}

function attr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\s${name}=["']([^"']*)["']`));
  return match ? match[1] : null;
}

function stripTags(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extracts the server-rendered receipt list. The page contains both desktop and mobile
 * markup, so duplicates are removed by (data-id, data-id-transazione).
 */
export function parseCoopReceiptsHtml(html: string): CoopReceipt[] {
  const receipts: CoopReceipt[] = [];
  const seen = new Set<string>();
  const pattern =
    /<(?:div|tr|li)[^>]*class="[^"]*scontrini-list-item[^"]*"[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    const tag = match[0];
    const id = attr(tag, "data-id");
    const transactionId = attr(tag, "data-id-transazione");
    const userId = attr(tag, "data-userid");
    const receiptDateRaw = attr(tag, "data-date-scontrino");
    const key = `${id ?? ""}|${transactionId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const segment = html.slice(match.index + tag.length, match.index + tag.length + 4000);
    receipts.push({
      id,
      transactionId,
      userId,
      receiptDateRaw,
      raw: stripTags(segment).slice(0, 300),
    });
  }
  return receipts;
}

export function parseCoopReceiptDate(receiptDateRaw: string | null | undefined): string | null {
  if (!receiptDateRaw) return null;
  const match = receiptDateRaw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

export function parseItalianAmountMinor(value: string): number {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0;
  return Math.round(Number(normalized) * 100);
}

export function parseCoopReceiptAmountMinor(raw: string): number {
  const match = raw.match(/(\d{1,3}(?:\.\d{3})*,\d{2})\s*€/);
  return match ? parseItalianAmountMinor(match[1]) : 0;
}

export function parseCoopReceiptStore(raw: string): string | null {
  const text = raw.trim();
  if (/^\d{2}\/\d{2}\/\d{4}/.test(text)) return "Negozio non disponibile";
  const match = text.match(/^(.+?)\s+\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/);
  if (!match) return null;
  const store = match[1].trim();
  return store.length > 0 ? store : null;
}

export function buildCoopReceiptDescription(
  store: string | null,
  receiptDateISO: string | null
): string {
  const dateLabel = receiptDateISO
    ? `${receiptDateISO.slice(8, 10)}/${receiptDateISO.slice(5, 7)}/${receiptDateISO.slice(0, 4)}`
    : "data sconosciuta";
  if (store && store !== "Negozio non disponibile") {
    return `Coop Alleanza – ${store} – ${dateLabel}`;
  }
  return `Coop Alleanza – Scontrino ${dateLabel}`;
}

/** Accepts .coop-session.json contents, a JSON map, or a Cookie header line. */
export function normalizeCoopSessionInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new CoopError("COOP_SESSION_INVALID");

  let pairs: [string, string][] = [];
  try {
    if (trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) throw new CoopError("COOP_SESSION_INVALID");
      pairs = parsed
        .filter(
          (item): item is { name: string; value: string; domain?: string } =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).name === "string" &&
            typeof (item as Record<string, unknown>).value === "string"
        )
        .filter((item) => !item.domain || item.domain.includes("coopalleanza"))
        .map((item) => [item.name, item.value]);
    } else if (trimmed.startsWith("{")) {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      pairs = Object.entries(parsed)
        .filter((entry): entry is [string, string] => typeof entry[1] === "string")
        .map(([name, value]) => [name, value]);
    }
  } catch (error) {
    if (error instanceof CoopError) throw error;
    throw new CoopError("COOP_SESSION_INVALID");
  }

  if (pairs.length === 0 && !trimmed.startsWith("[") && !trimmed.startsWith("{")) {
    for (const part of trimmed.split(";")) {
      const index = part.indexOf("=");
      if (index <= 0) continue;
      const name = part.slice(0, index).trim();
      const value = part.slice(index + 1).trim();
      if (name && value) pairs.push([name, value]);
    }
  }

  if (pairs.length === 0) throw new CoopError("COOP_SESSION_INVALID");
  return pairs.map(([name, value]) => `${name}=${value}`).join("; ");
}

export class CoopAlleanzaHttpClient implements CoopAlleanzaClient {
  constructor(private readonly cookieHeader: string) {}

  private async request(url: URL, timeoutMs = 60_000): Promise<Response> {
    const response = await fetch(url, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "it-IT,it;q=0.9,en;q=0.8",
        referer: RECEIPTS_URL,
        "x-requested-with": "XMLHttpRequest",
        cookie: this.cookieHeader,
      },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.url.includes("/authentication/login")) {
      throw new CoopSessionExpiredError();
    }
    return response;
  }

  async listReceipts(): Promise<CoopReceipt[]> {
    const response = await this.request(new URL(RECEIPTS_URL));
    if (response.status !== 200) {
      throw new CoopError(`receipts page: HTTP ${response.status}`);
    }
    const html = await response.text();
    if (html.includes("authentication/login.html") && !html.includes("scontrini-list-item")) {
      throw new CoopSessionExpiredError();
    }
    const receipts = parseCoopReceiptsHtml(html);
    if (receipts.length === 0) {
      throw new CoopError("no .scontrini-list-item found — the page markup may have changed");
    }
    return receipts;
  }

  async downloadPdf(receiptId: string, transactionId: string): Promise<CoopReceiptPdf> {
    const url = new URL(`${PORTAL_BASE}/scontriniServlet/`);
    url.searchParams.set("operation", "downloadScontrinoPDF");
    url.searchParams.set("ids", receiptId);
    url.searchParams.set("idt", transactionId);
    const response = await this.request(url);
    if (response.status !== 200) {
      throw new CoopError(`download ${receiptId}: HTTP ${response.status}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
      throw new CoopError(`download ${receiptId}: response is not a PDF`);
    }
    const disposition = response.headers.get("content-disposition") ?? "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    return { bytes, filename: match?.[1] ?? `scontrino-${receiptId}.pdf` };
  }
}
