import { useMemo, useState } from "react";
import type {
  ApprovalRecord,
  ConnectorService,
  SkillExecutionResult,
  SkillManifest,
} from "@darwin/shared";
import {
  ArrowUpRight,
  Check,
  Clock,
  Cpu,
  Layers,
  Moon,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";

interface HomeViewProps {
  skills: SkillManifest[];
  recentRuns: SkillExecutionResult[];
  approvals: ApprovalRecord[];
  activeSkillId: string | null;
  activeConnectors: ConnectorService[];
  activeConnectorPulses: Record<string, number>;
  isRunning: boolean;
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
  onOpenNightShift: () => void;
}

const STARTER_MISSIONS = [
  {
    id: "drift",
    badge: "Box + GitHub",
    title: "Spec Drift Tracker",
    description:
      "Cross-reference specs in Box against open GitHub issues, score severity, and render a live action board.",
    prompt:
      "Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker.",
  },
  {
    id: "release",
    badge: "Release Ops",
    title: "Release Readiness Board",
    description:
      "Audit open GitHub issues against Box roadmap specs to synthesize a launch readiness checklist.",
    prompt:
      "Audit open GitHub issues and Box roadmap specs to build a release readiness priority matrix.",
  },
  {
    id: "triage",
    badge: "Issue Intelligence",
    title: "Repository Triage Pulse",
    description:
      "Inspect all open GitHub issues, cluster by risk/urgency, and surface proposed remediation actions.",
    prompt:
      "Inspect open GitHub issues, categorize urgent blockers vs tech debt, and build an interactive triage dashboard.",
  },
] as const;

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function HomeView({
  skills,
  recentRuns,
  approvals,
  activeSkillId,
  activeConnectors,
  activeConnectorPulses,
  isRunning,
  refreshingSkillId,
  onSubmitPrompt,
  onOpenWorkspaceSkill,
  onRefreshSkill,
  onDeleteSkill,
  onApproveProposal,
  onRejectProposal,
  onClearActiveContext,
  onOpenNightShift,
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

  const latestRunBySkill = useMemo(() => {
    const map = new Map<string, SkillExecutionResult>();
    for (const run of recentRuns) {
      if (!map.has(run.skillId)) {
        map.set(run.skillId, run);
      }
    }
    return map;
  }, [recentRuns]);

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

  return (
    <div className="h-full overflow-y-auto px-6 py-8">
      <div className="max-w-4xl mx-auto space-y-8 darwin-animate-in">
        {/* Personalized Greeting + Active Connectors Strip */}
        <section className="text-center space-y-3 pt-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Self-Evolving Spatial OS · Persistent ext4 Fly Sprite</span>
          </div>

          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-zinc-50">
            {greeting}.{" "}
            <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-violet-300 bg-clip-text text-transparent">
              What should Darwin evolve today?
            </span>
          </h1>

          <p className="text-sm text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Ask in natural language. Darwin recalls cached tools from Pinecone in
            milliseconds or synthesizes, tests, and mounts new sandboxed micro-apps
            with zero raw secrets inside the VM.
          </p>

          {/* Active Sprites Connectors Pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {activeConnectors.map((connector) => {
              const pulsing = Boolean(activeConnectorPulses[connector]);
              return (
                <span
                  key={connector}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition ${
                    pulsing
                      ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_16px_-4px_rgba(16,185,129,0.7)]"
                      : "bg-white/[0.03] border-white/[0.07] text-zinc-400"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      pulsing ? "bg-emerald-300 animate-ping" : "bg-emerald-500/70"
                    }`}
                  />
                  <span>{connector}</span>
                </span>
              );
            })}
          </div>
        </section>

        {/* Centered Hero Dialog Composer */}
        <section className="space-y-3">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="darwin-glass-elevated rounded-2xl p-4 border border-white/[0.12] focus-within:border-emerald-400/45 transition shadow-2xl"
          >
            {/* Context / Toggle Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/[0.07]">
              <div className="flex items-center gap-2 flex-wrap">
                {activeSkill ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/12 border border-cyan-400/30 text-[11px] font-mono text-cyan-200">
                    <span>Context: {activeSkill.name}</span>
                    <button
                      type="button"
                      onClick={onClearActiveContext}
                      className="hover:text-white cursor-pointer"
                      title="Clear skill context so next prompt matches across all tools"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Semantic Pinecone Router Ready</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setForceGenesis((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border transition cursor-pointer ${
                  forceGenesis
                    ? "bg-violet-500/20 border-violet-400/45 text-violet-200"
                    : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
                }`}
                title="Bypass Pinecone cache hit and synthesize a brand new tool via Frontier Genesis"
              >
                <Cpu className="h-3 w-3" />
                <span>Force Genesis {forceGenesis ? "ON" : "OFF"}</span>
              </button>
            </div>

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
              placeholder="Ask Darwin to cross-reference Box specs with GitHub issues, synthesize a new tool, or inspect telemetry..."
              className="w-full resize-none bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none leading-relaxed"
            />

            <div className="flex items-center justify-between gap-3 pt-2.5">
              <span className="text-[11px] font-mono text-zinc-500">
                Enter to run · Shift+Enter for newline · Ctrl/Cmd+K for quick actions
              </span>

              <button
                type="submit"
                disabled={isRunning || !prompt.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-zinc-950 shadow-[0_0_24px_-6px_rgba(16,185,129,0.7)] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isRunning ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Running...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Execute</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* 3 Starter Mission Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {STARTER_MISSIONS.map((mission) => (
              <button
                key={mission.id}
                type="button"
                disabled={isRunning}
                onClick={() =>
                  void onSubmitPrompt(mission.prompt, {
                    useActiveContext: false,
                  })
                }
                className="darwin-glass darwin-card-hover rounded-xl p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer disabled:opacity-50"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-400/25 text-[10px] font-mono text-emerald-300">
                      {mission.badge}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
                  </div>
                  <div className="text-xs font-semibold text-zinc-100">
                    {mission.title}
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {mission.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Inline Proactive Action Feed (Pending Night Shift / Micro-App Proposals) */}
        {pendingApprovals.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-amber-300" />
                <h2 className="text-xs font-mono uppercase tracking-wider text-amber-200 font-semibold">
                  Proactive Action Queue ({pendingApprovals.length} Waiting)
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenNightShift}
                className="text-xs font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                Open Full Night Shift →
              </button>
            </div>

            <div className="space-y-2.5">
              {pendingApprovals.map((item) => {
                const isBusy = busyApprovalId === item.id;
                return (
                  <div
                    key={item.id}
                    className="darwin-glass rounded-2xl p-4 border border-amber-400/25 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-100">
                            {item.title}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/12 text-cyan-200 border border-cyan-400/30">
                            <ShieldAlert className="h-3 w-3" />
                            {item.riskClass}
                            {typeof item.confidence === "number"
                              ? ` · p=${item.confidence.toFixed(2)}`
                              : ""}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {item.rationale}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleApprovalAction(item.id, onApproveProposal)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 transition cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve &amp; Execute</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleApprovalAction(item.id, onRejectProposal)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] transition cursor-pointer disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>

                    <div className="px-3 py-1.5 rounded-lg bg-black/40 border border-white/[0.06] font-mono text-[11px] text-emerald-300/90 truncate">
                      {item.dryRunPreview}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Pinned Living Panels Bento Grid */}
        <section className="space-y-3 pb-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-300" />
              <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-300 font-semibold">
                Pinned Living Panels ({skills.length})
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              Persisted in /workspace/skills
            </span>
          </div>

          {skills.length === 0 ? (
            <div className="darwin-glass rounded-2xl p-8 text-center border border-dashed border-white/[0.1] space-y-2">
              <p className="text-sm font-medium text-zinc-200">
                No synthesized micro-apps installed yet
              </p>
              <p className="text-xs text-zinc-400">
                Pick one of the starter missions above or type a task to watch
                Darwin create its first permanent skill and interactive panel.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {skills.map((skill) => {
                const lastRun = latestRunBySkill.get(skill.id);
                const isThisRefreshing = refreshingSkillId === skill.id;
                const isConfirmingDelete = confirmDeleteId === skill.id;

                return (
                  <div
                    key={skill.id}
                    className="darwin-glass darwin-card-hover rounded-2xl p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-zinc-100 truncate">
                              {skill.name}
                            </h3>
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/12 border border-cyan-400/25 text-[10px] font-mono text-cyan-200">
                              v{skill.version}
                            </span>
                            {skill.hasUI && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 border border-emerald-400/25 text-[10px] font-mono text-emerald-300">
                                UI
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-500">
                            <span>{skill.id}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Zap className="h-3 w-3 text-cyan-400" />
                              {skill.usageCount} runs
                            </span>
                            {lastRun && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-zinc-400" />
                                  {lastRun.durationMs}ms
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                        {skill.description}
                      </p>

                      <div className="flex flex-wrap gap-1.5">
                        {skill.requiredConnectors.map((conn) => (
                          <span
                            key={conn}
                            className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.07] text-[10px] font-mono text-zinc-300"
                          >
                            {conn}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Bento Card Action Footer */}
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.07]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenWorkspaceSkill(skill.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.09] hover:bg-white/[0.15] text-zinc-100 border border-white/[0.1] transition cursor-pointer"
                        >
                          <span>Open Studio</span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-emerald-300" />
                        </button>

                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => void onRefreshSkill(skill.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-200 border border-cyan-400/25 transition cursor-pointer disabled:opacity-50"
                          title="Run zero-token live refresh against connectors"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              isThisRefreshing ? "animate-spin" : ""
                            }`}
                          />
                          <span>Refresh</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onOpenWorkspaceSkill(skill.id, { openEvolve: true })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-500/12 hover:bg-violet-500/20 text-violet-200 border border-violet-400/25 transition cursor-pointer"
                          title="Self-evolve this skill with new instructions"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Evolve</span>
                        </button>
                      </div>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(skill.id)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                          title={`Uninstall ${skill.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteSkill(skill.id);
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/40 cursor-pointer"
                          >
                            Confirm?
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
