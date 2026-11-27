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
  { id: "verify", label: "Mount", icon: Check },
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
      ? "Saving Fly Sprite checkpoint & evolving panel..."
      : "Querying Pinecone semantic memory...";

  if (isNightShiftRunning) {
    stepIndex = 2;
  } else if (latest) {
    if (latest.type === "MEMORY_QUERY") {
      stepIndex = 0;
      statusLine = latest.cacheHit
        ? `Cache hit (${latest.matchedSkillId ?? "skill"}) · executing recall`
        : `Similarity ${(latest.topScore * 100).toFixed(0)}% · synthesizing panel`;
    } else if (latest.type === "ROUTER_DECISION") {
      stepIndex = 1;
      statusLine = `${latest.modelName} (${latest.engine}): ${latest.reason}`;
    } else if (latest.type === "CONNECTOR_CALL") {
      stepIndex = 1;
      statusLine = `Connector proxy -> ${latest.service}.${latest.action} (0 VM secrets)`;
    } else if (latest.type === "GENESIS_STAGE") {
      stepIndex =
        latest.stage === "PLAN" || latest.stage === "CODE" ? 2 : 3;
      statusLine = `[${latest.stage}] ${latest.message}`;
    } else if (latest.type === "UI_MOUNT" || latest.type === "SKILL_REGISTERED") {
      stepIndex = 3;
      statusLine = `Verified & mounted panel (${latest.skillId})`;
    }
  }

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] w-[600px] pointer-events-auto os-animate-in">
      <div className="os-panel-elevated rounded-[24px] px-4 py-3">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full animate-pulse"
              style={{ backgroundColor: "var(--accent)" }}
            />
            <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-primary)] font-semibold">
              {isNightShiftRunning
                ? "Night Shift Sweep"
                : isEvolving
                  ? "Self-Evolution Pipeline"
                  : "Darwin Pipeline"}
            </span>
          </div>

          {onInspectFeed && (
            <button
              type="button"
              onClick={onInspectFeed}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Terminal className="h-3 w-3" />
              <span>Handoff Stream</span>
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
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] transition"
                  style={
                    isCurrent
                      ? {
                          backgroundColor: "var(--accent-tint)",
                          borderColor: "var(--accent-border)",
                          color: "var(--accent)",
                          fontWeight: 600,
                        }
                      : isDone
                        ? {
                            backgroundColor: "rgba(255,255,255,0.7)",
                            borderColor: "rgba(255,255,255,0.9)",
                            color: "var(--ink-primary)",
                          }
                        : {
                            backgroundColor: "rgba(255,255,255,0.35)",
                            borderColor: "rgba(255,255,255,0.6)",
                            color: "var(--ink-muted)",
                          }
                  }
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs mb-2"
            style={{
              backgroundColor: "var(--status-warn-bg)",
              color: "var(--status-warn)",
            }}
          >
            <Moon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Scanning Box specs &amp; GitHub issues with dry-run policy checks
            </span>
          </div>
        )}

        <p className="text-xs font-mono text-[var(--ink-secondary)] truncate">
          {statusLine}
        </p>
      </div>
    </div>
  );
}
