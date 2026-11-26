import {
  DARWIN_PINECONE_API_VERSION,
  DARWIN_PINECONE_EMBED_MODEL,
  DARWIN_PINECONE_INDEX,
  isMockMode,
} from "./config";
import { gatewayFetch } from "./sprite-gateway";

export interface PineconeSkillMatch {
  id: string;
  score: number;
  metadata: Record<string, unknown>;
}

interface MockVectorEntry {
  id: string;
  values: number[];
  metadata: Record<string, unknown>;
}

const MOCK_DIM = 256;
const mockNamespaces = new Map<string, Map<string, MockVectorEntry>>();

function getMockNamespace(ns: string): Map<string, MockVectorEntry> {
  let map = mockNamespaces.get(ns);
  if (!map) {
    map = new Map();
    mockNamespaces.set(ns, map);
  }
  return map;
}

function mockEmbed(text: string): number[] {
  const vec = new Array<number>(MOCK_DIM).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % MOCK_DIM;
    vec[idx] = (vec[idx] ?? 0) + 1;
  }

  let norm = 0;
  for (const v of vec) norm += v * v;
  const mag = Math.sqrt(norm) || 1;
  return vec.map((v) => v / mag);
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return dot;
}

export async function embedText(
  text: string,
  inputType: "query" | "passage",
): Promise<number[]> {
  if (isMockMode()) {
    return mockEmbed(text);
  }
  const res = await gatewayFetch("pinecone", "/embed", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
    },
    body: JSON.stringify({
      model: DARWIN_PINECONE_EMBED_MODEL,
      parameters: {
        input_type: inputType,
        truncate: "END",
      },
      inputs: [{ text }],
    }),
  });
  const parsed = (await res.json()) as {
    data?: Array<{ values?: number[] }>;
  };
  const values = parsed.data?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Pinecone /embed returned empty vector values.");
  }
  return values;
}

export async function ensureIndex(indexName = DARWIN_PINECONE_INDEX): Promise<void> {
  if (isMockMode()) return;

  const listRes = await gatewayFetch("pinecone", "/indexes", {
    headers: { "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION },
  });
  const listData = (await listRes.json()) as {
    indexes?: Array<{ name?: string; status?: { ready?: boolean } }>;
  };
  const existing = listData.indexes?.find((i) => i.name === indexName);

  if (!existing) {
    await gatewayFetch("pinecone", "/indexes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
      },
      body: JSON.stringify({
        name: indexName,
        dimension: 1024,
        metric: "cosine",
        spec: {
          serverless: {
            cloud: "aws",
            region: "us-east-1",
          },
        },
      }),
    });
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    const descRes = await gatewayFetch(
      "pinecone",
      `/indexes/${encodeURIComponent(indexName)}`,
      {
        headers: { "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION },
      },
    );
    const desc = (await descRes.json()) as { status?: { ready?: boolean } };
    if (desc.status?.ready) return;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

export async function upsertSkill(input: {
  id: string;
  name: string;
  description: string;
  hasUI: boolean;
  requiredConnectors: string[];
  indexName?: string;
}): Promise<void> {
  const indexName = input.indexName ?? DARWIN_PINECONE_INDEX;
  const textToEmbed = `${input.name}: ${input.description} (connectors: ${input.requiredConnectors.join(", ")})`;
  const values = await embedText(textToEmbed, "passage");
  const metadata = {
    name: input.name,
    description: input.description,
    hasUI: input.hasUI,
    requiredConnectors: input.requiredConnectors,
  };

  if (isMockMode()) {
    getMockNamespace("skills").set(input.id, { id: input.id, values, metadata });
    return;
  }

  await ensureIndex(indexName);
  await gatewayFetch(
    "pinecone",
    `/indexes/${encodeURIComponent(indexName)}/vectors/upsert`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
      },
      body: JSON.stringify({
        namespace: "skills",
        vectors: [{ id: input.id, values, metadata }],
      }),
    },
  );
}

