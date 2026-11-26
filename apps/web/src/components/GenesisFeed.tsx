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
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-200 font-semibold">
            Handoff &amp; Router Stream
          </span>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          {events.length} events
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {events.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 text-xs px-6">
            <Sparkles className="h-5 w-5 text-zinc-600 mb-2" />
            <p>
              Submit a prompt below to watch Darwin query Pinecone, route via
              TypeSafe AI / Ollama, synthesize strict TypeScript skills, and mount
              live UIs.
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
        <div className="px-2.5 py-2 rounded-lg bg-zinc-900/90 border border-zinc-800 text-xs">
          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
            <span className="text-zinc-300 font-semibold">RUN_STARTED</span>
            <span>{event.runId}</span>
          </div>
          <p className="mt-1 text-zinc-200">{event.prompt}</p>
        </div>
      );

    case "MEMORY_QUERY": {
      const pct = Math.max(0, Math.min(100, Math.round(event.topScore * 100)));
      return (
        <div className="px-2.5 py-2 rounded-lg bg-zinc-900/70 border border-zinc-800/80 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-cyan-400" />
              <span className="font-mono text-[11px] text-cyan-300">
                Pinecone Recall
              </span>
            </div>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                event.cacheHit
                  ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/35"
                  : "bg-violet-500/15 text-violet-300 border-violet-500/35"
              }`}
            >
              {event.cacheHit
                ? `CACHE HIT · ${event.matchedSkillId}`
                : "CACHE MISS · GENESIS"}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
              score {event.topScore.toFixed(2)}
            </span>
          </div>
        </div>
      );
    }

    case "ROUTER_DECISION": {
      const badgeColor =
        event.engine === "frontier"
          ? "bg-violet-500/15 text-violet-300 border-violet-500/35"
          : "bg-cyan-500/15 text-cyan-300 border-cyan-500/35";
      return (
        <div className="px-2.5 py-2 rounded-lg bg-zinc-900/70 border border-zinc-800/80 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-violet-400" />
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${badgeColor}`}>
                {event.engine.toUpperCase()} · {event.modelName}
              </span>
            </div>
            {typeof event.confidence === "number" && (
              <span className="font-mono text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded tabular-nums">
                p={event.confidence.toFixed(2)}
              </span>
            )}
          </div>
          <p className="mt-1 text-zinc-300 text-[11px]">{event.reason}</p>
        </div>
      );
    }

    case "GENESIS_STAGE": {
      const isFailed = event.stage === "FAILED";
      const isRegister = event.stage === "REGISTER";
      return (
        <div className="px-2.5 py-2 rounded-lg bg-zinc-900/80 border border-zinc-800 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {isRegister ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : isFailed ? (
                <XCircle className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Code2 className="h-3.5 w-3.5 text-violet-400" />
              )}
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                  isRegister
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                    : isFailed
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/35"
                      : "bg-violet-500/15 text-violet-300 border-violet-500/35"
                }`}
              >
                {event.stage} #{event.attempt}
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                {event.skillId}
              </span>
            </div>

            {event.codePreview && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-0.5 text-[10px] font-mono text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                {expanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                code
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] text-zinc-300">{event.message}</p>
          {expanded && event.codePreview && (
            <pre className="mt-2 p-2 rounded bg-[#09090B] border border-zinc-800 text-[10px] font-mono text-emerald-300 overflow-x-auto max-h-40">
              {event.codePreview}
            </pre>
          )}
        </div>
      );
    }

    case "CONNECTOR_CALL":
      return (
        <div className="px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/70 flex items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-1.5 truncate">
            <Shield className="h-3 w-3 text-emerald-400 shrink-0" />
            <span className="text-emerald-300">{event.service}</span>
            <span className="text-zinc-500">.{event.action}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[10px]">
            {typeof event.latencyMs === "number" && (
              <span className="text-zinc-400 tabular-nums">{event.latencyMs}ms</span>
            )}
            <span
              className={`px-1.5 py-0.2 rounded ${
                event.status === "OK"
                  ? "bg-emerald-500/10 text-emerald-400"
                  : event.status === "BLOCKED"
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-rose-500/15 text-rose-300"
              }`}
            >
              {event.status} · 0 creds
            </span>
          </div>
        </div>
      );

    case "SKILL_REGISTERED":
      return (
        <div className="px-2.5 py-1.5 rounded-lg bg-emerald-950/30 border border-emerald-500/35 text-xs flex items-center justify-between">
          <span className="text-emerald-300 font-medium">
            ✓ Installed & Verified: {event.name}
          </span>
          <span className="font-mono text-[10px] text-emerald-400">
            tsc + tests passed
          </span>
        </div>
      );

    case "UI_MOUNT":
      return (
        <div className="px-2.5 py-1.5 rounded-lg bg-cyan-950/30 border border-cyan-500/35 text-[11px] font-mono text-cyan-300">
          Mounted Micro-App: {event.title}
        </div>
      );

    case "NIGHTSHIFT_PROPOSAL":
      return (
        <div className="px-2.5 py-2 rounded-lg bg-amber-950/25 border border-amber-500/35 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 truncate">
            <Moon className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="text-amber-200 truncate">{event.title}</span>
          </div>
          <span className="font-mono text-[10px] text-amber-300 shrink-0">
            {event.status}
          </span>
        </div>
      );

    case "CHECKPOINT_CREATED":
      return (
        <div className="px-2.5 py-2 rounded-lg bg-cyan-950/25 border border-cyan-500/35 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 truncate">
            <History className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
            <span className="text-cyan-100 truncate">
              Snapshot {event.checkpointId}: {event.comment}
            </span>
          </div>
          <span className="font-mono text-[10px] text-cyan-300 shrink-0">
            {event.source}
          </span>
        </div>
      );

    case "RUN_COMPLETED":
      return (
        <div
          className={`px-2.5 py-2 rounded-lg border text-xs ${
            event.success
              ? "bg-emerald-950/20 border-emerald-500/30"
              : "bg-rose-950/25 border-rose-500/35"
          }`}
        >
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className={event.success ? "text-emerald-400" : "text-rose-400"}>
              {event.success ? "RUN_COMPLETED" : "RUN_FAILED"}
            </span>
            <span className="text-zinc-400 tabular-nums">{event.durationMs}ms</span>
          </div>
          <p className="mt-1 text-zinc-200 text-[11px]">{event.summary}</p>
        </div>
      );
  }
}
