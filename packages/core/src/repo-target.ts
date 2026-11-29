import type { SkillManifest } from "@darwin/shared";

export interface RepoTarget {
  owner: string;
  repo: string;
  repository: string;
}

const BLOCKED_OWNER_SLUGS = new Set([
  "http",
  "https",
  "api",
  "v1",
  "v2",
  "connector",
  "connectors",
  "packages",
  "apps",
  "src",
  "docs",
  "scripts",
  "workspace",
  "node_modules",
  "owner",
  "user",
  "org",
  "ui",
  "ux",
  "ci",
  "cd",
  "and",
  "or",
  "high",
  "medium",
  "low",
  "all",
  "open",
  "closed",
  "read",
  "write",
  "box",
  "github",
  "issues",
  "pulls",
  "bug",
  "bugs",
  "pr",
  "prs",
  "spec",
  "specs",
  "text",
  "application",
  "audio",
  "image",
  "video",
  "home",
  "usr",
  "tmp",
  "var",
  "etc",
]);

const BLOCKED_REPO_SLUGS = new Set([
  "repo",
  "repository",
  "ux",
  "cd",
  "or",
  "all",
  "medium",
  "low",
  "write",
  "github",
  "prs",
  "issues",
  "json",
  "html",
  "plain",
  "mpeg",
  "png",
]);

const BLOCKED_REPO_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".html",
  ".css",
  ".sh",
  ".yml",
  ".yaml",
  ".toml",
  ".lock",
  ".png",
  ".jpg",
  ".mp4",
  ".mp3",
  ".db",
  ".env",
]);

function normalizeCandidate(rawOwner: string, rawRepo: string): RepoTarget | null {
  const owner = rawOwner.trim();
  let repo = rawRepo.trim().replace(/[),.;!?'"`]+$/g, "");
  if (repo.toLowerCase().endsWith(".git")) {
    repo = repo.slice(0, -4);
  }
  if (!owner || !repo || repo === "." || repo === "..") {
    return null;
  }

  const ownerLower = owner.toLowerCase();
  const repoLower = repo.toLowerCase();

  if (BLOCKED_OWNER_SLUGS.has(ownerLower) || BLOCKED_REPO_SLUGS.has(repoLower)) {
    return null;
  }

  const dotIdx = repoLower.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = repoLower.slice(dotIdx);
    if (BLOCKED_REPO_EXTENSIONS.has(ext)) {
      return null;
    }
  }

  return {
    owner,
    repo,
    repository: `${owner}/${repo}`,
  };
}

/**
 * Extracts a GitHub `owner/repo` target from a URL, explicit phrase, or standalone slug.
 */
export function parseTargetRepo(text: string): RepoTarget | null {
  if (!text) return null;

  const urlMatch = text.match(
    /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)/i,
  );
  if (urlMatch?.[1] && urlMatch[2]) {
    const candidate = normalizeCandidate(urlMatch[1], urlMatch[2]);
    if (candidate) return candidate;
  }

  const explicitMatch = text.match(
    /(?:target\s+github\s+repository|github\s+repo(?:sitory)?|repository|repo)\s*[:=]?\s*["'`]?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)/i,
  );
  if (explicitMatch?.[1] && explicitMatch[2]) {
    const candidate = normalizeCandidate(explicitMatch[1], explicitMatch[2]);
    if (candidate) return candidate;
  }

  const standalonePattern =
    /(?:^|[\s"'`(,;:])([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)(?=$|[\s"'`),.;:!?])/g;

  let match: RegExpExecArray | null;
  while ((match = standalonePattern.exec(text)) !== null) {
    const rawOwner = match[1];
    const rawRepo = match[2];
    if (!rawOwner || !rawRepo) continue;

    // Skip deeper path segments (e.g. "packages/core/src/router.ts" after "packages/core").
    const matchEnd = match.index + match[0].length;
    if (text[matchEnd] === "/") continue;

    const candidate = normalizeCandidate(rawOwner, rawRepo);
    if (candidate) return candidate;
  }

  return null;
}

/**
 * Checks whether a skill declares repo-targeting inputs so external `owner/repo` prompts can reuse it cleanly.
 */
export function supportsRepoTarget(manifest: Pick<SkillManifest, "inputSchema">): boolean {
  const schema = manifest.inputSchema;
  if (!schema || typeof schema !== "object") return false;
  const props = (schema as { properties?: unknown }).properties;
  if (!props || typeof props !== "object") return false;
  const keys = Object.keys(props as Record<string, unknown>);
  return keys.includes("owner") || keys.includes("repo") || keys.includes("repository");
}
