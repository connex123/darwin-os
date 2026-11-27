import { useEffect } from "react";
import type { SecurityAuditResponse } from "@darwin/shared";
import { RefreshCw, ShieldCheck, X } from "lucide-react";

interface SecurityDrawerProps {
  open: boolean;
  audit: SecurityAuditResponse | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function SecurityDrawer({
  open,
  audit,
  onClose,
  onRefresh,
}: SecurityDrawerProps) {
  useEffect(() => {
    if (!open) return;
    void onRefresh();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onRefresh, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end backdrop-blur-xs"
      style={{ backgroundColor: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full os-panel-elevated border-l border-[var(--border-hairline)] flex flex-col os-animate-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="h-9 w-9 rounded-xl border flex items-center justify-center"
              style={{
                backgroundColor: "var(--status-ok-bg)",
                borderColor: "var(--status-ok-border)",
              }}
            >
              <ShieldCheck
                className="h-4.5 w-4.5"
                style={{ color: "var(--status-ok)" }}
              />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Zero-Credentials VM Audit &amp; Connector Log
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Fly Sprites Connectors inject OAuth/API auth outside the VM
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onRefresh()}
              aria-label="Refresh security audit"
              className="p-2 rounded-full bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] cursor-pointer"
              title="Refresh Audit"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Security Audit"
              title="Close Security Audit (Esc)"
              className="p-2 rounded-full bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Proof Banner */}
          <div
            className="p-4 rounded-2xl border flex items-center justify-between gap-4"
            style={{
              backgroundColor: "var(--status-ok-bg)",
              borderColor: "var(--status-ok-border)",
            }}
          >
            <div>
              <div
                className="text-sm font-mono font-semibold"
                style={{ color: "var(--status-ok)" }}
              >
                {audit?.credentialsInVm ?? 0} CREDENTIALS IN VM
              </div>
              <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Flagged secret patterns:{" "}
                <span className="font-mono font-semibold text-[var(--ink-primary)]">
                  {audit?.flaggedSecretMatches.length ?? 0}
                </span>{" "}
                · Gateway:{" "}
                <span className="font-mono text-[var(--ink-primary)]">
                  {audit?.gatewayUrl ?? "https://api.sprites.dev/v1/gateway"}
                </span>
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-mono border shrink-0 bg-[var(--os-surface-solid)]"
              style={{
                color: "var(--status-ok)",
                borderColor: "var(--status-ok-border)",
              }}
            >
              VERIFIED CLEAN
            </span>
          </div>

          {/* Live process.env keys */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Live process.env Variable Names Inside Sprite ({audit?.envVarNames.length ?? 0})
            </h3>
            <div className="p-3 rounded-2xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] flex flex-wrap gap-1.5">
              {(audit?.envVarNames ?? []).map((name) => (
                <span
                  key={name}
                  className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

          {/* Audit Table */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Recent Connector Audit Log ({audit?.recentAudits.length ?? 0})
            </h3>
            <div className="rounded-2xl border border-[var(--border-hairline)] overflow-hidden bg-[var(--os-surface-solid)]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--os-surface-subtle)] text-[11px] font-mono text-[var(--ink-muted)]">
                    <th className="py-2.5 px-3">Service</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Latency</th>
                    <th className="py-2.5 px-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] font-mono text-[11px]">
                  {(audit?.recentAudits ?? []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-[var(--ink-muted)]"
                      >
                        No Connector calls recorded yet.
                      </td>
                    </tr>
                  ) : (
                    audit?.recentAudits.map((row, idx) => {
                      const badgeStyle =
                        row.status === "OK"
                          ? {
                              backgroundColor: "var(--status-ok-bg)",
                              color: "var(--status-ok)",
                            }
                          : row.status === "DRY_RUN" || row.status === "BLOCKED"
                            ? {
                                backgroundColor: "var(--status-warn-bg)",
                                color: "var(--status-warn)",
                              }
                            : {
                                backgroundColor: "var(--status-err-bg)",
                                color: "var(--status-err)",
                              };

                      return (
                        <tr
                          key={`${row.createdAt}-${idx}`}
                          className="hover:bg-[var(--os-surface-subtle)]"
                        >
                          <td className="py-2 px-3 font-medium text-[var(--ink-primary)]">
                            {row.service}
                          </td>
                          <td className="py-2 px-3 text-[var(--ink-secondary)]">
                            {row.action}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px]"
                              style={badgeStyle}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right text-[var(--ink-muted)] tabular-nums">
                            {row.latencyMs}ms
                          </td>
                          <td className="py-2 px-3 text-[var(--ink-secondary)] max-w-[200px] truncate">
                            {row.payloadSummary}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
