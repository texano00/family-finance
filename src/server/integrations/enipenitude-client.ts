import { randomBytes } from "node:crypto";

export const ENIPLENITUDE_GIGYA_API_KEY = "4_QsDZw2Yu7M9yCRldyBrBhg";
const GIGYA_BASE = "https://login.eniplenitude.com";
const PORTAL_BASE = "https://eniplenitude.com";
const API_BASE = `${PORTAL_BASE}/serviceDAp`;
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
const GIGYA_COOKIE = `glt_${ENIPLENITUDE_GIGYA_API_KEY}`;

export class EniPlenitudeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EniPlenitudeError";
  }
}

export interface EniPlenitudeBill {
  numeroBolletta: string;
  idFattura?: string;
  emissione?: string;
  scadenza?: string;
  importo?: number | string;
  periodoCompetenzaFatture?: string;
  statoPagamento?: string;
}

export interface EniPlenitudePdf {
  bytes: Buffer;
  filename: string | null;
}

export interface EniPlenitudeClient {
  login(): Promise<void>;
  listBills(): Promise<EniPlenitudeBill[]>;
  downloadPdf(numeroBolletta: string): Promise<EniPlenitudePdf>;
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

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }

  header(): string {
    return Array.from(this.cookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }
}

function riskContext(userAgent: string): string {
  const now = new Date();
  const time = now.toLocaleTimeString("en-US", { hour12: true });
  return JSON.stringify({
    b0: 3106,
    b1: [1, 18, 32, 26],
    b2: 4,
    b3: [],
    b4: 2,
    b5: 1,
    b6: userAgent,
    b7: [
      { name: "PDF Viewer", filename: "internal-pdf-viewer", length: 2 },
      { name: "Chrome PDF Viewer", filename: "internal-pdf-viewer", length: 2 },
      { name: "Chromium PDF Viewer", filename: "internal-pdf-viewer", length: 2 },
      { name: "Microsoft Edge PDF Viewer", filename: "internal-pdf-viewer", length: 2 },
      { name: "WebKit built-in PDF", filename: "internal-pdf-viewer", length: 2 },
    ],
    b8: time.replace(/^0/, ""),
    b9: -new Date().getTimezoneOffset(),
    b10: { state: "prompt" },
    b11: false,
    b12: { charging: true, chargingTime: null, dischargingTime: null, level: 0.53 },
    b13: [10, "1920|1080|24", false, true],
  });
}

function logHash(): string {
  return randomBytes(16).toString("base64");
}

async function jsonOrThrow(
  response: Response,
  what: string
): Promise<Record<string, unknown>> {
  const clone = response.clone();
  try {
    const body = (await response.json()) as Record<string, unknown>;
    if (!response.ok && body && typeof body === "object" && !("errorCode" in body)) {
      throw new EniPlenitudeError(`${what}: HTTP ${response.status}`);
    }
    return body;
  } catch (error) {
    if (error instanceof EniPlenitudeError) throw error;
    const text = await clone.text().catch(() => "");
    throw new EniPlenitudeError(
      `${what}: HTTP ${response.status}, non-JSON body: ${text.slice(0, 200)}`
    );
  }
}

export class EniPlenitudeHttpClient implements EniPlenitudeClient {
  private readonly jar = new CookieJar();
  private gmid: string | null = null;
  private ucid: string | null = null;
  private gmidTicket: string | null = null;
  private codiceConto: string | null = null;

  constructor(
    private readonly username: string,
    private readonly password: string
  ) {}

