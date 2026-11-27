import { useEffect, useRef, useState } from "react";
import type { TelemetryEvent } from "@darwin/shared";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  History,
  Moon,
  Shield,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";

interface GenesisFeedProps {
  events: TelemetryEvent[];
}

export function GenesisFeed({ events }: GenesisFeedProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events.length]);

  return (
    <div className="h-full flex flex-col bg-transparent">
      <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-secondary)] font-medium">
            Handoff &amp; Router Stream
          </span>
        </div>
        <span className="text-[10px] font-mono text-[var(--ink-muted)] tabular-nums">
          {events.length} events
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {events.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-[var(--ink-muted)] text-xs px-6">
            <Sparkles className="h-4 w-4 mb-2 opacity-60" />
            <p className="leading-relaxed">
              Submit a prompt to observe Pinecone recall, TypeSafe routing,
              live TypeScript verification, and panel mounting in real time.
            </p>
          </div>
        ) : (
          events.map((ev, index) => (
            <EventRow key={`${ev.type}-${ev.timestamp}-${index}`} event={ev} />
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

function EventRow({ event }: { event: TelemetryEvent }) {
  const [expanded, setExpanded] = useState(false);

  switch (event.type) {
    case "RUN_STARTED":
      return (
        <div className="px-3 py-2 rounded-2xl bg-white/50 border border-white/75 text-xs">
          <div className="flex items-center justify-between text-[10px] font-mono text-[var(--ink-muted)]">
            <span className="font-semibold text-[var(--ink-primary)]">
              RUN_STARTED
            </span>
            <span>{event.runId}</span>
          </div>
          <p className="mt-1 text-[var(--ink-secondary)] leading-snug">
            {event.prompt}
          </p>
        </div>
      );

    case "MEMORY_QUERY": {
      const pct = Math.max(0, Math.min(100, Math.round(event.topScore * 100)));
      return (
        <div className="px-3 py-2 rounded-2xl bg-white/50 border border-white/75 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="font-mono text-[11px] text-[var(--ink-primary)]">
                Pinecone Recall
              </span>
            </div>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-mono"
              style={
                event.cacheHit
                  ? {
                      backgroundColor: "var(--status-ok-bg)",
                      color: "var(--status-ok)",
                    }
                  : {
                      backgroundColor: "var(--accent-tint)",
                      color: "var(--accent)",
                    }
              }
            >
              {event.cacheHit
                ? `HIT · ${event.matchedSkillId}`
                : "MISS · GENESIS"}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-white/60 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
            <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
              {event.topScore.toFixed(2)}
            </span>
          </div>
        </div>
      );
    }

    case "ROUTER_DECISION":
      return (
        <div className="px-3 py-2 rounded-2xl bg-white/50 border border-white/75 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/65 border border-white/80 text-[var(--ink-primary)]">
                {event.engine.toUpperCase()} · {event.modelName}
              </span>
            </div>
            {typeof event.confidence === "number" && (
              <span
                className="font-mono text-[10px] px-1.5 py-0.5 rounded-full tabular-nums"
                style={{
                  backgroundColor: "var(--status-ok-bg)",
                  color: "var(--status-ok)",
                }}
              >
                p={event.confidence.toFixed(2)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[var(--ink-secondary)] text-[11px]">
            {event.reason}
          </p>
        </div>
      );

    case "GENESIS_STAGE": {
      const isFailed = event.stage === "FAILED";
      const isRegister = event.stage === "REGISTER";
      const badgeStyle = isRegister
        ? {
            backgroundColor: "var(--status-ok-bg)",
            color: "var(--status-ok)",
          }
        : isFailed
          ? {
              backgroundColor: "var(--status-err-bg)",
              color: "var(--status-err)",
            }
          : {
              backgroundColor: "var(--accent-tint)",
              color: "var(--accent)",
            };

      return (
        <div className="px-3 py-2 rounded-2xl bg-white/50 border border-white/75 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {isRegister ? (
                <CheckCircle2
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--status-ok)" }}
                />
              ) : isFailed ? (
                <XCircle
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--status-err)" }}
                />
              ) : (
                <Code2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              )}
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                style={badgeStyle}
              >
                {event.stage} #{event.attempt}
              </span>
              <span className="font-mono text-[10px] text-[var(--ink-muted)] truncate">
                {event.skillId}
              </span>
            </div>

            {event.codePreview && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                {expanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                <span>code</span>
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
            {event.message}
          </p>
          {expanded && event.codePreview && (
            <pre className="mt-2 p-2.5 rounded-xl bg-[var(--os-code-bg)] border border-white/75 text-[10px] font-mono text-[var(--ink-primary)] overflow-x-auto max-h-40">
              {event.codePreview}
            </pre>
          )}
        </div>
      );
    }

    case "CONNECTOR_CALL": {
      const ok = event.status === "OK";
      const badgeStyle = ok
        ? {
            backgroundColor: "var(--status-ok-bg)",
            color: "var(--status-ok)",
          }
        : event.status === "BLOCKED"
          ? {
              backgroundColor: "var(--status-warn-bg)",
              color: "var(--status-warn)",
            }
          : {
              backgroundColor: "var(--status-err-bg)",
              color: "var(--status-err)",
            };

      return (
        <div className="px-2.5 py-1.5 rounded-xl bg-white/45 border border-white/70 flex items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-1.5 truncate">
            <Shield
              className="h-3 w-3 shrink-0"
              style={{ color: "var(--status-ok)" }}
            />
            <span className="text-[var(--ink-primary)] font-medium">
              {event.service}
            </span>
            <span className="text-[var(--ink-muted)] truncate">
              .{event.action}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[10px]">
            {typeof event.latencyMs === "number" && (
              <span className="text-[var(--ink-muted)] tabular-nums">
                {event.latencyMs}ms
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded-full" style={badgeStyle}>
              {event.status} · 0 creds
            </span>
          </div>
        </div>
      );
    }

    case "SKILL_REGISTERED":
      return (
        <div
          className="px-3 py-2 rounded-2xl text-xs flex items-center justify-between"
          style={{ backgroundColor: "var(--status-ok-bg)" }}
        >
          <span
            className="font-medium"
            style={{ color: "var(--status-ok)" }}
          >
            Installed: {event.name}
          </span>
          <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
            Verified
          </span>
        </div>
      );

    case "UI_MOUNT":
      return (
        <div className="px-3 py-2 rounded-2xl bg-[var(--accent-tint)] text-[11px] font-mono text-[var(--accent)]">
          Mounted Panel: {event.title}
        </div>
      );

    case "NIGHTSHIFT_PROPOSAL":
      return (
        <div
          className="px-3 py-2 rounded-2xl text-xs flex items-center justify-between gap-2"
          style={{ backgroundColor: "var(--status-warn-bg)" }}
        >
          <div className="flex items-center gap-1.5 truncate">
            <Moon
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--status-warn)" }}
            />
            <span className="text-[var(--ink-primary)] truncate">
              {event.title}
            </span>
          </div>
          <span
            className="font-mono text-[10px] shrink-0"
            style={{ color: "var(--status-warn)" }}
          >
            {event.status}
          </span>
        </div>
      );

    case "CHECKPOINT_CREATED":
      return (
        <div className="px-3 py-2 rounded-2xl bg-white/50 border border-white/75 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 truncate">
            <History className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
            <span className="text-[var(--ink-primary)] truncate">
              Snapshot {event.checkpointId}: {event.comment}
            </span>
          </div>
          <span className="font-mono text-[10px] text-[var(--ink-muted)] shrink-0">
            {event.source}
          </span>
        </div>
      );

    case "RUN_COMPLETED":
      return (
        <div
          className="px-3 py-2 rounded-2xl text-xs"
          style={
            event.success
              ? { backgroundColor: "var(--status-ok-bg)" }
              : { backgroundColor: "var(--status-err-bg)" }
          }
        >
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span
              className="font-semibold"
              style={{
                color: event.success ? "var(--status-ok)" : "var(--status-err)",
              }}
            >
              {event.success ? "RUN_COMPLETED" : "RUN_FAILED"}
            </span>
            <span className="text-[var(--ink-secondary)] tabular-nums">
              {event.durationMs}ms
            </span>
          </div>
          <p className="mt-1 text-[var(--ink-primary)] text-[11px]">
            {event.summary}
          </p>
        </div>
      );
  }
}