export async function querySkills(
  query: string,
  topK = 3,
  minScore = 0.0,
  indexName = DARWIN_PINECONE_INDEX,
): Promise<PineconeSkillMatch[]> {
  const vector = await embedText(query, "query");

  if (isMockMode()) {
    const entries = Array.from(getMockNamespace("skills").values());
    return entries
      .map((entry) => ({
        id: entry.id,
        score: cosineSim(vector, entry.values),
        metadata: entry.metadata,
      }))
      .filter((m) => m.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  const res = await gatewayFetch(
    "pinecone",
    `/indexes/${encodeURIComponent(indexName)}/query`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
      },
      body: JSON.stringify({
        namespace: "skills",
        vector,
        topK,
        includeMetadata: true,
      }),
    },
  );
  const parsed = (await res.json()) as {
    matches?: Array<{ id?: string; score?: number; metadata?: Record<string, unknown> }>;
  };

  return (parsed.matches ?? [])
    .filter((m): m is { id: string; score: number; metadata?: Record<string, unknown> } =>
      typeof m.id === "string" && typeof m.score === "number" && m.score >= minScore,
    )
    .map((m) => ({
      id: m.id,
      score: m.score,
      metadata: m.metadata ?? {},
    }));
}

export async function upsertEpisode(input: {
  id: string;
  prompt: string;
  skillId: string;
  summary: string;
  timestamp: string;
  indexName?: string;
}): Promise<void> {
  const indexName = input.indexName ?? DARWIN_PINECONE_INDEX;
  const values = await embedText(`${input.prompt}\n${input.summary}`, "passage");
  const metadata = {
    prompt: input.prompt,
    skillId: input.skillId,
    summary: input.summary,
    timestamp: input.timestamp,
  };

  if (isMockMode()) {
    getMockNamespace("episodes").set(input.id, { id: input.id, values, metadata });
    return;
  }

  await ensureIndex(indexName);
  await gatewayFetch(
    "pinecone",
    `/indexes/${encodeURIComponent(indexName)}/vectors/upsert`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
      },
      body: JSON.stringify({
        namespace: "episodes",
        vectors: [{ id: input.id, values, metadata }],
      }),
    },
  );
}

export async function queryEpisodes(
  query: string,
  topK = 3,
  indexName = DARWIN_PINECONE_INDEX,
): Promise<PineconeSkillMatch[]> {
  const vector = await embedText(query, "query");

  if (isMockMode()) {
    const entries = Array.from(getMockNamespace("episodes").values());
    return entries
      .map((entry) => ({
        id: entry.id,
        score: cosineSim(vector, entry.values),
        metadata: entry.metadata,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  const res = await gatewayFetch(
    "pinecone",
    `/indexes/${encodeURIComponent(indexName)}/query`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
      },
      body: JSON.stringify({
        namespace: "episodes",
        vector,
        topK,
        includeMetadata: true,
      }),
    },
  );
  const parsed = (await res.json()) as {
    matches?: Array<{ id?: string; score?: number; metadata?: Record<string, unknown> }>;
  };

  return (parsed.matches ?? [])
    .filter((m): m is { id: string; score: number; metadata?: Record<string, unknown> } =>
      typeof m.id === "string" && typeof m.score === "number",
    )
    .map((m) => ({
      id: m.id,
      score: m.score,
      metadata: m.metadata ?? {},
    }));
}

export async function describeIndexStats(
  indexName = DARWIN_PINECONE_INDEX,
): Promise<{ totalVectorCount: number }> {
  if (isMockMode()) {
    let total = 0;
    for (const ns of mockNamespaces.values()) total += ns.size;
    return { totalVectorCount: total };
  }
  const res = await gatewayFetch(
    "pinecone",
    `/indexes/${encodeURIComponent(indexName)}/describe_index_stats`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": DARWIN_PINECONE_API_VERSION,
      },
      body: "{}",
    },
  );
  const parsed = (await res.json()) as { totalVectorCount?: number };
  return { totalVectorCount: parsed.totalVectorCount ?? 0 };
}

export function resetMockPinecone(): void {
  mockNamespaces.clear();
}
