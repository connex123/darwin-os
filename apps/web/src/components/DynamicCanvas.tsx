import { useEffect, useState } from "react";
import {
  API_ROUTES,
  type SkillExecutionResult,
  type SkillManifest,
  type SkillSourceResponse,
} from "@darwin/shared";
import {
  Code2,
  FlaskConical,
  Layout,
  Sparkles,
  Zap,
  Braces,
} from "lucide-react";

interface DynamicCanvasProps {
  activeSkill: SkillManifest | null;
  activeUiUrl: string | null;
  activeRunResult: SkillExecutionResult | null;
  isRunning: boolean;
  onQuickPrompt: (prompt: string) => void;
}

type CanvasView = "app" | "code" | "test" | "json";

export function DynamicCanvas({
  activeSkill,
  activeUiUrl,
  activeRunResult,
  isRunning,
  onQuickPrompt,
}: DynamicCanvasProps) {
  const [view, setView] = useState<CanvasView>("app");
  const [sourceData, setSourceData] = useState<SkillSourceResponse | null>(null);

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
        // Ignore transient source load failures
      });
    return () => {
      cancelled = true;
    };
  }, [activeSkill, activeRunResult?.runId]);

  if (!activeSkill) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-[#09090B]">
        <div className="max-w-lg space-y-5">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-cyan-500/20 to-violet-500/20 border border-zinc-700 flex items-center justify-center">
            <Sparkles className="h-6 w-6 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">
              Self-Evolving Micro-App Canvas
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
              Darwin writes, type-checks, tests, and permanently installs its own
              TypeScript tools and interactive micro-apps onto this Fly Sprite&apos;s
              persistent ext4 filesystem — with zero API secrets in the VM.
            </p>
          </div>
          <div className="grid gap-2.5 text-left">
            <StarterCard
              title="1. Synthesize Box vs GitHub Drift Tracker"
              prompt="Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker."
              onSelect={onQuickPrompt}
            />
            <StarterCard
              title="2. Build GitHub PR & Release Readiness Board"
              prompt="Audit open GitHub pull requests and Box roadmap milestones into a release readiness board."
              onSelect={onQuickPrompt}
            />
          </div>
        </div>
      </div>
    );
  }

  const effectiveUiUrl =
    activeUiUrl ?? (activeSkill.hasUI ? API_ROUTES.skillUi(activeSkill.id) : null);

  return (
    <div className="h-full flex flex-col bg-[#09090B]">
      {/* Canvas Toolbar */}
      <div className="px-4 py-2.5 border-b border-zinc-800/80 bg-[#18181B]/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-semibold text-zinc-100 truncate">
            {activeSkill.name}
          </span>
          {activeRunResult && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border ${
                activeRunResult.cacheHit
                  ? "bg-cyan-500/10 text-cyan-300 border-cyan-500/35"
                  : "bg-violet-500/10 text-violet-300 border-violet-500/35"
              }`}
            >
              <Zap className="h-3 w-3" />
              {activeRunResult.cacheHit ? "Cache Hit" : "Frontier Genesis"} ·{" "}
              {activeRunResult.durationMs}ms
            </span>
          )}
          {isRunning && (
            <span className="text-[11px] font-mono text-amber-300 animate-pulse">
              Running...
            </span>
          )}
        </div>

        {/* Sub-view switcher */}
        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
          <TabBtn
            active={view === "app"}
            onClick={() => setView("app")}
            icon={<Layout className="h-3.5 w-3.5" />}
            label="Live App"
          />
          <TabBtn
            active={view === "code"}
            onClick={() => setView("code")}
            icon={<Code2 className="h-3.5 w-3.5" />}
            label="index.ts"
          />
          <TabBtn
            active={view === "test"}
            onClick={() => setView("test")}
            icon={<FlaskConical className="h-3.5 w-3.5" />}
            label="index.test.ts"
          />
          <TabBtn
            active={view === "json"}
            onClick={() => setView("json")}
            icon={<Braces className="h-3.5 w-3.5" />}
            label="JSON"
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 relative">
        {view === "app" &&
          (effectiveUiUrl ? (
            // STRICT SECURITY: NEVER add allow-same-origin alongside allow-scripts
            <iframe
              key={effectiveUiUrl}
              src={effectiveUiUrl}
              title={activeSkill.name}
              sandbox="allow-scripts"
              className="w-full h-full border-0 bg-[#09090B]"
            />
          ) : (
            <div className="p-6 text-sm text-zinc-400">
              This CLI skill has no UI micro-app; inspect its JSON output or source code above.
            </div>
          ))}

        {view === "code" && (
          <pre className="h-full overflow-auto p-4 text-xs font-mono text-emerald-300 bg-[#09090B] whitespace-pre-wrap break-words">
            {sourceData?.indexTs ?? "Loading index.ts..."}
          </pre>
        )}

        {view === "test" && (
          <pre className="h-full overflow-auto p-4 text-xs font-mono text-cyan-300 bg-[#09090B] whitespace-pre-wrap break-words">
            {sourceData?.testTs ?? "Loading index.test.ts..."}
          </pre>
        )}

        {view === "json" && (
          <pre className="h-full overflow-auto p-4 text-xs font-mono text-zinc-200 bg-[#09090B] whitespace-pre-wrap break-words">
            {JSON.stringify(
              activeRunResult?.data ?? sourceData?.lastOutput ?? {},
              null,
              2,
            )}
          </pre>
        )}
      </div>
    </div>
  );
}

function TabBtn({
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
          ? "bg-zinc-800 text-zinc-100"
          : "text-zinc-400 hover:text-zinc-200"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function StarterCard({
  title,
  prompt,
  onSelect,
}: {
  title: string;
  prompt: string;
  onSelect: (p: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(prompt)}
      className="p-3.5 rounded-xl bg-[#18181B] hover:bg-zinc-800/80 border border-zinc-800 hover:border-emerald-500/40 transition text-left cursor-pointer group"
    >
      <div className="text-xs font-semibold text-emerald-400 group-hover:text-emerald-300">
        {title}
      </div>
      <div className="mt-1 text-xs text-zinc-300">{prompt}</div>
    </button>
  );
}
