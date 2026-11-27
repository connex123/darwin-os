import { useEffect, useState } from "react";
import {
  API_ROUTES,
  type SkillExecutionResult,
  type SkillManifest,
  type SkillSourceResponse,
  type TelemetryEvent,
} from "@darwin/shared";
import {
  ArrowUp,
  Braces,
  Code2,
  FlaskConical,
  History,
  Layout,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Wand2,
  X,
} from "lucide-react";
import { GenesisFeed } from "./GenesisFeed";
import type { OsTheme } from "./TopNavDock";

type StudioSubView = "app" | "code" | "test" | "json";

interface WorkspaceViewProps {
  theme: OsTheme;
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
  "Add severity & status filter chips plus a concise executive summary bar",
  "Add expandable detail rows and JSON copy controls",
] as const;

export function WorkspaceView({
  theme,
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
        <div className="os-panel-elevated rounded-2xl p-8 max-w-md text-center space-y-4">
          <h2 className="font-serif-display text-2xl text-[var(--ink-primary)]">
            No panel selected
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            Return to Home to launch a blueprint or synthesize your first
            self-updating micro-app.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  const baseUiUrl =
    activeUiUrl ??
    (activeSkill.hasUI ? API_ROUTES.skillUi(activeSkill.id) : null);
  const themedUiUrl = baseUiUrl
    ? baseUiUrl.includes("?")
      ? `${baseUiUrl}&theme=${theme}`
      : `${baseUiUrl}?theme=${theme}`
    : null;
  const isThisRefreshing = refreshingSkillId === activeSkill.id;
  const iframeKey = `${activeSkill.id}-${activeSkill.version}-${theme}-${activeRunResult?.runId ?? "latest"}`;

  return (
    <div className="h-full flex min-h-0 overflow-hidden">
      {/* Main Studio Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Studio Toolbar */}
        <div className="shrink-0 px-4 py-2.5 border-b border-[var(--border-hairline)] os-panel flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Skill Pills + Version/Latency Caption */}
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <div className="flex items-center gap-1 max-w-full overflow-x-auto">
              {skills.map((skill) => {
                const selected = skill.id === activeSkill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => onSelectSkill(skill.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                      selected
                        ? "bg-[var(--os-surface-solid)] text-[var(--ink-primary)] border border-[var(--border-strong)] shadow-xs"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent"
                    }`}
                  >
                    <span>{skill.name}</span>
                    <span className="text-[10px] font-mono text-[var(--ink-muted)]">
                      v{skill.version}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeRunResult && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
                <span>
                  {activeRunResult.cacheHit ? "Cached" : "Synthesized"} ·{" "}
                  {activeRunResult.durationMs}ms
                </span>
              </span>
            )}
          </div>

          {/* Center: Segmented View Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)]">
            <SubTabBtn
              active={subView === "app"}
              onClick={() => setSubView("app")}
              icon={<Layout className="h-3.5 w-3.5" />}
              label="Panel"
            />
            <SubTabBtn
              active={subView === "code"}
              onClick={() => setSubView("code")}
              icon={<Code2 className="h-3.5 w-3.5" />}
              label="Source"
            />
            <SubTabBtn
              active={subView === "test"}
              onClick={() => setSubView("test")}
              icon={<FlaskConical className="h-3.5 w-3.5" />}
              label="Tests"
            />
            <SubTabBtn
              active={subView === "json"}
              onClick={() => setSubView("json")}
              icon={<Braces className="h-3.5 w-3.5" />}
              label="Data"
            />
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void onRefreshSkill(activeSkill.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] transition cursor-pointer disabled:opacity-50"
              title="Run live against connectors"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isThisRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => onSetEvolveComposerOpen(!evolveComposerOpen)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                evolveComposerOpen
                  ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
                  : "bg-[var(--accent-tint)] hover:opacity-90 text-[var(--accent)] border-[var(--accent-border)]"
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Evolve</span>
            </button>

            <button
              type="button"
              onClick={onToggleFeed}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                feedOpen
                  ? "bg-[var(--os-surface-solid)] text-[var(--ink-primary)] border-[var(--border-strong)]"
                  : "bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]"
              }`}
              title="Toggle Handoff Timeline"
            >
              {feedOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span>Handoff</span>
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                {events.length}
              </span>
            </button>
          </div>
        </div>

        {/* Slide-down Evolution Sheet */}
        {evolveComposerOpen && (
          <form
            onSubmit={(e) => void handleEvolveSubmit(e)}
            className="shrink-0 px-5 py-3.5 border-b border-[var(--border-hairline)] os-panel-elevated space-y-2.5 os-animate-in"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">
                  Evolve {activeSkill.name} (v{activeSkill.version})
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[10px] font-mono text-[var(--ink-secondary)]">
                  <History className="h-3 w-3" />
                  Pre-edit checkpoint saved automatically
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSetEvolveComposerOpen(false)}
                aria-label="Close evolve composer"
                className="p-1 rounded-full hover:bg-[var(--os-surface-subtle)] text-[var(--ink-muted)] cursor-pointer"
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
                  className="px-2.5 py-1 rounded-full bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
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
                placeholder="Describe how Darwin should refine the TypeScript logic or micro-app..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-border)]"
              />
              <button
                type="submit"
                disabled={isEvolving || isRunning || !evolveInstruction.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer disabled:opacity-45"
              >
                {isEvolving ? "Evolving..." : "Apply Evolution"}
              </button>
            </div>
          </form>
        )}

        {/* Sandboxed Panel / Code / JSON Body */}
        <div className="flex-1 min-h-0 relative bg-[var(--os-base)]">
          {subView === "app" && (
            <>
              {themedUiUrl ? (
                <iframe
                  key={iframeKey}
                  title={activeSkill.name}
                  src={themedUiUrl}
                  sandbox="allow-scripts"
                  className="w-full h-full border-0 bg-transparent"
                />
              ) : (
                <div className="h-full flex items-center justify-center p-6 text-xs text-[var(--ink-muted)]">
                  This skill does not render an HTML panel; inspect Source or Data.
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
          className="shrink-0 px-4 py-2.5 border-t border-[var(--border-hairline)] os-panel flex items-center gap-2.5"
        >
          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--ink-secondary)] shrink-0">
            {activeSkill.id}
          </span>

          <input
            type="text"
            value={followUpPrompt}
            onChange={(e) => setFollowUpPrompt(e.target.value)}
            placeholder={`Run follow-up query or synthesize another capability...`}
            className="flex-1 px-3.5 py-1.5 rounded-full bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-border)]"
          />

          <button
            type="button"
            onClick={() => setForceGenesis((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-medium border transition cursor-pointer shrink-0 ${
              forceGenesis
                ? "bg-[var(--accent-tint)] text-[var(--accent)] border-[var(--accent-border)]"
                : "bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]"
            }`}
          >
            New skill
          </button>

          <button
            type="submit"
            disabled={isRunning || !followUpPrompt.trim()}
            aria-label="Send follow-up prompt"
            className="h-8 w-8 rounded-full inline-flex items-center justify-center bg-[var(--ink-primary)] text-[var(--os-base)] transition cursor-pointer disabled:opacity-35 shrink-0"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Collapsible 340px Right Handoff Timeline */}
      {feedOpen && (
        <aside className="hidden lg:flex w-[340px] shrink-0 h-full border-l border-[var(--border-hairline)] os-panel flex-col os-animate-drawer">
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
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
        active
          ? "bg-[var(--os-surface-solid)] text-[var(--ink-primary)] shadow-xs"
          : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function CodePane({ filename, content }: { filename: string; content: string }) {
  return (
    <div className="h-full overflow-auto p-6 bg-[var(--os-base)]">
      <div className="os-panel rounded-2xl overflow-hidden max-w-5xl mx-auto">
        <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--os-surface-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--ink-secondary)]">
          <span>{filename}</span>
          <span>{content.split("\n").length} lines</span>
        </div>
        <pre className="p-4 text-xs font-mono text-[var(--ink-primary)] bg-[var(--os-code-bg)] whitespace-pre-wrap break-words leading-relaxed">
          {content}
        </pre>
      </div>
    </div>
  );
}
