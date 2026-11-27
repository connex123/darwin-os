import { useMemo, useState } from "react";
import type {
  ApprovalRecord,
  BootstrapResponse,
  ConnectorService,
  SkillExecutionResult,
  SkillManifest,
} from "@darwin/shared";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  History,
  Layers,
  Moon,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wand2,
  X,
} from "lucide-react";

interface HomeViewProps {
  skills: SkillManifest[];
  recentRuns: SkillExecutionResult[];
  approvals: ApprovalRecord[];
  bootstrap: BootstrapResponse | null;
  activeSkillId: string | null;
  activeConnectors: ConnectorService[];
  activeConnectorPulses: Record<string, number>;
  latestCheckpointId: string | null;
  isRunning: boolean;
  isNightShiftRunning: boolean;
  refreshingSkillId: string | null;
  onSubmitPrompt: (
    prompt: string,
    opts?: { forceGenesis?: boolean; useActiveContext?: boolean },
  ) => Promise<unknown>;
  onOpenWorkspaceSkill: (skillId: string, opts?: { openEvolve?: boolean }) => void;
  onRefreshSkill: (skillId: string) => Promise<unknown>;
  onDeleteSkill: (skillId: string) => Promise<boolean>;
  onApproveProposal: (id: string) => Promise<unknown>;
  onRejectProposal: (id: string) => Promise<unknown>;
  onClearActiveContext: () => void;
  onTriggerNightShift: () => Promise<unknown>;
  onOpenNightShift: () => void;
  onOpenTimeMachine: () => void;
}

interface ParsedPanelPreview {
  specsChecked?: number;
  issuesScanned?: number;
  highCount?: number;
  items: Array<{
    specName: string;
    issueNumber?: number;
    issueTitle: string;
    priority: string;
    reason?: string;
  }>;
  aiSummary?: string;
}

const QUICK_BLUEPRINTS = [
  {
    id: "drift",
    title: "Spec Drift Tracker",
    category: "Box + GitHub",
    prompt:
      "Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker.",
  },
  {
    id: "release",
    title: "Release Readiness Board",
    category: "Release Ops",
    prompt:
      "Audit open GitHub issues and Box roadmap specs to build a release readiness priority matrix.",
  },
  {
    id: "triage",
    title: "Repository Triage Pulse",
    category: "Issue Intelligence",
    prompt:
      "Inspect open GitHub issues, categorize urgent blockers vs tech debt, and build an interactive triage dashboard.",
  },
] as const;

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 18) return "Good afternoon.";
  return "Good evening.";
}

function parsePanelPreview(data: unknown): ParsedPanelPreview | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: ParsedPanelPreview["items"] = [];
  for (const raw of rawItems.slice(0, 3)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    items.push({
      specName: typeof item.specName === "string" ? item.specName : "Specification",
      issueNumber: typeof item.issueNumber === "number" ? item.issueNumber : undefined,
      issueTitle:
        typeof item.issueTitle === "string"
          ? item.issueTitle
          : typeof item.title === "string"
            ? item.title
            : "Finding",
      priority: typeof item.priority === "string" ? item.priority : "medium",
      reason: typeof item.reason === "string" ? item.reason : undefined,
    });
  }

  const breakdown =
    obj.severityBreakdown && typeof obj.severityBreakdown === "object"
      ? (obj.severityBreakdown as Record<string, unknown>)
      : null;

  return {
    specsChecked: typeof obj.specsChecked === "number" ? obj.specsChecked : undefined,
    issuesScanned: typeof obj.issuesScanned === "number" ? obj.issuesScanned : undefined,
    highCount:
      breakdown && typeof breakdown.high === "number"
        ? breakdown.high
        : items.length > 0
          ? items.filter((i) => i.priority.toLowerCase() === "high").length
          : undefined,
    items,
    aiSummary: typeof obj.aiSummary === "string" ? obj.aiSummary : undefined,
  };
}

