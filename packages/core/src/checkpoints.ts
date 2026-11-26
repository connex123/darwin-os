import fs from "node:fs";
import path from "node:path";
import type { CheckpointRecord, CheckpointsResponse } from "@darwin/shared";
import type { EventBus } from "./bus";

const SPRITE_ENV_BIN = "/.sprite/bin/sprite-env";

export function hasNativeSpriteCheckpoints(): boolean {
  return (
    process.env.CONNECTOR_TEST_MODE !== "mock" &&
    fs.existsSync(SPRITE_ENV_BIN)
  );
}

function getLocalMetadataPath(workspaceDir: string): string {
  return path.join(workspaceDir, "snapshots", "checkpoints.json");
}

function readLocalCheckpoints(workspaceDir: string): CheckpointRecord[] {
  const metaPath = getLocalMetadataPath(workspaceDir);
  if (!fs.existsSync(metaPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as CheckpointRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCheckpoints(
  workspaceDir: string,
  records: CheckpointRecord[],
): void {
  const metaPath = getLocalMetadataPath(workspaceDir);
  fs.mkdirSync(path.dirname(metaPath), { recursive: true });
  fs.writeFileSync(metaPath, JSON.stringify(records, null, 2), "utf8");
}

async function runSpriteEnv(
  args: string[],
  timeoutMs = 15_000,
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  const proc = Bun.spawn([SPRITE_ENV_BIN, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { ok: exitCode === 0, stdout: stdout.trim(), stderr: stderr.trim() };
  } finally {
    clearTimeout(timer);
  }
}

function parseSpriteCheckpointsOutput(output: string): CheckpointRecord[] {
  if (!output) return [];
  try {
    const parsed = JSON.parse(output) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" &&
          parsed !== null &&
          Array.isArray((parsed as { checkpoints?: unknown[] }).checkpoints)
        ? (parsed as { checkpoints: unknown[] }).checkpoints
        : null;
    if (arr) {
      return arr
        .map<CheckpointRecord | null>((item) => {
          const obj = item as Record<string, unknown>;
          const id = String(obj.id ?? obj.version ?? "").trim();
          if (!id || id.toLowerCase() === "current") return null;
          return {
            id,
            comment: String(obj.comment ?? obj.message ?? "Sprite checkpoint"),
            createdAt: String(
              obj.create_time ??
                obj.created_at ??
                obj.createdAt ??
                new Date().toISOString(),
            ),
            source: "sprite-env",
          };
        })
        .filter((x): x is CheckpointRecord => x !== null);
    }
  } catch {
    // Fall back to line parser for human-readable table output
  }

  const records: CheckpointRecord[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/\b(v\d+)\b/);
    if (!match?.[1]) continue;
    const id = match[1];
    const isoMatch = line.match(/\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/);
    const cleanedComment = line
      .replace(id, "")
      .replace(isoMatch?.[0] ?? "", "")
      .replace(/[|]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    records.push({
      id,
      comment: cleanedComment || "Fly Sprite checkpoint",
      createdAt: isoMatch?.[0] ?? new Date().toISOString(),
      source: "sprite-env",
    });
  }
  return records;
}

export async function listCheckpoints(
  workspaceDir: string,
): Promise<CheckpointsResponse> {
  const native = hasNativeSpriteCheckpoints();
  if (native) {
    const res = await runSpriteEnv(["checkpoints", "list"]);
    if (res.ok) {
      const parsed = parseSpriteCheckpointsOutput(res.stdout);
      if (parsed.length > 0) {
        const sorted = [...parsed].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
        );
        return { nativeSpriteCheckpoints: true, checkpoints: sorted };
      }
    }
  }
  const local = readLocalCheckpoints(workspaceDir);
  return {
    nativeSpriteCheckpoints: native,
    checkpoints: [...local].reverse(),
  };
}

export async function createCheckpoint(
  comment: string,
  workspaceDir: string,
  bus?: EventBus,
): Promise<CheckpointRecord> {
  const safeComment = comment.trim().slice(0, 140) || "darwin-checkpoint";
  const now = new Date().toISOString();

  if (hasNativeSpriteCheckpoints()) {
    const res = await runSpriteEnv([
      "checkpoints",
      "create",
      "--comment",
      safeComment,
    ]);
    if (res.ok) {
      const match = `${res.stdout}\n${res.stderr}`.match(/\b(v\d+)\b/);
      const checkpointId = match?.[1] ?? `v${Date.now()}`;
      const record: CheckpointRecord = {
        id: checkpointId,
        comment: safeComment,
        createdAt: now,
        source: "sprite-env",
      };
      bus?.emit({
        type: "CHECKPOINT_CREATED",
        checkpointId: record.id,
        comment: record.comment,
        source: record.source,
        timestamp: now,
      });
      return record;
    }
  }

  const existing = readLocalCheckpoints(workspaceDir);
  const id = `snap-${existing.length + 1}-${Date.now().toString(36)}`;
  const snapDir = path.join(workspaceDir, "snapshots", id);
  fs.mkdirSync(snapDir, { recursive: true });

  const skillsDir = path.join(workspaceDir, "skills");
  if (fs.existsSync(skillsDir)) {
    const skillIds = fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    fs.writeFileSync(
      path.join(snapDir, "skills-index.json"),
      JSON.stringify({ comment: safeComment, skills: skillIds, createdAt: now }, null, 2),
      "utf8",
    );
  }

  const record: CheckpointRecord = {
    id,
    comment: safeComment,
    createdAt: now,
    source: "local-snapshot",
  };
  existing.push(record);
  writeLocalCheckpoints(workspaceDir, existing.slice(-30));

  bus?.emit({
    type: "CHECKPOINT_CREATED",
    checkpointId: record.id,
    comment: record.comment,
    source: record.source,
    timestamp: now,
  });

  return record;
}

export async function restoreCheckpoint(
  id: string,
  workspaceDir: string,
): Promise<{ ok: boolean; id: string; restoring: boolean; message: string }> {
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    return {
      ok: false,
      id,
      restoring: false,
      message: "Invalid checkpoint ID format.",
    };
  }

  if (hasNativeSpriteCheckpoints() && /^v\d+$/.test(id)) {
    // `sprite-env checkpoints restore` triggers an async environment restart
    const res = await runSpriteEnv(["checkpoints", "restore", id]);
    return {
      ok: res.ok,
      id,
      restoring: res.ok,
      message: res.ok
        ? `Triggered Fly Sprite filesystem restore to checkpoint ${id}.`
        : res.stderr || res.stdout || `Failed to restore ${id}`,
    };
  }

  const local = readLocalCheckpoints(workspaceDir);
  const found = local.find((c) => c.id === id);
  if (!found) {
    return {
      ok: false,
      id,
      restoring: false,
      message: `Checkpoint "${id}" not found.`,
    };
  }
  return {
    ok: true,
    id,
    restoring: false,
    message: `Verified snapshot "${id}" (${found.comment}).`,
  };
}
