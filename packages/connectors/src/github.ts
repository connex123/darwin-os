import { isMockMode } from "./config";
import { gatewayFetch } from "./sprite-gateway";

export interface GitHubUser {
  login: string;
  id: number;
  html_url: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  private: boolean;
  html_url: string;
  description: string | null;
  open_issues_count: number;
}

export interface GitHubIssue {
  number: number;
  title: string;
  body: string | null;
  state: string;
  html_url: string;
  labels: Array<{ name: string }>;
  created_at: string;
  updated_at: string;
}

export interface GitHubPullRequest {
  number: number;
  title: string;
  body: string | null;
  state: string;
  html_url: string;
  head: { ref: string };
  base: { ref: string };
  updated_at: string;
}

const mockIssues: GitHubIssue[] = [
  {
    number: 1,
    title: "Support legacy session cookies for web login",
    body: "Keep cookie-based session tokens enabled for v1 dashboard routes.",
    state: "open",
    html_url: "https://github.com/connex123/darwin-demo-app/issues/1",
    labels: [{ name: "auth" }, { name: "high-priority" }],
    created_at: "2026-11-18T10:00:00Z",
    updated_at: "2026-11-20T10:00:00Z",
  },
  {
    number: 2,
    title: "Charge flat $49/mo enterprise seat rate",
    body: "Billing checkout hardcodes $49/mo flat rate per seat without usage metering.",
    state: "open",
    html_url: "https://github.com/connex123/darwin-demo-app/issues/2",
    labels: [{ name: "billing" }, { name: "high-priority" }],
    created_at: "2026-11-19T11:00:00Z",
    updated_at: "2026-11-21T12:00:00Z",
  },
  {
    number: 3,
    title: "Dark mode contrast tuning on telemetry cards",
    body: "Minor CSS polish on card borders.",
    state: "open",
    html_url: "https://github.com/connex123/darwin-demo-app/issues/3",
    labels: [{ name: "ui" }, { name: "low-priority" }],
    created_at: "2026-11-22T09:00:00Z",
    updated_at: "2026-11-23T09:00:00Z",
  },
];

const mockPRs: GitHubPullRequest[] = [
  {
    number: 11,
    title: "feat: OIDC bearer verifier middleware",
    body: "Prepares short-lived bearer token verification.",
    state: "open",
    html_url: "https://github.com/connex123/darwin-demo-app/pull/11",
    head: { ref: "feat/oidc-bearer" },
    base: { ref: "main" },
    updated_at: "2026-11-25T15:00:00Z",
  },
];

export async function getAuthenticatedUser(): Promise<GitHubUser> {
  if (isMockMode()) {
    return {
      login: "connex123",
      id: 162392433,
      html_url: "https://github.com/connex123",
    };
  }
  const res = await gatewayFetch("github", "/user");
  return (await res.json()) as GitHubUser;
}

export async function listRepos(input: { limit?: number } = {}): Promise<GitHubRepo[]> {
  const limit = input.limit ?? 10;
  if (isMockMode()) {
    return [
      {
        id: 9001,
        name: "darwin-demo-app",
        full_name: "connex123/darwin-demo-app",
        owner: { login: "connex123" },
        private: false,
        html_url: "https://github.com/connex123/darwin-demo-app",
        description: "Demo personal engineering repository for Darwin OS",
        open_issues_count: mockIssues.length,
      },
    ].slice(0, limit);
  }
  const res = await gatewayFetch(
    "github",
    `/user/repos?sort=updated&per_page=${encodeURIComponent(String(limit))}`,
  );
  return (await res.json()) as GitHubRepo[];
}

export async function createRepo(input: {
  name: string;
  description?: string;
  isPrivate?: boolean;
}): Promise<GitHubRepo> {
  if (isMockMode()) {
    return {
      id: 9002,
      name: input.name,
      full_name: `connex123/${input.name}`,
      owner: { login: "connex123" },
      private: Boolean(input.isPrivate),
      html_url: `https://github.com/connex123/${input.name}`,
      description: input.description ?? null,
      open_issues_count: 0,
    };
  }
  const res = await gatewayFetch("github", "/user/repos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name,
      description: input.description ?? "",
      private: input.isPrivate ?? false,
      auto_init: true,
    }),
  });
  return (await res.json()) as GitHubRepo;
}

export async function listIssues(input: {
  owner: string;
  repo: string;
  state?: "open" | "closed" | "all";
}): Promise<GitHubIssue[]> {
  const state = input.state ?? "open";
  if (isMockMode()) {
    const filtered =
      state === "all" ? mockIssues : mockIssues.filter((issue) => issue.state === state);
    return filtered.map((issue) => ({
      ...issue,
      html_url: `https://github.com/${input.owner}/${input.repo}/issues/${issue.number}`,
    }));
  }
  const res = await gatewayFetch(
    "github",
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/issues?state=${encodeURIComponent(state)}&per_page=50`,
  );
  const raw = (await res.json()) as Array<GitHubIssue & { pull_request?: unknown }>;
  return raw.filter((item) => !item.pull_request);
}

export async function listPullRequests(input: {
  owner: string;
  repo: string;
  state?: "open" | "closed" | "all";
}): Promise<GitHubPullRequest[]> {
  const state = input.state ?? "open";
  if (isMockMode()) {
    const filtered =
      state === "all" ? mockPRs : mockPRs.filter((pr) => pr.state === state);
    return filtered.map((pr) => ({
      ...pr,
      html_url: `https://github.com/${input.owner}/${input.repo}/pull/${pr.number}`,
    }));
  }
  const res = await gatewayFetch(
    "github",
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/pulls?state=${encodeURIComponent(state)}&per_page=30`,
  );
  return (await res.json()) as GitHubPullRequest[];
}

export async function getFileContent(input: {
  owner: string;
  repo: string;
  path: string;
}): Promise<{ path: string; content: string; sha: string }> {
  if (isMockMode()) {
    return {
      path: input.path,
      content: `# ${input.path}\nMock repository file content.\n`,
      sha: "mock-sha-001",
    };
  }
  const cleanPath = input.path.replace(/^\/+/, "");
  const res = await gatewayFetch(
    "github",
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/contents/${cleanPath}`,
  );
  const raw = (await res.json()) as { content?: string; encoding?: string; sha?: string; path?: string };
  const decoded =
    raw.encoding === "base64" && raw.content
      ? Buffer.from(raw.content.replace(/\n/g, ""), "base64").toString("utf8")
      : (raw.content ?? "");
  return {
    path: raw.path ?? input.path,
    content: decoded,
    sha: raw.sha ?? "",
  };
}

export async function createIssue(input: {
  owner: string;
  repo: string;
  title: string;
  body: string;
  labels?: string[];
}): Promise<GitHubIssue> {
  if (isMockMode()) {
    const created: GitHubIssue = {
      number: mockIssues.length + 1,
      title: input.title,
      body: input.body,
      state: "open",
      html_url: `https://github.com/${input.owner}/${input.repo}/issues/${mockIssues.length + 1}`,
      labels: (input.labels ?? []).map((name) => ({ name })),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockIssues.push(created);
    return created;
  }
  const res = await gatewayFetch(
    "github",
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/issues`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: input.title,
        body: input.body,
        ...(input.labels ? { labels: input.labels } : {}),
      }),
    },
  );
  return (await res.json()) as GitHubIssue;
}
