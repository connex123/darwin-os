import { isMockMode } from "./config";
import { gatewayFetch } from "./sprite-gateway";

export interface BoxEntry {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
  modified_at?: string;
}

interface BoxFolderResponse {
  entries: BoxEntry[];
  total_count: number;
}

interface BoxFileMetadata {
  id: string;
  name: string;
  size?: number;
  representations?: {
    entries?: Array<{
      representation?: string;
      status?: { state?: string };
      content?: { url_template?: string };
    }>;
  };
}

const mockFolders: Record<string, BoxEntry[]> = {
  "0": [
    { id: "folder-specs", name: "Darwin Specs", type: "folder" },
  ],
  "folder-specs": [
    { id: "file-auth", name: "auth-spec.md", type: "file", size: 420 },
    { id: "file-billing", name: "billing-v2.md", type: "file", size: 390 },
    { id: "file-roadmap", name: "q4-roadmap.md", type: "file", size: 310 },
  ],
};

const mockFiles: Record<string, string> = {
  "file-auth":
    "# Auth Architecture Spec v2\n- PRIORITY: HIGH\n- Legacy session cookies are DEPRECATED and MUST be removed.\n- All clients must authenticate with short-lived OIDC JWT bearer tokens.\n",
  "file-billing":
    "# Billing v2 Spec\n- PRIORITY: HIGH\n- Flat $49/mo per-seat pricing is replaced by hybrid $29 base + usage metering.\n",
  "file-roadmap":
    "# Q4 Engineering Roadmap\n- PRIORITY: MEDIUM\n- Ship Sprite Night Shift triage and dark-mode Mission Control UI.\n",
};

const TEXT_EXTENSIONS = [".md", ".txt", ".json", ".csv", ".yaml", ".yml", ".ts", ".js"];

function isPlainTextFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export async function listFolder(input: { folderId?: string } = {}): Promise<BoxEntry[]> {
  const folderId = input.folderId ?? "0";
  if (isMockMode()) {
    return mockFolders[folderId] ?? [];
  }
  const res = await gatewayFetch(
    "box",
    `/2.0/folders/${encodeURIComponent(folderId)}/items?fields=id,name,type,size,modified_at&limit=100`,
  );
  const parsed = (await res.json()) as BoxFolderResponse;
  return parsed.entries ?? [];
}

export async function searchFiles(input: { query: string; limit?: number }): Promise<BoxEntry[]> {
  const limit = input.limit ?? 10;
  if (isMockMode()) {
    const q = input.query.toLowerCase();
    const matches: BoxEntry[] = [];
    for (const entries of Object.values(mockFolders)) {
      for (const entry of entries) {
        if (entry.type === "file") {
          const content = mockFiles[entry.id] ?? "";
          if (entry.name.toLowerCase().includes(q) || content.toLowerCase().includes(q)) {
            matches.push(entry);
          }
        }
      }
    }
    return matches.slice(0, limit);
  }
  const res = await gatewayFetch(
    "box",
    `/2.0/search?query=${encodeURIComponent(input.query)}&type=file&limit=${encodeURIComponent(String(limit))}&fields=id,name,type,size,modified_at`,
  );
  const parsed = (await res.json()) as BoxFolderResponse;
  return parsed.entries ?? [];
}

export async function readFileText(input: { fileId: string }): Promise<{
  fileId: string;
  name: string;
  content: string;
}> {
  if (isMockMode()) {
    const content = mockFiles[input.fileId];
    if (content === undefined) {
      throw new Error(`Mock Box file not found: ${input.fileId}`);
    }
    const allEntries = Object.values(mockFolders).flat();
    const meta = allEntries.find((e) => e.id === input.fileId);
    return {
      fileId: input.fileId,
      name: meta?.name ?? `${input.fileId}.md`,
      content,
    };
  }

  const metaRes = await gatewayFetch(
    "box",
    `/2.0/files/${encodeURIComponent(input.fileId)}?fields=id,name,size,representations`,
    {
      headers: { "x-rep-hints": "[extracted_text]" },
    },
  );
  const meta = (await metaRes.json()) as BoxFileMetadata;

  if (isPlainTextFilename(meta.name)) {
    const contentRes = await gatewayFetch(
      "box",
      `/2.0/files/${encodeURIComponent(input.fileId)}/content`,
    );
    const content = await contentRes.text();
    return { fileId: meta.id, name: meta.name, content };
  }

  // Prefer Box extracted_text representation for PDFs and Office docs
  const extracted = meta.representations?.entries?.find(
    (entry) => entry.representation === "extracted_text" && entry.content?.url_template,
  );
  if (extracted?.content?.url_template && extracted.status?.state === "success") {
    const assetPath = extracted.content.url_template
      .replace("{+asset_path}", "")
      .replace(/^https?:\/\/[^/]+/, "");
    const repRes = await gatewayFetch("box", assetPath);
    const content = await repRes.text();
    return { fileId: meta.id, name: meta.name, content };
  }

  // Fallback to raw content if small UTF-8 readable
  const fallbackRes = await gatewayFetch(
    "box",
    `/2.0/files/${encodeURIComponent(input.fileId)}/content`,
  );
  const content = await fallbackRes.text();
  return { fileId: meta.id, name: meta.name, content };
}

export async function createFolder(input: {
  name: string;
  parentId?: string;
}): Promise<BoxEntry> {
  const parentId = input.parentId ?? "0";
  if (isMockMode()) {
    const created: BoxEntry = {
      id: `folder-${Date.now()}`,
      name: input.name,
      type: "folder",
    };
    const arr = mockFolders[parentId] ?? [];
    arr.push(created);
    mockFolders[parentId] = arr;
    return created;
  }
  const res = await gatewayFetch("box", "/2.0/folders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: input.name, parent: { id: parentId } }),
  });
  return (await res.json()) as BoxEntry;
}

export async function uploadTextFile(input: {
  folderId?: string;
  fileName: string;
  content: string;
}): Promise<BoxEntry> {
  const folderId = input.folderId ?? "0";
  if (isMockMode()) {
    const id = `file-${Date.now()}`;
    const entry: BoxEntry = {
      id,
      name: input.fileName,
      type: "file",
      size: input.content.length,
      modified_at: new Date().toISOString(),
    };
    const arr = mockFolders[folderId] ?? [];
    arr.push(entry);
    mockFolders[folderId] = arr;
    mockFiles[id] = input.content;
    return entry;
  }

  // Box requires `attributes` BEFORE `file` in multipart form data
  const form = new FormData();
  form.append(
    "attributes",
    JSON.stringify({ name: input.fileName, parent: { id: folderId } }),
  );
  form.append(
    "file",
    new Blob([input.content], { type: "text/plain" }),
    input.fileName,
  );

  const res = await gatewayFetch("box", "/upload/files/content", {
    method: "POST",
    body: form,
  });
  const parsed = (await res.json()) as { entries?: BoxEntry[] };
  const uploaded = parsed.entries?.[0];
  if (!uploaded) {
    throw new Error("Box upload succeeded but returned no file entry.");
  }
  return uploaded;
}