  private async request(url: string, init: RequestInit = {}, timeoutMs = 60_000): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("user-agent", USER_AGENT);
    headers.set("accept", "application/json, text/plain, */*");
    headers.set("accept-language", "it-IT,it;q=0.9,en;q=0.8");
    const cookie = this.jar.header();
    if (cookie) headers.set("cookie", cookie);
    const response = await fetch(url, {
      ...init,
      headers,
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    this.jar.absorb(response);
    return response;
  }

  private async gigya(
    method: "GET" | "POST",
    path: string,
    input: { params?: Record<string, string>; data?: Record<string, string> } = {}
  ): Promise<Record<string, unknown>> {
    const device: Record<string, string> = {};
    if (this.gmid) device.gmid = this.gmid;
    if (this.ucid) device.ucid = this.ucid;
    if (this.gmidTicket) device.gmidTicket = this.gmidTicket;
    const headers = { origin: PORTAL_BASE, referer: `${PORTAL_BASE}/` };

    if (method === "GET") {
      const params = new URLSearchParams({ ...(input.params ?? {}), ...device });
      const response = await this.request(`${GIGYA_BASE}${path}?${params.toString()}`, {
        headers,
      });
      return jsonOrThrow(response, path);
    }

    const body = new URLSearchParams({ ...(input.data ?? {}), ...device });
    const response = await this.request(`${GIGYA_BASE}${path}`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    return jsonOrThrow(response, path);
  }

  private async api(
    method: "GET" | "POST",
    path: string,
    options: {
      params?: Record<string, string>;
      jsonBody?: unknown;
      extraHeaders?: Record<string, string>;
      referer?: string;
    } = {}
  ): Promise<Response> {
    const params = new URLSearchParams({
      channel: "PORTAL",
      logHash: logHash(),
      ...(options.params ?? {}),
    });
    const headers: Record<string, string> = {
      referer: options.referer ?? `${PORTAL_BASE}/my-eni/home`,
      origin: PORTAL_BASE,
      ...(options.extraHeaders ?? {}),
    };
    if (options.jsonBody !== undefined) headers["content-type"] = "application/json";
    return this.request(`${API_BASE}${path}?${params.toString()}`, {
      method,
      headers,
      body: options.jsonBody !== undefined ? JSON.stringify(options.jsonBody) : undefined,
    });
  }

  async login(): Promise<void> {
    const ids = await this.gigya("GET", "/socialize.getIDs", {
      params: {
        APIKey: ENIPLENITUDE_GIGYA_API_KEY,
        sdk: "js_latest",
        pageURL: `${PORTAL_BASE}/my-eni`,
        sdkBuild: "2491",
        format: "json",
        httpStatusCodes: "true",
        includeTicket: "true",
      },
    });
    if (Number(ids.errorCode) !== 0 || !ids.gmid) {
      throw new EniPlenitudeError(
        `socialize.getIDs failed: errorCode=${String(ids.errorCode)} ${String(
          ids.errorDetails ?? ids.statusReason ?? ""
        )}`
      );
    }
    this.gmid = String(ids.gmid);
    this.ucid = ids.ucid ? String(ids.ucid) : null;
    this.gmidTicket = ids.gmidTicket ? String(ids.gmidTicket) : null;

    const loginBody = await this.gigya("POST", "/accounts.login", {
      data: {
        loginID: this.username,
        password: this.password,
        sessionExpiration: "3000",
        targetEnv: "jssdk",
        include: "profile,data,emails,subscriptions,preferences,id_token,",
        includeUserInfo: "true",
        loginMode: "standard",
        lang: "it",
        riskContext: riskContext(USER_AGENT),
        APIKey: ENIPLENITUDE_GIGYA_API_KEY,
        source: "showScreenSet",
        sdk: "js_latest",
        authMode: "cookie",
        pageURL: `${PORTAL_BASE}/my-eni`,
        sdkBuild: "2491",
        format: "json",
      },
    });
    if (Number(loginBody.errorCode) !== 0) {
      throw new EniPlenitudeError(
        `accounts.login failed: errorCode=${String(loginBody.errorCode)} ${String(
          loginBody.errorDetails ?? loginBody.statusReason ?? ""
        )}`
      );
    }

    const loginToken = this.jar.get(GIGYA_COOKIE);
    if (!loginToken) throw new EniPlenitudeError("no Gigya session cookie after login");
    const jwtBody = await this.gigya("POST", "/accounts.getJWT", {
      data: {
        APIKey: ENIPLENITUDE_GIGYA_API_KEY,
        sdk: "js_latest",
        authMode: "cookie",
        pageURL: `${PORTAL_BASE}/my-eni`,
        sdkBuild: "2491",
        format: "json",
        login_token: loginToken,
      },
    });
    if (Number(jwtBody.errorCode) !== 0 || typeof jwtBody.id_token !== "string") {
      throw new EniPlenitudeError(
        `accounts.getJWT failed: errorCode=${String(jwtBody.errorCode)}`
      );
    }
    const jwt = jwtBody.id_token;

    const socialResponse = await this.api("POST", "/api/registrazioneServices/socialAuth", {
      jsonBody: { jwt },
      referer: `${PORTAL_BASE}/my-eni`,
    });
    const socialBody = await jsonOrThrow(socialResponse, "socialAuth");
    if (String(socialBody.code) !== "200" || !Array.isArray(socialBody.data) || !socialBody.data[0]) {
      throw new EniPlenitudeError(`socialAuth failed: ${JSON.stringify(socialBody).slice(0, 300)}`);
    }

    const jweResponse = await this.api("GET", "/api/c360/getJwe", {
      extraHeaders: { jwt },
      referer: `${PORTAL_BASE}/my-eni`,
    });
    const jweBody = await jsonOrThrow(jweResponse, "getJwe");
    if (!jweBody.jwe) {
      throw new EniPlenitudeError(`getJwe failed: ${JSON.stringify(jweBody).slice(0, 300)}`);
    }

    const initResponse = await this.api("GET", "/api/c360/init");
    const initBody = await jsonOrThrow(initResponse, "init");
    if (!initBody.codiceContoDefault) {
      throw new EniPlenitudeError(`init failed: ${JSON.stringify(initBody).slice(0, 300)}`);
    }
    this.codiceConto = String(initBody.codiceContoDefault);
  }

  async listBills(): Promise<EniPlenitudeBill[]> {
    if (!this.codiceConto) throw new EniPlenitudeError("call login() first");
    const response = await this.api(
      "GET",
      `/c360/api/conti/${encodeURIComponent(this.codiceConto)}/bollette`
    );
    const body = await jsonOrThrow(response, "bollette");
    if (!Array.isArray(body.bollette)) {
      throw new EniPlenitudeError(`bollette: unexpected body ${JSON.stringify(body).slice(0, 300)}`);
    }
    return body.bollette as EniPlenitudeBill[];
  }

  async downloadPdf(numeroBolletta: string): Promise<EniPlenitudePdf> {
    if (!this.codiceConto) throw new EniPlenitudeError("call login() first");
    const response = await this.api(
      "GET",
      `/c360/api/conti/${encodeURIComponent(this.codiceConto)}/download-doc-pdf`,
      {
        params: { numeroFattura: numeroBolletta },
        referer: `${PORTAL_BASE}/my-eni/bollette/dettaglio-bolletta?numeroBolletta=${encodeURIComponent(
          numeroBolletta
        )}`,
      }
    );
    if (response.status !== 200) {
      throw new EniPlenitudeError(`download ${numeroBolletta}: HTTP ${response.status}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
      throw new EniPlenitudeError(`download ${numeroBolletta}: response is not a PDF`);
    }
    const disposition = response.headers.get("content-disposition") ?? "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    return { bytes, filename: match?.[1] ?? null };
  }
}

export function parseDdMmYyyyToISO(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

export function monthYearFromDdMmYyyy(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.trim().match(/^\d{2}\/(\d{2})\/(\d{4})$/);
  return match ? `${match[1]}/${match[2]}` : null;
}

export function billingPeriodLabel(period: string | null | undefined): string | null {
  if (!period) return null;
  const parts = period.split("-").map((part) => part.trim());
  if (parts.length !== 2) return null;
  const start = monthYearFromDdMmYyyy(parts[0]);
  const end = monthYearFromDdMmYyyy(parts[1]);
  if (!start || !end) return null;
  return start === end ? start : `${start}–${end}`;
}

export function parseBillAmountMinor(value: unknown): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.round(value * 100);
  }
  if (typeof value !== "string") return 0;
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0;
  return Math.round(Number(normalized) * 100);
}

export function buildBillDescription(bill: EniPlenitudeBill): string {
  const label =
    billingPeriodLabel(bill.periodoCompetenzaFatture) ??
    monthYearFromDdMmYyyy(bill.emissione) ??
    monthYearFromDdMmYyyy(bill.scadenza) ??
    bill.numeroBolletta;
  return `Eni Plenitude – Bolletta ${label}`;
}
