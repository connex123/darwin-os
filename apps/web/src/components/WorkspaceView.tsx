import { useEffect, useState } from "react";
import {
  API_ROUTES,
  type SkillExecutionResult,
  type SkillManifest,
  type SkillSourceResponse,
  type TelemetryEvent,
} from "@darwin/shared";
import {
  Braces,
  Code2,
  FlaskConical,
  History,
  Layout,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Send,
  Sparkles,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { GenesisFeed } from "./GenesisFeed";

type StudioSubView = "app" | "code" | "test" | "json";

interface WorkspaceViewProps {
  skills: SkillManifest[];
  activeSkill: SkillManifest | null;
  activeUiUrl: string | null;
  activeRunResult: SkillExecutionResult | null;
  events: TelemetryEvent[];
  isRunning: boolean;
  isEvolving: boolean;
  refreshingSkillId: string | null;
  feedOpen: boolean;
  evolveComposerOpen: boolean;
  onToggleFeed: () => void;
  onSetEvolveComposerOpen: (open: boolean) => void;
  onSelectSkill: (id: string) => void;
  onRefreshSkill: (id: string) => Promise<unknown>;
  onEvolveSkill: (id: string, instruction: string) => Promise<unknown>;
  onSubmitPrompt: (
    prompt: string,
    opts?: { forceGenesis?: boolean; useActiveContext?: boolean },
  ) => Promise<unknown>;
  onBackHome: () => void;
}

const EVOLVE_PRESETS = [
  "Add interactive Propose Fix Issue action buttons on each item using DARWIN_PROPOSE_ACTION",
  "Add live severity & status filter chips plus a summary metrics header",
  "Add expandable detail drawers and compact CSV/JSON copy controls",
] as const;

export function WorkspaceView({
  skills,
  activeSkill,
  activeUiUrl,
  activeRunResult,
  events,
  isRunning,
  isEvolving,
  refreshingSkillId,
  feedOpen,
  evolveComposerOpen,
  onToggleFeed,
  onSetEvolveComposerOpen,
  onSelectSkill,
  onRefreshSkill,
  onEvolveSkill,
  onSubmitPrompt,
  onBackHome,
}: WorkspaceViewProps) {
  const [subView, setSubView] = useState<StudioSubView>("app");
  const [sourceData, setSourceData] = useState<SkillSourceResponse | null>(null);
  const [evolveInstruction, setEvolveInstruction] = useState("");
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [forceGenesis, setForceGenesis] = useState(false);

  useEffect(() => {
    if (!activeSkill) {
      setSourceData(null);
      return;
    }
    let cancelled = false;
    fetch(API_ROUTES.skillSource(activeSkill.id))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setSourceData(data as SkillSourceResponse);
        }
      })
      .catch(() => {
        // Ignore transient source load errors
      });
    return () => {
      cancelled = true;
    };
  }, [activeSkill, activeRunResult?.runId]);

  const handleEvolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSkill || !evolveInstruction.trim() || isEvolving || isRunning) {
      return;
    }
    const text = evolveInstruction.trim();
    const res = await onEvolveSkill(activeSkill.id, text);
    if (res) {
      setEvolveInstruction("");
      onSetEvolveComposerOpen(false);
      setSubView("app");
    }
  };

  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = followUpPrompt.trim();
    if (!trimmed || isRunning) return;
    setFollowUpPrompt("");
    await onSubmitPrompt(trimmed, {
      forceGenesis,
      useActiveContext: Boolean(activeSkill),
    });
  };

  if (!activeSkill) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="darwin-glass-elevated rounded-2xl p-8 max-w-md text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
            <Sparkles className="h-6 w-6 text-emerald-300" />
          </div>
          <h2 className="text-base font-semibold text-zinc-100">
            No Active Micro-App Selected
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Return to Spatial Home to launch a starter mission or install a new
            autonomous micro-app onto your Fly Sprite.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition cursor-pointer"
          >
            Go to Spatial Home
          </button>
        </div>
      </div>
    );
  }

  const effectiveUiUrl =
    activeUiUrl ??
    (activeSkill.hasUI ? API_ROUTES.skillUi(activeSkill.id) : null);
  const isThisRefreshing = refreshingSkillId === activeSkill.id;
  const iframeKey = `${activeSkill.id}-${activeSkill.version}-${activeRunResult?.runId ?? "latest"}`;

  return (
    <div className="h-full flex min-h-0 overflow-hidden">
      {/* Main Studio Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Studio Toolbar */}
        <div className="shrink-0 px-4 py-2.5 border-b border-white/[0.08] darwin-glass flex flex-wrap items-center justify-between gap-2.5">
          {/* Skill Switcher Pills + Version / Execution Badges */}
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <div className="flex items-center gap-1 max-w-full overflow-x-auto">
              {skills.map((skill) => {
                const selected = skill.id === activeSkill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => onSelectSkill(skill.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                      selected
                        ? "bg-white/[0.1] text-zinc-50 border border-emerald-400/35"
                        : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-white/[0.06]"
                    }`}
                  >
                    <span>{skill.name}</span>
                    <span className="text-[10px] font-mono text-cyan-300">
                      v{skill.version}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeRunResult && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border ${
                  activeRunResult.cacheHit
                    ? "bg-cyan-500/12 text-cyan-200 border-cyan-400/30"
                    : "bg-violet-500/12 text-violet-200 border-violet-400/30"
                }`}
              >
                <Zap className="h-3 w-3" />
                {activeRunResult.cacheHit ? "Cache Hit" : "Genesis"} ·{" "}
                {activeRunResult.durationMs}ms
              </span>
            )}
          </div>

          {/* Right Studio Actions & View Switcher */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void onRefreshSkill(activeSkill.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/12 hover:bg-cyan-500/22 text-cyan-200 border border-cyan-400/30 transition cursor-pointer disabled:opacity-50"
              title="Re-run cached TypeScript skill directly with live connectors"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isThisRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh Live</span>
            </button>

            <button
              type="button"
              onClick={() => onSetEvolveComposerOpen(!evolveComposerOpen)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                evolveComposerOpen
                  ? "bg-violet-500/25 text-violet-100 border-violet-400/50"
                  : "bg-violet-500/12 hover:bg-violet-500/22 text-violet-200 border-violet-400/30"
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Evolve Skill</span>
            </button>

            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/40 border border-white/[0.08]">
              <SubTabBtn
                active={subView === "app"}
                onClick={() => setSubView("app")}
                icon={<Layout className="h-3.5 w-3.5" />}
                label="Live App"
              />
              <SubTabBtn
                active={subView === "code"}
                onClick={() => setSubView("code")}
                icon={<Code2 className="h-3.5 w-3.5" />}
                label="index.ts"
              />
              <SubTabBtn
                active={subView === "test"}
                onClick={() => setSubView("test")}
                icon={<FlaskConical className="h-3.5 w-3.5" />}
                label="index.test.ts"
              />
              <SubTabBtn
                active={subView === "json"}
                onClick={() => setSubView("json")}
                icon={<Braces className="h-3.5 w-3.5" />}
                label="JSON"
              />
            </div>

            <button
              type="button"
              onClick={onToggleFeed}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                feedOpen
                  ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                  : "bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border-white/[0.08]"
              }`}
              title="Toggle live Handoff & Genesis Telemetry Feed"
            >
              {feedOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span>Handoff Feed</span>
              <span className="px-1.5 rounded-full bg-black/40 text-[10px] font-mono text-zinc-300">
                {events.length}
              </span>
            </button>
          </div>
        </div>

        {/* Slide-down Inline Evolution Composer */}
        {evolveComposerOpen && (
          <form
            onSubmit={(e) => void handleEvolveSubmit(e)}
            className="shrink-0 px-4 py-3 border-b border-violet-400/25 bg-violet-950/20 backdrop-blur-md space-y-2.5 darwin-animate-in"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Wand2 className="h-3.5 w-3.5 text-violet-300" />
                <span className="font-semibold text-violet-100">
                  Self-Evolve {activeSkill.name} (v{activeSkill.version})
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/12 border border-cyan-400/25 text-[10px] font-mono text-cyan-200">
                  <History className="h-3 w-3" />
                  Auto-snapshots Sprite before edit
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSetEvolveComposerOpen(false)}
                className="p-1 rounded hover:bg-white/[0.08] text-zinc-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EVOLVE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setEvolveInstruction(preset)}
                  className="px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-violet-500/20 border border-white/[0.09] text-[11px] text-zinc-300 hover:text-violet-100 transition cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={evolveInstruction}
                onChange={(e) => setEvolveInstruction(e.target.value)}
                placeholder="Describe how Darwin should upgrade this skill & micro-app..."
                className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-white/[0.1] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-400/50"
              />
              <button
                type="submit"
                disabled={isEvolving || isRunning || !evolveInstruction.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-violet-500 hover:bg-violet-400 text-zinc-950 transition cursor-pointer disabled:opacity-45"
              >
                {isEvolving ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Evolving...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Apply Evolution</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Sandboxed Canvas / Source / Output Body */}
        <div className="flex-1 min-h-0 relative bg-black/25">
          {subView === "app" && (
            <>
              {effectiveUiUrl ? (
                <iframe
                  key={iframeKey}
                  title={activeSkill.name}
                  src={effectiveUiUrl}
                  sandbox="allow-scripts"
                  className="w-full h-full border-0 bg-[#06070a]"
                />
              ) : (
                <div className="h-full flex items-center justify-center p-6 text-xs text-zinc-500">
                  This skill has no generated HTML panel; inspect index.ts or JSON output.
                </div>
              )}
            </>
          )}

          {subView === "code" && (
            <CodePane
              filename={`workspace/skills/${activeSkill.id}/index.ts`}
              content={sourceData?.indexTs ?? "// Loading TypeScript module..."}
            />
          )}

          {subView === "test" && (
            <CodePane
              filename={`workspace/skills/${activeSkill.id}/index.test.ts`}
              content={sourceData?.testTs ?? "// Loading Bun test suite..."}
            />
          )}

          {subView === "json" && (
            <CodePane
              filename={`skills/${activeSkill.id} · latest output`}
              content={JSON.stringify(
                activeRunResult?.data ?? sourceData?.lastOutput ?? {},
                null,
                2,
              )}
            />
          )}
        </div>

        {/* Bottom Follow-Up Bar */}
        <form
          onSubmit={(e) => void handleFollowUpSubmit(e)}
          className="shrink-0 px-4 py-2.5 border-t border-white/[0.08] darwin-glass flex items-center gap-2.5"
        >
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/25 text-[11px] font-mono text-cyan-200 shrink-0">
            <span>{activeSkill.id}</span>
          </span>

          <input
            type="text"
            value={followUpPrompt}
            onChange={(e) => setFollowUpPrompt(e.target.value)}
            placeholder={`Run follow-up task or ask Darwin to build another app...`}
            className="flex-1 px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.09] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/45"
          />

          <button
            type="button"
            onClick={() => setForceGenesis((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono border transition cursor-pointer shrink-0 ${
              forceGenesis
                ? "bg-violet-500/20 text-violet-200 border-violet-400/40"
                : "bg-white/[0.04] text-zinc-400 border-white/[0.08] hover:text-zinc-200"
            }`}
          >
            Force Genesis
          </button>

          <button
            type="submit"
            disabled={isRunning || !followUpPrompt.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition cursor-pointer disabled:opacity-45 shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Run</span>
          </button>
        </form>
      </div>

      {/* Collapsible 340px Right Handoff Feed Drawer */}
      {feedOpen && (
        <aside className="hidden lg:flex w-[340px] shrink-0 h-full border-l border-white/[0.08] darwin-glass flex-col darwin-animate-drawer">
          <div className="flex-1 min-h-0">
            <GenesisFeed events={events} />
          </div>
        </aside>
      )}
    </div>
  );
}

function SubTabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
        active
          ? "bg-white/[0.12] text-zinc-50 shadow-xs"
          : "text-zinc-400 hover:text-zinc-200"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function CodePane({ filename, content }: { filename: string; content: string }) {
  return (
    <div className="h-full overflow-auto p-5 bg-[#06070a]">
      <div className="darwin-glass rounded-xl border border-white/[0.08] overflow-hidden">
        <div className="px-4 py-2 border-b border-white/[0.07] bg-white/[0.03] flex items-center justify-between text-[11px] font-mono text-zinc-400">
          <span>{filename}</span>
          <span>{content.split("\n").length} lines</span>
        </div>
        <pre className="p-4 text-xs font-mono text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
          {content}
        </pre>
      </div>
    </div>
  );
}
