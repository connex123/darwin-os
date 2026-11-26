import { useState } from "react";
import type { ApprovalRecord } from "@darwin/shared";
import { Check, Moon, ShieldAlert, Sparkles, X } from "lucide-react";

interface NightShiftTabProps {
  approvals: ApprovalRecord[];
  isNightShiftRunning: boolean;
  onTriggerScan: () => Promise<unknown>;
  onApprove: (id: string) => Promise<unknown>;
  onReject: (id: string) => Promise<unknown>;
}

export function NightShiftTab({
  approvals,
  isNightShiftRunning,
  onTriggerScan,
  onApprove,
  onReject,
}: NightShiftTabProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAction = async (id: string, fn: (id: string) => Promise<unknown>) => {
    setBusyId(id);
    try {
      await fn(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="max-w-4xl mx-auto space-y-5 darwin-animate-in">
      {/* Briefing Banner */}
      <div className="p-5 rounded-2xl darwin-glass-elevated border border-white/[0.1] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Moon className="h-4 w-4 text-amber-300" />
            <span>Night Shift Autonomous Briefing</span>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            While idle, this Fly Sprite scales to zero. On wake triggers or
            micro-app proposals (<span className="font-mono text-cyan-300">DARWIN_PROPOSE_ACTION</span>),
            Darwin scans Box specs and GitHub issues via Sprites Connectors,
            triages drift cleanly, and runs dry-run policy checks before queueing
            safe 1-click actions.
          </p>
        </div>

        <button
          type="button"
          disabled={isNightShiftRunning}
          onClick={() => void onTriggerScan()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/18 hover:bg-amber-500/28 text-amber-200 border border-amber-400/40 transition cursor-pointer disabled:opacity-50"
        >
          <Sparkles
            className={`h-3.5 w-3.5 ${isNightShiftRunning ? "animate-spin" : ""}`}
          />
          {isNightShiftRunning ? "Running Night Shift..." : "Run Night Shift Scan"}
        </button>
      </div>

      {/* Proposals List */}
      {approvals.length === 0 ? (
        <div className="p-10 rounded-2xl darwin-glass border border-dashed border-white/[0.1] text-center text-xs text-zinc-500">
          No Night Shift proposals queued yet. Click{" "}
          <span className="text-zinc-300 font-medium">Run Night Shift Scan</span>{" "}
          to inspect Box & GitHub for spec drift.
        </div>
      ) : (
        <div className="space-y-3">
          {approvals.map((item) => {
            const isPending = item.status === "PENDING_APPROVAL";
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl darwin-glass border border-white/[0.09] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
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
                    <p className="mt-1 text-xs text-zinc-400 leading-relaxed">{item.rationale}</p>
                  </div>

                  <StatusBadge status={item.status} />
                </div>

                <div className="p-3 rounded-xl bg-black/40 border border-white/[0.07] font-mono text-[11px] text-emerald-300">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                    Dry-Run Policy Preview (X-Darwin-Dry-Run: true)
                  </div>
                  {item.dryRunPreview}
                </div>

                {isPending && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction(item.id, onReject)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.09] transition cursor-pointer disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Dismiss
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction(item.id, onApprove)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition cursor-pointer disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isBusy ? "Executing..." : "Approve & Execute"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ApprovalRecord["status"] }) {
  const styles =
    status === "EXECUTED"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
      : status === "REJECTED"
        ? "bg-zinc-800 text-zinc-400 border-zinc-700"
        : "bg-amber-500/15 text-amber-300 border-amber-500/40";
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border shrink-0 ${styles}`}
    >
      {status}
    </span>
  );
}
