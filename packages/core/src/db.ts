import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import type {
  ApprovalRecord,
  ApprovalStatus,
  ConnectorAuditRecord,
  ConnectorService,
  RiskClass,
  SkillExecutionResult,
  SkillManifest,
} from "@darwin/shared";

export interface StoredApproval extends ApprovalRecord {
  plannedAction: {
    service: ConnectorService;
    action: string;
    payload: Record<string, unknown>;
  };
}

export class DarwinDB {
  readonly sqlite: Database;

  constructor(dbPath = path.resolve(process.cwd(), "workspace/darwin.db")) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.sqlite = new Database(dbPath, { create: true });
    if (dbPath !== ":memory:") {
      this.sqlite.exec("PRAGMA journal_mode = WAL;");
    }
    this.initSchema();
  }

  private initSchema(): void {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS skills (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        manifest_json TEXT NOT NULL,
        has_ui INTEGER NOT NULL DEFAULT 0,
        usage_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );

      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        prompt TEXT NOT NULL,
        skill_id TEXT,
        cache_hit INTEGER NOT NULL DEFAULT 0,
        model_used TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER,
        result_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        rationale TEXT NOT NULL,
        skill_id TEXT NOT NULL,
        planned_action_json TEXT NOT NULL,
        dry_run_preview TEXT NOT NULL,
        risk_class TEXT NOT NULL DEFAULT 'NEEDS_APPROVAL',
        confidence REAL,
        status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
        created_at TEXT NOT NULL,
        resolved_at TEXT
      );

      CREATE TABLE IF NOT EXISTS connector_audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id TEXT,
        service TEXT NOT NULL,
        action TEXT NOT NULL,
        status TEXT NOT NULL,
        latency_ms INTEGER,
        payload_summary TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }

  upsertSkill(manifest: SkillManifest): void {
    const stmt = this.sqlite.prepare(`
      INSERT INTO skills (id, name, description, manifest_json, has_ui, usage_count, created_at, last_used_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        manifest_json = excluded.manifest_json,
        has_ui = excluded.has_ui,
        last_used_at = excluded.last_used_at
    `);
    stmt.run(
      manifest.id,
      manifest.name,
      manifest.description,
      JSON.stringify(manifest),
      manifest.hasUI ? 1 : 0,
      manifest.usageCount,
      manifest.createdAt,
      new Date().toISOString(),
    );
  }

  getSkill(id: string): SkillManifest | null {
    const row = this.sqlite
      .prepare("SELECT manifest_json, usage_count FROM skills WHERE id = ?")
      .get(id) as { manifest_json: string; usage_count: number } | null;
    if (!row) return null;
    const manifest = JSON.parse(row.manifest_json) as SkillManifest;
    return { ...manifest, usageCount: row.usage_count };
  }

  listSkills(): SkillManifest[] {
    const rows = this.sqlite
      .prepare(
        "SELECT manifest_json, usage_count FROM skills ORDER BY created_at DESC",
      )
      .all() as Array<{ manifest_json: string; usage_count: number }>;
    return rows.map((row) => {
      const manifest = JSON.parse(row.manifest_json) as SkillManifest;
      return { ...manifest, usageCount: row.usage_count };
    });
  }

  incrementSkillUsage(id: string): void {
    this.sqlite
      .prepare(
        "UPDATE skills SET usage_count = usage_count + 1, last_used_at = ? WHERE id = ?",
      )
      .run(new Date().toISOString(), id);
  }

  deleteSkill(id: string): boolean {
    const res = this.sqlite.prepare("DELETE FROM skills WHERE id = ?").run(id);
    return res.changes > 0;
  }

  insertRun(prompt: string, result: SkillExecutionResult): void {
    this.sqlite
      .prepare(`
        INSERT INTO runs (id, prompt, skill_id, cache_hit, model_used, status, duration_ms, result_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        result.runId,
        prompt,
        result.skillId,
        result.cacheHit ? 1 : 0,
        result.modelUsed,
        result.success ? "OK" : "ERROR",
        result.durationMs,
        JSON.stringify(result),
        new Date().toISOString(),
      );
  }

  getRunResult(runId: string): SkillExecutionResult | null {
    const row = this.sqlite
      .prepare("SELECT result_json FROM runs WHERE id = ?")
      .get(runId) as { result_json: string | null } | null;
    if (!row?.result_json) return null;
    return JSON.parse(row.result_json) as SkillExecutionResult;
  }

  listRecentRuns(limit = 20): SkillExecutionResult[] {
    const rows = this.sqlite
      .prepare(
        "SELECT result_json FROM runs WHERE result_json IS NOT NULL ORDER BY created_at DESC LIMIT ?",
      )
      .all(limit) as Array<{ result_json: string }>;
    return rows.map((r) => JSON.parse(r.result_json) as SkillExecutionResult);
  }

  insertApproval(approval: StoredApproval): void {
    this.sqlite
      .prepare(`
        INSERT INTO approvals (
          id, title, rationale, skill_id, planned_action_json, dry_run_preview,
          risk_class, confidence, status, created_at, resolved_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        approval.id,
        approval.title,
        approval.rationale,
        approval.skillId,
        JSON.stringify(approval.plannedAction),
        approval.dryRunPreview,
        approval.riskClass,
        approval.confidence,
        approval.status,
        approval.createdAt,
        approval.resolvedAt,
      );
  }

  getApproval(id: string): StoredApproval | null {
    const row = this.sqlite
      .prepare("SELECT * FROM approvals WHERE id = ?")
      .get(id) as
      | {
          id: string;
          title: string;
          rationale: string;
          skill_id: string;
          planned_action_json: string;
          dry_run_preview: string;
          risk_class: RiskClass;
          confidence: number | null;
          status: ApprovalStatus;
          created_at: string;
          resolved_at: string | null;
        }
      | null;
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      rationale: row.rationale,
      skillId: row.skill_id,
      plannedAction: JSON.parse(row.planned_action_json) as StoredApproval["plannedAction"],
      dryRunPreview: row.dry_run_preview,
      riskClass: row.risk_class,
      confidence: row.confidence,
      status: row.status,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
    };
  }

  listApprovals(limit = 30): ApprovalRecord[] {
    const rows = this.sqlite
      .prepare("SELECT * FROM approvals ORDER BY created_at DESC LIMIT ?")
      .all(limit) as Array<{
      id: string;
      title: string;
      rationale: string;
      skill_id: string;
      dry_run_preview: string;
      risk_class: RiskClass;
      confidence: number | null;
      status: ApprovalStatus;
      created_at: string;
      resolved_at: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      rationale: row.rationale,
      skillId: row.skill_id,
      dryRunPreview: row.dry_run_preview,
      riskClass: row.risk_class,
      confidence: row.confidence,
      status: row.status,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
    }));
  }

  updateApprovalStatus(id: string, status: ApprovalStatus): ApprovalRecord | null {
    const resolvedAt = new Date().toISOString();
    this.sqlite
      .prepare("UPDATE approvals SET status = ?, resolved_at = ? WHERE id = ?")
      .run(status, resolvedAt, id);
    const updated = this.getApproval(id);
    if (!updated) return null;
    const { plannedAction: _omit, ...publicRecord } = updated;
    return publicRecord;
  }

  insertAudit(record: ConnectorAuditRecord): void {
    this.sqlite
      .prepare(`
        INSERT INTO connector_audit (run_id, service, action, status, latency_ms, payload_summary, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        record.runId,
        record.service,
        record.action,
        record.status,
        record.latencyMs,
        record.payloadSummary,
        record.createdAt,
      );
  }

  listRecentAudits(limit = 50): ConnectorAuditRecord[] {
    const rows = this.sqlite
      .prepare("SELECT * FROM connector_audit ORDER BY id DESC LIMIT ?")
      .all(limit) as Array<{
      id: number;
      run_id: string | null;
      service: ConnectorService;
      action: string;
      status: ConnectorAuditRecord["status"];
      latency_ms: number | null;
      payload_summary: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      runId: r.run_id,
      service: r.service,
      action: r.action,
      status: r.status,
      latencyMs: r.latency_ms ?? 0,
      payloadSummary: r.payload_summary ?? "",
      createdAt: r.created_at,
    }));
  }

  getStats(): {
    skillsInstalled: number;
    pineconeVectors: number;
    ollamaCalls: number;
    typesafeCalls: number;
    frontierCalls: number;
  } {
    const skillsInstalled =
      (
        this.sqlite.prepare("SELECT COUNT(*) AS c FROM skills").get() as {
          c: number;
        }
      )?.c ?? 0;
    const runsCount =
      (
        this.sqlite.prepare("SELECT COUNT(*) AS c FROM runs").get() as {
          c: number;
        }
      )?.c ?? 0;
    const ollamaCalls =
      (
        this.sqlite
          .prepare(
            "SELECT COUNT(*) AS c FROM connector_audit WHERE service = 'ollama'",
          )
          .get() as { c: number }
      )?.c ?? 0;
    const typesafeCalls =
      (
        this.sqlite
          .prepare(
            "SELECT COUNT(*) AS c FROM connector_audit WHERE service = 'typesafe'",
          )
          .get() as { c: number }
      )?.c ?? 0;
    const frontierCalls =
      (
        this.sqlite
          .prepare(
            "SELECT COUNT(*) AS c FROM connector_audit WHERE service IN ('anthropic', 'openrouter')",
          )
          .get() as { c: number }
      )?.c ?? 0;

    return {
      skillsInstalled,
      pineconeVectors: skillsInstalled + runsCount,
      ollamaCalls,
      typesafeCalls,
      frontierCalls,
    };
  }

  close(): void {
    this.sqlite.close();
  }
}