export function HomeView({
  skills,
  recentRuns,
  approvals,
  bootstrap,
  activeSkillId,
  activeConnectors,
  activeConnectorPulses,
  latestCheckpointId,
  isRunning,
  isNightShiftRunning,
  refreshingSkillId,
  onSubmitPrompt,
  onOpenWorkspaceSkill,
  onRefreshSkill,
  onDeleteSkill,
  onApproveProposal,
  onRejectProposal,
  onClearActiveContext,
  onTriggerNightShift,
  onOpenNightShift,
  onOpenTimeMachine,
}: HomeViewProps) {
  const [prompt, setPrompt] = useState("");
  const [forceGenesis, setForceGenesis] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);

  const greeting = useMemo(() => getGreeting(), []);
  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === "PENDING_APPROVAL"),
    [approvals],
  );
  const activeSkill = skills.find((s) => s.id === activeSkillId) ?? null;
  const featuredSkill = activeSkill ?? skills[0] ?? null;
  const secondarySkills = useMemo(
    () =>
      featuredSkill ? skills.filter((s) => s.id !== featuredSkill.id) : [],
    [skills, featuredSkill],
  );

  const latestRunBySkill = useMemo(() => {
    const map = new Map<string, SkillExecutionResult>();
    for (const run of recentRuns) {
      if (!map.has(run.skillId)) {
        map.set(run.skillId, run);
      }
    }
    return map;
  }, [recentRuns]);

  const featuredRun = featuredSkill
    ? latestRunBySkill.get(featuredSkill.id)
    : undefined;
  const featuredPreview = useMemo(
    () => parsePanelPreview(featuredRun?.data),
    [featuredRun],
  );

  const stats = bootstrap?.stats;
  const totalModelCalls = stats
    ? stats.ollamaCalls + stats.typesafeCalls + stats.frontierCalls
    : 0;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isRunning) return;
    setPrompt("");
    await onSubmitPrompt(trimmed, {
      forceGenesis,
      useActiveContext: Boolean(activeSkill),
    });
  };

  const handleApprovalAction = async (
    id: string,
    fn: (approvalId: string) => Promise<unknown>,
  ) => {
    setBusyApprovalId(id);
    try {
      await fn(id);
    } finally {
      setBusyApprovalId(null);
    }
  };

  const firstPending = pendingApprovals[0];

  return (
    <div className="h-full overflow-y-auto px-6 md:px-8 py-7">
      <div className="max-w-[1180px] mx-auto space-y-6 os-animate-in pb-8">
        {/* Editorial Header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Fly Sprite Personal OS · Zero VM Credentials
            </div>
            <h1 className="font-serif-display text-[44px] md:text-[52px] leading-[1.02] tracking-[-0.02em] text-[var(--ink-primary)]">
              {greeting}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Living TypeScript panels on persistent <span className="font-mono text-xs">ext4</span> storage, semantic recall, and dry-run verified briefings.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onOpenTimeMachine}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>
                {activeConnectors.length} connectors ·{" "}
                {latestCheckpointId ? `Snapshot ${latestCheckpointId}` : "ext4 ready"}
              </span>
            </button>

            <button
              type="button"
              disabled={isNightShiftRunning}
              onClick={() => void onTriggerNightShift()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Moon
                className={`h-3.5 w-3.5 text-[var(--accent)] ${
                  isNightShiftRunning ? "animate-spin" : ""
                }`}
              />
              <span>
                {isNightShiftRunning ? "Sweeping..." : "Run Night Shift"}
              </span>
            </button>
          </div>
        </header>

        {/* Sculpted Command Surface */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="os-panel-elevated rounded-2xl p-4 focus-within:border-[var(--accent-border)] transition"
        >
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Describe a capability to synthesize, inspect open GitHub drift against Box specs, or ask about an active panel..."
            className="w-full resize-none bg-transparent text-[15px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-1 border-t border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 flex-wrap">
              {activeSkill && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--accent-tint)] text-[var(--accent)] border border-[var(--accent-border)]">
                  <span>Context: {activeSkill.name}</span>
                  <button
                    type="button"
                    onClick={onClearActiveContext}
                    aria-label="Clear active skill context"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={() => setForceGenesis((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  forceGenesis
                    ? "bg-[var(--accent-tint)] text-[var(--accent)] border-[var(--accent-border)]"
                    : "bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
                }`}
                title="Bypass Pinecone recall and synthesize a brand new tool"
              >
                <span>New skill mode: {forceGenesis ? "On" : "Auto"}</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-[11px] font-mono text-[var(--ink-muted)]">
                Enter to run · ⌘K
              </span>

              <button
                type="submit"
                disabled={isRunning || !prompt.trim()}
                aria-label="Run command"
                className="h-9 w-9 rounded-full bg-[var(--ink-primary)] text-[var(--os-base)] inline-flex items-center justify-center hover:opacity-85 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
              >
                {isRunning ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Asymmetric 12-Col Living Panels Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: Embedded Live Featured Panel & Installed Skills */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Living Panels ({skills.length})
              </span>
              {featuredSkill && (
                <button
                  type="button"
                  onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Open full Studio →
                </button>
              )}
            </div>

            {!featuredSkill ? (
              <div className="os-panel rounded-2xl p-8 text-center space-y-2 border-dashed">
                <Layers className="h-5 w-5 mx-auto text-[var(--ink-muted)]" />
                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  No installed panels yet
                </p>
                <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto leading-relaxed">
                  Select a blueprint on the right or enter a task above to
                  synthesize, verify, and pin your first permanent micro-app.
                </p>
              </div>
            ) : (
              <div className="os-panel rounded-2xl p-5 space-y-4">
                {/* Featured Panel Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
                        {featuredSkill.name}
                      </h2>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        v{featuredSkill.version}
                      </span>
                      {featuredRun && (
                        <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                          · {featuredRun.durationMs}ms
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed line-clamp-2">
                      {featuredSkill.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void onRefreshSkill(featuredSkill.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-primary)] border border-[var(--border-hairline)] transition cursor-pointer disabled:opacity-50"
                      title="Refresh live connector data"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${
                          refreshingSkillId === featuredSkill.id ? "animate-spin" : ""
                        }`}
                      />
                      <span>Refresh</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenWorkspaceSkill(featuredSkill.id, { openEvolve: true })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-primary)] border border-[var(--border-hairline)] transition cursor-pointer"
                      title="Evolve this panel"
                    >
                      <Wand2 className="h-3 w-3" />
                      <span>Evolve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId !== featuredSkill.id ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(featuredSkill.id)}
                        aria-label={`Uninstall ${featuredSkill.name}`}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--status-err)] hover:bg-[var(--status-err-bg)] transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteSkill(featuredSkill.id);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--status-err-bg)] text-[var(--status-err)] border border-[var(--status-err-border)] cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label="Cancel removal"
                          className="p-1 text-[var(--ink-muted)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Embedded Panel Metrics & Findings */}
                {featuredPreview &&
                (featuredPreview.items.length > 0 ||
                  featuredPreview.specsChecked !== undefined) ? (
                  <div className="space-y-3 pt-1">
                    {(featuredPreview.specsChecked !== undefined ||
                      featuredPreview.issuesScanned !== undefined) && (
                      <div className="grid grid-cols-3 gap-2.5">
                        <MetricTile
                          label="Specs Checked"
                          value={String(featuredPreview.specsChecked ?? "—")}
                        />
                        <MetricTile
                          label="Issues Scanned"
                          value={String(featuredPreview.issuesScanned ?? "—")}
                        />
                        <MetricTile
                          label="High Drift"
                          value={String(
                            featuredPreview.highCount ?? featuredPreview.items.length,
                          )}
                          tone={
                            (featuredPreview.highCount ?? 0) > 0 ? "err" : "neutral"
                          }
                        />
                      </div>
                    )}

                    {featuredPreview.items.length > 0 && (
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--os-surface-solid)] divide-y divide-[var(--border-hairline)] overflow-hidden">
                        {featuredPreview.items.map((item, idx) => (
                          <button
                            key={`${item.specName}-${idx}`}
                            type="button"
                            onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--os-surface-subtle)] transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[var(--ink-primary)] truncate">
                                {item.issueTitle}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                                {item.specName}
                                {item.issueNumber !== undefined
                                  ? ` · #${item.issueNumber}`
                                  : ""}
                              </div>
                            </div>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase shrink-0 border"
                              style={
                                item.priority.toLowerCase() === "high"
                                  ? {
                                      backgroundColor: "var(--status-err-bg)",
                                      color: "var(--status-err)",
                                      borderColor: "var(--status-err-border)",
                                    }
                                  : {
                                      backgroundColor: "var(--status-warn-bg)",
                                      color: "var(--status-warn)",
                                      borderColor: "var(--status-warn-border)",
                                    }
                              }
                            >
                              {item.priority}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : featuredRun ? (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--ink-secondary)]">
                    {featuredRun.summary}
                  </div>
                ) : null}

                {/* Subtle Metadata Footer */}
                <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-muted)]">
                  <span>
                    {featuredSkill.requiredConnectors.join(" · ")} ·{" "}
                    {featuredSkill.usageCount} runs
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                    className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                  >
                    Interactive panel &amp; Propose Fix →
                  </button>
                </div>
              </div>
            )}

            {/* Additional Installed Panels */}
            {secondarySkills.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {secondarySkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="os-panel os-interactive rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                          {skill.name}
                        </h3>
                        <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                          v{skill.version}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] line-clamp-2">
                        {skill.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() => onOpenWorkspaceSkill(skill.id)}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Open Panel →
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSkill(skill.id)}
                        aria-label={`Remove ${skill.name}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--status-err)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right 5 Cols: Proactive Briefing, Blueprints & Hardware Status */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Proactive Briefing */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  Proactive Briefing
                </span>
                {pendingApprovals.length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenNightShift}
                    className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    View all ({pendingApprovals.length}) →
                  </button>
                )}
              </div>

              {firstPending ? (
                <div className="os-panel rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border"
                      style={{
                        backgroundColor: "var(--status-warn-bg)",
                        color: "var(--status-warn)",
                        borderColor: "var(--status-warn-border)",
                      }}
                    >
                      <ShieldAlert className="h-3 w-3" />
                      <span>
                        {firstPending.riskClass}
                        {typeof firstPending.confidence === "number"
                          ? ` · p=${firstPending.confidence.toFixed(2)}`
                          : ""}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">
                      Pending Review
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)] leading-snug">
                      {firstPending.title}
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed line-clamp-3">
                      {firstPending.rationale}
                    </p>
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-[var(--os-code-bg)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--ink-secondary)] truncate">
                    {firstPending.dryRunPreview}
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={busyApprovalId === firstPending.id}
                      onClick={() =>
                        void handleApprovalAction(
                          firstPending.id,
                          onApproveProposal,
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Approve &amp; Execute</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyApprovalId === firstPending.id}
                      onClick={() =>
                        void handleApprovalAction(
                          firstPending.id,
                          onRejectProposal,
                        )
                      }
                      className="px-3 py-2 rounded-xl text-xs font-medium bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] transition cursor-pointer disabled:opacity-50"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ) : (
                <div className="os-panel rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">
                      No pending briefings
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      Trigger Night Shift to scan Box &amp; GitHub.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isNightShiftRunning}
                    onClick={() => void onTriggerNightShift()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-primary)] border border-[var(--border-hairline)] cursor-pointer disabled:opacity-50"
                  >
                    Scan
                  </button>
                </div>
              )}
            </div>

            {/* Quick Blueprints (Clean Hairline Rows) */}
            <div className="os-panel rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Quick Blueprints
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {QUICK_BLUEPRINTS.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      void onSubmitPrompt(bp.prompt, { useActiveContext: false })
                    }
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--os-surface-subtle)] transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink-primary)]">
                        {bp.title}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--ink-muted)]">
                        {bp.category}
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {/* Fly Sprite Connectors & Runtime Readout */}
            <div className="os-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  Sprites Gateway
                </span>
                <span className="text-[var(--ink-secondary)]">
                  {stats?.pineconeVectors ?? 0} vectors · {totalModelCalls} calls
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeConnectors.map((conn) => {
                  const active = Boolean(activeConnectorPulses[conn]);
                  return (
                    <span
                      key={conn}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition ${
                        active
                          ? "bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--ink-primary)]"
                          : "bg-[var(--os-surface-solid)] border-[var(--border-hairline)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: "var(--status-ok)" }}
                      />
                      <span>{conn}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "err";
}) {
  return (
    <div className="px-3 py-2.5 rounded-xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)]">
      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
        {label}
      </div>
      <div
        className="mt-0.5 text-lg font-semibold font-mono tabular-nums"
        style={{
          color: tone === "err" ? "var(--status-err)" : "var(--ink-primary)",
        }}
      >
        {value}
      </div>
    </div>
  );
}
