import { useState } from "react";
import type { ApprovalRecord } from "@darwin/shared";
import { Check, Moon, RefreshCw, ShieldAlert, X } from "lucide-react";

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
    <div className="h-full overflow-y-auto px-6 md:px-8 py-7">
      <div className="max-w-[960px] mx-auto space-y-6 os-animate-in">
        {/* Briefing Header Card */}
        <div className="p-5 rounded-2xl os-panel-elevated flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-[var(--accent)]" />
              <h1 className="font-serif-display text-3xl text-[var(--ink-primary)]">
                Night Shift Briefing
              </h1>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              On wake triggers or micro-app proposals (<span className="font-mono">DARWIN_PROPOSE_ACTION</span>),
              Darwin inspects Box specs and GitHub issues through zero-secret Sprites
              Connectors, verifies dry-run policy checks, and queues 1-click actions.
            </p>
          </div>

          <button
            type="button"
            disabled={isNightShiftRunning}
            onClick={() => void onTriggerScan()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isNightShiftRunning ? "animate-spin" : ""}`}
            />
            <span>
              {isNightShiftRunning ? "Sweeping..." : "Run Night Shift Scan"}
            </span>
          </button>
        </div>

        {/* Proposals List */}
        {approvals.length === 0 ? (
          <div className="p-10 rounded-2xl os-panel border-dashed text-center text-xs text-[var(--ink-muted)]">
            No Night Shift proposals queued yet. Click{" "}
            <span className="text-[var(--ink-primary)] font-medium">
              Run Night Shift Scan
            </span>{" "}
            to inspect Box &amp; GitHub for spec drift.
          </div>
        ) : (
          <div className="space-y-3">
            {approvals.map((item) => {
              const isPending = item.status === "PENDING_APPROVAL";
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-5 rounded-2xl os-panel space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--ink-primary)]">
                          {item.title}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border"
                          style={{
                            backgroundColor: "var(--status-warn-bg)",
                            color: "var(--status-warn)",
                            borderColor: "var(--status-warn-border)",
                          }}
                        >
                          <ShieldAlert className="h-3 w-3" />
                          <span>
                            {item.riskClass}
                            {typeof item.confidence === "number"
                              ? ` · p=${item.confidence.toFixed(2)}`
                              : ""}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {item.rationale}
                      </p>
                    </div>

                    <StatusBadge status={item.status} />
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--os-code-bg)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--ink-secondary)]">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] transition cursor-pointer disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Dismiss</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(item.id, onApprove)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isBusy ? "Executing..." : "Approve & Execute"}</span>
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
  const style =
    status === "EXECUTED"
      ? {
          backgroundColor: "var(--status-ok-bg)",
          color: "var(--status-ok)",
          borderColor: "var(--status-ok-border)",
        }
      : status === "REJECTED"
        ? {
            backgroundColor: "var(--os-surface-subtle)",
            color: "var(--ink-muted)",
            borderColor: "var(--border-hairline)",
          }
        : {
            backgroundColor: "var(--status-warn-bg)",
            color: "var(--status-warn)",
            borderColor: "var(--status-warn-border)",
          };
  return (
    <span
      className="px-2.5 py-0.5 rounded-full text-[10px] font-mono border shrink-0"
      style={style}
    >
      {status}
    </span>
  );
}
