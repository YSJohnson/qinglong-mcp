export interface QlConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  timeoutMs: number;
  token?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv): QlConfig {
  const baseUrl = (env.QL_BASE_URL ?? env.QL_URL ?? "").replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("Missing QL_BASE_URL env var, e.g. http://192.168.1.10:5700");
  }

  const clientId = env.QL_CLIENT_ID ?? "";
  const clientSecret = env.QL_CLIENT_SECRET ?? "";
  const token = env.QL_TOKEN ?? undefined;
  if (!token && (!clientId || !clientSecret)) {
    throw new Error("Provide QL_CLIENT_ID + QL_CLIENT_SECRET (or a pre-issued QL_TOKEN)");
  }

  const timeoutMs = Number(env.QL_TIMEOUT_MS ?? 30000);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("QL_TIMEOUT_MS must be a positive number");
  }

  return { baseUrl, clientId, clientSecret, timeoutMs, token };
}
