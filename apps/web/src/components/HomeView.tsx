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
  GitBranch,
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
  repo?: string;
  specsChecked?: number;
  prsScanned?: number;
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

const SUGGESTED_PUBLIC_REPOS = ["superfly/flyctl", "oven-sh/bun"] as const;

function normalizeRepoSlug(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "")
    .replace(/\s+/g, "");
}

function buildQuickBlueprints(targetRepo: string | null) {
  if (targetRepo) {
    return [
      {
        id: "triage",
        title: "Live Repo Issue & PR Triage",
        category: `GitHub Live · ${targetRepo}`,
        prompt: `Inspect open GitHub issues and pull requests for ${targetRepo}, classify urgent bugs, reliability blockers, and stale PRs, and build an interactive triage dashboard with priority filters.`,
      },
      {
        id: "release",
        title: "Release Readiness & PR Radar",
        category: `Release Ops · ${targetRepo}`,
        prompt: `Audit open pull requests and high-priority issues in ${targetRepo} to build an interactive release readiness board with blocker severity and merge recommendations.`,
      },
      {
        id: "drift",
        title: "Spec Drift vs Repo Issues",
        category: `Box + GitHub · ${targetRepo}`,
        prompt: `Cross-reference my specs in Box against open GitHub issues in ${targetRepo}, detect architectural drift or gaps, and build an interactive drift tracker.`,
      },
    ];
  }

  return [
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
      title: "Live Repo Triage & PR Radar",
      category: "Any Public Repo",
      prompt:
        "Inspect open GitHub issues and pull requests for superfly/flyctl, classify urgent bugs, reliability blockers, and stale PRs, and build an interactive triage dashboard with priority filters.",
    },
  ];
}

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
      specName: typeof item.specName === "string" ? item.specName : "Finding",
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
    repo: typeof obj.repo === "string" && obj.repo.trim() ? obj.repo.trim() : undefined,
    specsChecked: typeof obj.specsChecked === "number" ? obj.specsChecked : undefined,
    prsScanned:
      typeof obj.prsScanned === "number"
        ? obj.prsScanned
        : typeof obj.pullRequestsScanned === "number"
          ? obj.pullRequestsScanned
          : undefined,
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
  const [targetRepoInput, setTargetRepoInput] = useState("");
  const [forceGenesis, setForceGenesis] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);

  const greeting = useMemo(() => getGreeting(), []);
  const normalizedRepo = useMemo(
    () => normalizeRepoSlug(targetRepoInput),
    [targetRepoInput],
  );
  const hasValidTargetRepo =
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]+$/.test(normalizedRepo);
  const quickBlueprints = useMemo(
    () => buildQuickBlueprints(hasValidTargetRepo ? normalizedRepo : null),
    [hasValidTargetRepo, normalizedRepo],
  );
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
    const effectivePrompt =
      hasValidTargetRepo &&
      !trimmed.toLowerCase().includes(normalizedRepo.toLowerCase())
        ? `${trimmed} for ${normalizedRepo}`
        : trimmed;
    setPrompt("");
    await onSubmitPrompt(effectivePrompt, {
      forceGenesis,
      useActiveContext: Boolean(activeSkill) && !hasValidTargetRepo,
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
    <div className="h-full overflow-y-auto px-6 md:px-8 pt-4 pb-10">
      <div className="max-w-[1140px] mx-auto space-y-6 os-animate-in">
        {/* Serene Editorial Greeting Row */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-serif-display text-[48px] md:text-[54px] leading-[1.01] tracking-[-0.02em] text-[var(--ink-primary)]">
              {greeting}
            </h1>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Persistent Fly Sprite · {activeConnectors.length} live connectors · 0 VM secrets
              {latestCheckpointId ? (
                <>
                  {" · "}
                  <button
                    type="button"
                    onClick={onOpenTimeMachine}
                    className="font-mono text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline-offset-4 hover:underline cursor-pointer"
                  >
                    Snapshot {latestCheckpointId}
                  </button>
                </>
              ) : null}
            </p>
          </div>

          <button
            type="button"
            disabled={isNightShiftRunning}
            onClick={() => void onTriggerNightShift()}
            className="os-glass-pill rounded-full px-4 py-2 inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-white/75 transition cursor-pointer disabled:opacity-50"
          >
            <Moon
              className={`h-3.5 w-3.5 text-[var(--accent)] ${
                isNightShiftRunning ? "animate-spin" : ""
              }`}
            />
            <span>
              {isNightShiftRunning ? "Sweeping..." : "Night Shift"}
            </span>
          </button>
        </header>

        {/* Floating Frosted Glass Command Capsule */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="os-panel-elevated rounded-[26px] px-5 py-4 focus-within:bg-white/80 transition"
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
            placeholder={
              hasValidTargetRepo
                ? `Analyze ${normalizedRepo}, synthesize a custom dashboard, or audit Box vs GitHub drift...`
                : "Target any public GitHub repo (e.g. superfly/flyctl), inspect Box vs GitHub drift, or ask about a panel..."
            }
            className="w-full resize-none bg-transparent text-[15px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 mt-1 border-t border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 flex-wrap">
              {activeSkill && !hasValidTargetRepo && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--accent-tint)] text-[var(--accent)]">
                  <span>{activeSkill.name}</span>
                  <button
                    type="button"
                    onClick={onClearActiveContext}
                    aria-label="Clear active skill context"
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/55 border border-white/80 text-[11px] focus-within:bg-white/85 transition">
                <GitBranch className="h-3 w-3 text-[var(--accent)] shrink-0" />
                <input
                  type="text"
                  value={targetRepoInput}
                  onChange={(e) => setTargetRepoInput(e.target.value)}
                  aria-label="Target GitHub repository"
                  placeholder="owner/repo (any public repo)"
                  className="w-[172px] sm:w-[196px] bg-transparent font-mono text-[11px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                {targetRepoInput ? (
                  <button
                    type="button"
                    onClick={() => setTargetRepoInput("")}
                    aria-label="Clear target repository"
                    className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>

              {!targetRepoInput && (
                <div className="hidden md:inline-flex items-center gap-1">
                  {SUGGESTED_PUBLIC_REPOS.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => setTargetRepoInput(slug)}
                      className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/40 hover:bg-white/75 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-white/70 transition cursor-pointer"
                    >
                      {slug}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setForceGenesis((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                  forceGenesis
                    ? "bg-[var(--accent-tint)] text-[var(--accent)]"
                    : "bg-white/40 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-white/65"
                }`}
                title="Bypass recall to synthesize a brand new skill"
              >
                <span>New skill: {forceGenesis ? "On" : "Auto"}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={isRunning || !prompt.trim()}
              aria-label="Run command"
              className="h-9 w-9 rounded-full bg-[var(--ink-primary)] text-white inline-flex items-center justify-center hover:opacity-85 transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed shrink-0"
            >
              {isRunning ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </div>
        </form>

        {/* De-Cluttered 12-Col Frosted Glass Desktop Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: Featured Living Panel */}
          <section className="lg:col-span-7 space-y-4">
            {!featuredSkill ? (
              <div className="os-panel rounded-[24px] p-9 text-center space-y-2">
                <Layers className="h-5 w-5 mx-auto text-[var(--ink-muted)]" />
                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  No installed panels yet
                </p>
                <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto leading-relaxed">
                  Choose a blueprint on the right or ask Darwin above to
                  synthesize and pin your first permanent micro-app.
                </p>
              </div>
            ) : (
              <div className="os-panel rounded-[24px] p-5 space-y-4">
                {/* Clean Minimal Panel Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
                    <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] truncate">
                      {featuredSkill.name}
                    </h2>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      v{featuredSkill.version}
                    </span>
                    {featuredPreview?.repo && (
                      <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/55 border border-white/80 font-mono text-[10px] text-[var(--ink-secondary)] truncate max-w-[190px]">
                        <GitBranch className="h-2.5 w-2.5 text-[var(--accent)] shrink-0" />
                        <span className="truncate">{featuredPreview.repo}</span>
                      </span>
                    )}
                    {featuredRun && (
                      <span className="hidden sm:inline font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                        · {featuredRun.durationMs}ms
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void onRefreshSkill(featuredSkill.id)}
                      title="Refresh live connector data"
                      aria-label="Refresh panel"
                      className="h-8 w-8 rounded-full inline-flex items-center justify-center bg-white/45 hover:bg-white/80 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-white/75 transition cursor-pointer disabled:opacity-45"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          refreshingSkillId === featuredSkill.id ? "animate-spin" : ""
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenWorkspaceSkill(featuredSkill.id, { openEvolve: true })
                      }
                      title="Evolve this panel"
                      aria-label="Evolve panel"
                      className="h-8 w-8 rounded-full inline-flex items-center justify-center bg-white/45 hover:bg-white/80 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-white/75 transition cursor-pointer"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId !== featuredSkill.id ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(featuredSkill.id)}
                        aria-label={`Uninstall ${featuredSkill.name}`}
                        title="Uninstall panel"
                        className="h-8 w-8 rounded-full inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-err)] hover:bg-white/60 transition cursor-pointer"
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
                          className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--status-err-bg)] text-[var(--status-err)] cursor-pointer"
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

                {/* Unified Translucent KPI Strip (1 clean glass strip divided by hairlines) */}
                {featuredPreview &&
                  (featuredPreview.specsChecked !== undefined ||
                    featuredPreview.prsScanned !== undefined ||
                    featuredPreview.issuesScanned !== undefined) && (
                    <div className="grid grid-cols-3 rounded-2xl bg-white/40 border border-white/70 divide-x divide-[var(--border-hairline)] overflow-hidden">
                      <UnifiedStat
                        label={
                          featuredPreview.specsChecked !== undefined &&
                          featuredPreview.specsChecked > 0
                            ? "Specs"
                            : featuredPreview.prsScanned !== undefined
                              ? "Open PRs"
                              : "Specs"
                        }
                        value={String(
                          featuredPreview.specsChecked !== undefined &&
                            featuredPreview.specsChecked > 0
                            ? featuredPreview.specsChecked
                            : (featuredPreview.prsScanned ??
                                featuredPreview.specsChecked ??
                                "—"),
                        )}
                      />
                      <UnifiedStat
                        label="Issues"
                        value={String(featuredPreview.issuesScanned ?? "—")}
                      />
                      <UnifiedStat
                        label="High Priority"
                        value={String(
                          featuredPreview.highCount ?? featuredPreview.items.length,
                        )}
                        tone={
                          (featuredPreview.highCount ?? 0) > 0 ? "err" : "neutral"
                        }
                      />
                    </div>
                  )}

                {/* Translucent Hairline Drift Rows */}
                {featuredPreview && featuredPreview.items.length > 0 ? (
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {featuredPreview.items.map((item, idx) => (
                      <button
                        key={`${item.specName}-${idx}`}
                        type="button"
                        onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                        className="w-full py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-white/45 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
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
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase shrink-0"
                          style={
                            item.priority.toLowerCase() === "high"
                              ? {
                                  backgroundColor: "var(--status-err-bg)",
                                  color: "var(--status-err)",
                                }
                              : {
                                  backgroundColor: "var(--status-warn-bg)",
                                  color: "var(--status-warn)",
                                }
                          }
                        >
                          {item.priority}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : featuredRun ? (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {featuredRun.summary}
                  </p>
                ) : null}

                {/* Subtle Footer */}
                <div className="pt-2.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-muted)]">
                  <span>
                    {featuredSkill.requiredConnectors.join(" · ")} ·{" "}
                    {featuredSkill.usageCount} runs
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceSkill(featuredSkill.id)}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Studio →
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
                    className="os-panel os-interactive rounded-[22px] p-4 flex flex-col justify-between gap-3"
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
                        Open →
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

          {/* Right 5 Cols: Proactive Briefing, Blueprints & Compact Sprites Strip */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Proactive Briefing */}
            {firstPending ? (
              <div className="os-panel rounded-[24px] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono"
                    style={{
                      backgroundColor: "var(--status-warn-bg)",
                      color: "var(--status-warn)",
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
                  <button
                    type="button"
                    onClick={onOpenNightShift}
                    className="text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    Briefing ({pendingApprovals.length}) →
                  </button>
                </div>

                <div className="space-y-1">
                  <h3 className="text-[14px] font-semibold text-[var(--ink-primary)] leading-snug">
                    {firstPending.title}
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed line-clamp-2">
                    {firstPending.rationale}
                  </p>
                </div>

                <div className="px-3 py-2 rounded-xl bg-white/45 border border-white/70 font-mono text-[11px] text-[var(--ink-secondary)] truncate">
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
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer disabled:opacity-50"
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
                    className="px-3.5 py-2 rounded-full text-xs font-medium bg-white/50 hover:bg-white/80 text-[var(--ink-secondary)] border border-white/75 transition cursor-pointer disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ) : (
              <div className="os-panel rounded-[24px] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">
                    All briefings clear
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">
                    Run Night Shift to scan Box &amp; GitHub.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isNightShiftRunning}
                  onClick={() => void onTriggerNightShift()}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/60 hover:bg-white/85 text-[var(--ink-primary)] border border-white/80 cursor-pointer disabled:opacity-50"
                >
                  Scan
                </button>
              </div>
            )}

            {/* Quick Blueprints */}
            <div className="os-panel rounded-[24px] overflow-hidden">
              <div className="px-5 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  Quick Blueprints
                </span>
                {hasValidTargetRepo && (
                  <span className="font-mono text-[10px] text-[var(--accent)] truncate">
                    for {normalizedRepo}
                  </span>
                )}
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {quickBlueprints.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      void onSubmitPrompt(bp.prompt, { useActiveContext: false })
                    }
                    className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/45 transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink-primary)]">
                        {bp.title}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                        {bp.category}
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Sprites Gateway Glass Strip */}
            <div className="os-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-secondary)]">
              <div className="flex flex-wrap items-center gap-3">
                {activeConnectors.map((conn) => {
                  const active = Boolean(activeConnectorPulses[conn]);
                  return (
                    <span
                      key={conn}
                      className={`inline-flex items-center gap-1.5 transition ${
                        active ? "text-[var(--ink-primary)] font-medium" : ""
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: active
                            ? "var(--accent)"
                            : "var(--status-ok)",
                        }}
                      />
                      <span>{conn}</span>
                    </span>
                  );
                })}
              </div>
              <span className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                {stats?.pineconeVectors ?? 0} vec · {totalModelCalls} calls
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function UnifiedStat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "err";
}) {
  return (
    <div className="px-4 py-3">
      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
        {label}
      </div>
      <div
        className="mt-0.5 text-xl font-semibold font-mono tabular-nums"
        style={{
          color: tone === "err" ? "var(--status-err)" : "var(--ink-primary)",
        }}
      >
        {value}
      </div>
    </div>
  );
}
