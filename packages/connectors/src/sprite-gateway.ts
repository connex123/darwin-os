import { ConnectorServiceSchema, type ConnectorService } from "@darwin/shared";
import { GATEWAY_LIST_URL, isMockMode } from "./config";

export interface GatewayConnection {
  id: string;
  provider: string;
  display_name: string;
  description?: string;
  gateway_base_url: string;
  scopes: string[];
  username?: string | null;
}

interface RawGatewayListResponse {
  connections?: Array<{
    id?: string;
    provider?: string;
    display_name?: string;
    description?: string;
    gateway_base_url?: string;
    scopes?: string | string[] | null;
    username?: string | null;
  }>;
}

export class ConnectorNotConnectedError extends Error {
  constructor(provider: string) {
    super(
      `Sprites Connector "${provider}" is not active on this Sprite. Connect it in your Fly/Sprites Dashboard.`,
    );
    this.name = "ConnectorNotConnectedError";
  }
}

export class GatewayHttpError extends Error {
  readonly status: number;
  readonly provider: string;
  readonly body: string;

  constructor(provider: string, status: number, body: string) {
    super(`Gateway error from "${provider}" (HTTP ${status}): ${body.slice(0, 400)}`);
    this.name = "GatewayHttpError";
    this.status = status;
    this.provider = provider;
    this.body = body;
  }
}

const CACHE_TTL_MS = 60_000;
let cachedMap: Map<string, GatewayConnection> | null = null;
let cachedAt = 0;

function normalizeScopes(raw: string | string[] | null | undefined): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function buildMockConnections(): Map<string, GatewayConnection> {
  const entries: GatewayConnection[] = [
    {
      id: "mock-github",
      provider: "github",
      display_name: "GitHub (Mock)",
      gateway_base_url: "https://api.sprites.dev/v1/gateway/github/mock",
      scopes: ["repo", "read:org"],
      username: process.env.DARWIN_DEMO_OWNER ?? "darwin-demo",
    },
    {
      id: "mock-box",
      provider: "box",
      display_name: "Box (Mock)",
      gateway_base_url: "https://api.sprites.dev/v1/gateway/box/mock",
      scopes: ["root_readwrite"],
    },
    {
      id: "mock-pinecone",
      provider: "pinecone",
      display_name: "Pinecone (Mock)",
      gateway_base_url: "https://api.sprites.dev/v1/gateway/pinecone/mock",
      scopes: [],
    },
    {
      id: "mock-ollama",
      provider: "ollama",
      display_name: "Ollama (Mock)",
      gateway_base_url: "https://api.sprites.dev/v1/gateway/ollama/mock",
      scopes: [],
    },
    {
      id: "mock-anthropic",
      provider: "anthropic",
      display_name: "Anthropic (Mock)",
      gateway_base_url: "https://api.sprites.dev/v1/gateway/anthropic/mock",
      scopes: [],
    },
    {
      id: "mock-typesafe",
      provider: "typesafe",
      display_name: "TypeSafeAI (Mock)",
      gateway_base_url: "https://api.sprites.dev/v1/gateway/typesafe/mock",
      scopes: [],
    },
  ];
  return new Map(entries.map((entry) => [entry.provider, entry]));
}

export async function discoverConnections(
  forceRefresh = false,
): Promise<Map<string, GatewayConnection>> {
  if (isMockMode()) {
    return buildMockConnections();
  }

  const now = Date.now();
  if (!forceRefresh && cachedMap && now - cachedAt < CACHE_TTL_MS) {
    return cachedMap;
  }

  const res = await fetch(GATEWAY_LIST_URL, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new GatewayHttpError("gateway-list", res.status, body);
  }

  const parsed = (await res.json()) as RawGatewayListResponse;
  const map = new Map<string, GatewayConnection>();
  for (const conn of parsed.connections ?? []) {
    if (!conn.provider || !conn.gateway_base_url || !conn.id) continue;
    map.set(conn.provider, {
      id: conn.id,
      provider: conn.provider,
      display_name: conn.display_name ?? conn.provider,
      description: conn.description,
      gateway_base_url: conn.gateway_base_url.replace(/\/+$/, ""),
      scopes: normalizeScopes(conn.scopes),
      username: conn.username ?? null,
    });
  }

  cachedMap = map;
  cachedAt = now;
  return map;
}

export async function getConnection(provider: string): Promise<GatewayConnection | null> {
  const map = await discoverConnections();
  const existing = map.get(provider);
  if (existing) return existing;

  // Retry once bypassing cache in case a connector was just enabled
  const refreshed = await discoverConnections(true);
  return refreshed.get(provider) ?? null;
}

export async function getActiveConnectorProviders(): Promise<ConnectorService[]> {
  const map = await discoverConnections();
  const providers: ConnectorService[] = [];
  for (const key of map.keys()) {
    const parsed = ConnectorServiceSchema.safeParse(key);
    if (parsed.success) {
      providers.push(parsed.data);
    }
  }
  return providers;
}

export async function gatewayFetch(
  provider: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const conn = await getConnection(provider);
  if (!conn) {
    throw new ConnectorNotConnectedError(provider);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${conn.gateway_base_url}${normalizedPath}`;

  // Strip any accidental credential headers; the Fly control plane injects auth
  const headers = new Headers(init.headers);
  headers.delete("authorization");
  headers.delete("Authorization");
  headers.delete("x-api-key");
  headers.delete("Api-Key");

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new GatewayHttpError(provider, res.status, body);
  }

  return res;
}
