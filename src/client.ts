import type { QlConfig } from "./config.js";

export interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
}

/**
 * Thin client over the Qinglong Open API (/open/*).
 * - Fetches & caches the token via /open/auth/token, refreshes before expiry.
 * - Automatically retries once on 401 (token rotated by the server).
 * - Unwraps the { code, data, message } envelope; returns `data` (or raw text
 *   when the response body is not JSON, e.g. log file contents).
 */
export class QinglongClient {
  private token: string | null = null;
  private expiresAt = 0;

  constructor(private cfg: QlConfig) {}

  async request<T = unknown>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
    const doFetch = async (): Promise<Response> => {
      await this.ensureToken();
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(opts.query ?? {})) {
        if (v !== undefined && v !== "") qs.set(k, String(v));
      }
      if (method === "GET") qs.set("t", String(Date.now())); // cache-buster, mirrors official example
      const url = `${this.cfg.baseUrl}${path}${qs.size ? `?${qs}` : ""}`;

      const headers: Record<string, string> = {
        Accept: "application/json",
        Authorization: `Bearer ${this.token ?? ""}`,
      };
      let body: string | undefined;
      if (opts.body !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(opts.body);
      }

      const res = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
      if (res.status === 401) {
        // token invalid/rotated -> drop cache and let caller retry
        this.token = null;
        this.expiresAt = 0;
      }
      return res;
    };

    let res = await doFetch();
    if (res.status === 401) res = await doFetch();

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${truncate(text)}`);
    }

    let json: any;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      // non-JSON response (log content / script detail) -> return raw text
      return text as unknown as T;
    }
    if (json && typeof json === "object" && "code" in json && json.code !== 200) {
      throw new Error(`API error ${json.code}: ${truncate(json.message ?? JSON.stringify(json))}`);
    }
    return (json && "data" in json ? json.data : json) as T;
  }

  private async ensureToken(): Promise<void> {
    if (this.token && Date.now() / 1000 < this.expiresAt - 60) return;
    if (this.cfg.token) {
      this.token = this.cfg.token;
      return;
    }
    await this.fetchToken();
  }

  private async fetchToken(): Promise<void> {
    const qs = new URLSearchParams({
      client_id: this.cfg.clientId,
      client_secret: this.cfg.clientSecret,
    });
    const url = `${this.cfg.baseUrl}/open/auth/token?${qs}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(this.cfg.timeoutMs) });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json?.code !== 200 || !json?.data?.token) {
      throw new Error(`Failed to obtain token: HTTP ${res.status} ${truncate(JSON.stringify(json))}`);
    }
    this.token = json.data.token;
    this.expiresAt = Number(json.data.expiration) || Date.now() / 1000 + 3600;
  }
}

function truncate(s: string, max = 300): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
