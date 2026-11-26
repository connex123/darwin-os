export const GATEWAY_LIST_URL = "https://api.sprites.dev/v1/gateway/list";
export const DEFAULT_PROXY_HOST = "127.0.0.1";
export const DEFAULT_PROXY_PORT = 3001;

export const DARWIN_FRONTIER_MODEL =
  process.env.DARWIN_FRONTIER_MODEL ?? "claude-sonnet-4-6";
export const DARWIN_OLLAMA_MODEL =
  process.env.DARWIN_OLLAMA_MODEL ?? "glm-5.3-flash";
export const DARWIN_OLLAMA_FALLBACK_MODEL =
  process.env.DARWIN_OLLAMA_FALLBACK_MODEL ?? "gpt-oss:20b";
export const DARWIN_PINECONE_INDEX =
  process.env.DARWIN_PINECONE_INDEX ?? "darwin-skills";
export const DARWIN_PINECONE_EMBED_MODEL = "llama-text-embed-v2";
export const DARWIN_PINECONE_API_VERSION = "2025-10";
export const ANTHROPIC_VERSION = "2023-06-01";

export function isMockMode(): boolean {
  return process.env.CONNECTOR_TEST_MODE === "mock";
}

export function getDefaultGatewayUrl(): string {
  return process.env.DARWIN_GATEWAY_URL ?? `http://${DEFAULT_PROXY_HOST}:${DEFAULT_PROXY_PORT}`;
}
