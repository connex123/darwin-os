import type { TelemetryEvent } from "@darwin/shared";
import { Check, Cpu, Database, Moon, Sparkles, Terminal } from "lucide-react";

interface HandoffHUDProps {
  visible: boolean;
  isEvolving: boolean;
  isNightShiftRunning: boolean;
  events: TelemetryEvent[];
  onInspectFeed?: () => void;
}

const GENESIS_STEPS = [
  { id: "recall", label: "Recall", icon: Database },
  { id: "route", label: "Route", icon: Cpu },
  { id: "synth", label: "Synthesize", icon: Sparkles },
  { id: "verify", label: "Verify & Mount", icon: Check },
] as const;

export function HandoffHUD({
  visible,
  isEvolving,
  isNightShiftRunning,
  events,
  onInspectFeed,
}: HandoffHUDProps) {
  if (!visible) return null;

  const latest = events[events.length - 1];
  let stepIndex = 0;
  let statusLine = isNightShiftRunning
    ? "Reading Box specs & GitHub issues via Sprites Connectors..."
    : isEvolving
      ? "Capturing pre-evolution checkpoint & evolving skill..."
      : "Querying Pinecone semantic memory...";

  if (isNightShiftRunning) {
    stepIndex = 2;
  } else if (latest) {
    if (latest.type === "MEMORY_QUERY") {
      stepIndex = 0;
      statusLine = latest.cacheHit
        ? `Cache hit (${latest.matchedSkillId ?? "skill"}) · executing zero-token recall`
        : `Similarity ${(latest.topScore * 100).toFixed(0)}% · escalating to Frontier Genesis`;
    } else if (latest.type === "ROUTER_DECISION") {
      stepIndex = 1;
      statusLine = `${latest.modelName} (${latest.engine}): ${latest.reason}`;
    } else if (latest.type === "CONNECTOR_CALL") {
      stepIndex = 1;
      statusLine = `Connector proxy -> ${latest.service}.${latest.action} (0 creds in VM)`;
    } else if (latest.type === "GENESIS_STAGE") {
      if (latest.stage === "PLAN" || latest.stage === "CODE") {
        stepIndex = 2;
      } else {
        stepIndex = 3;
      }
      statusLine = `[${latest.stage}] ${latest.message}`;
    } else if (latest.type === "UI_MOUNT" || latest.type === "SKILL_REGISTERED") {
      stepIndex = 3;
      statusLine = `Verified & mounted live micro-app (${latest.skillId})`;
    }
  }

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] w-[620px] pointer-events-auto darwin-animate-in">
      <div className="darwin-glass-elevated rounded-2xl px-4 py-3 border border-emerald-400/25 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.85),0_0_32px_-12px_rgba(16,185,129,0.35)]">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 font-semibold">
              {isNightShiftRunning
                ? "Night Shift Autonomous Sweep"
                : isEvolving
                  ? "Autonomous Skill Evolution"
                  : "Darwin Genesis Pipeline"}
            </span>
          </div>

          {onInspectFeed && (
            <button
              type="button"
              onClick={onInspectFeed}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            >
              <Terminal className="h-3 w-3 text-cyan-300" />
              <span>Inspect Feed</span>
            </button>
          )}
        </div>

        {!isNightShiftRunning ? (
          <div className="grid grid-cols-4 gap-1.5 mb-2">
            {GENESIS_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isDone = idx < stepIndex;
              const isCurrent = idx === stepIndex;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] transition ${
                    isCurrent
                      ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200 font-medium"
                      : isDone
                        ? "bg-white/[0.06] border-white/[0.1] text-zinc-300"
                        : "bg-black/25 border-white/[0.05] text-zinc-500"
                  }`}
                >
                  <Icon
                    className={`h-3 w-3 shrink-0 ${
                      isCurrent ? "text-emerald-300 animate-pulse" : ""
                    }`}
                  />
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-xs text-amber-200 mb-2">
            <Moon className="h-3.5 w-3.5 text-amber-300 animate-pulse shrink-0" />
            <span className="truncate">
              Parallel Box spec ingest + GitHub drift triage + dry-run policy validation
            </span>
          </div>
        )}

        <p className="text-xs font-mono text-zinc-300 truncate">{statusLine}</p>
      </div>
    </div>
  );
}
