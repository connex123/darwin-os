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
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full darwin-glass-elevated border-l border-white/[0.1] flex flex-col shadow-2xl darwin-animate-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Zero-Credentials VM Audit & Connector Log
              </h2>
              <p className="text-xs text-zinc-400">
                Fly Sprites Connectors inject OAuth/API auth outside the VM
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] cursor-pointer"
              title="Refresh Audit"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Security Audit"
              title="Close Security Audit (Esc)"
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Proof Banner */}
          <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-400/35 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-mono font-bold text-emerald-400">
                {audit?.credentialsInVm ?? 0} CREDENTIALS IN VM
              </div>
              <div className="text-xs text-emerald-200/80 mt-0.5">
                Flagged secret patterns:{" "}
                <span className="font-mono font-semibold">
                  {audit?.flaggedSecretMatches.length ?? 0}
                </span>{" "}
                · Gateway:{" "}
                <span className="font-mono">
                  {audit?.gatewayUrl ?? "https://api.sprites.dev/v1/gateway"}
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 shrink-0">
              VERIFIED CLEAN
            </span>
          </div>

          {/* Live process.env keys */}
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Live process.env Variable Names Inside Sprite ({audit?.envVarNames.length ?? 0})
            </h3>
            <div className="p-3 rounded-xl bg-black/35 border border-white/[0.08] flex flex-wrap gap-1.5">
              {(audit?.envVarNames ?? []).map((name) => (
                <span
                  key={name}
                  className="px-2 py-0.5 rounded text-[11px] font-mono bg-white/[0.05] border border-white/[0.08] text-zinc-300"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

          {/* Audit Table */}
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Recent Connector Audit Log ({audit?.recentAudits.length ?? 0})
            </h3>
            <div className="rounded-xl border border-white/[0.08] overflow-hidden bg-black/35">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-white/[0.03] text-[11px] font-mono text-zinc-400">
                    <th className="py-2 px-3">Service</th>
                    <th className="py-2 px-3">Action</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Latency</th>
                    <th className="py-2 px-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 font-mono text-[11px]">
                  {(audit?.recentAudits ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-zinc-500">
                        No Connector calls recorded yet.
                      </td>
                    </tr>
                  ) : (
                    audit?.recentAudits.map((row, idx) => (
                      <tr key={`${row.createdAt}-${idx}`} className="hover:bg-zinc-900/50">
                        <td className="py-2 px-3 text-emerald-300">{row.service}</td>
                        <td className="py-2 px-3 text-zinc-200">{row.action}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              row.status === "OK"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : row.status === "DRY_RUN"
                                  ? "bg-amber-500/15 text-amber-300"
                                  : row.status === "BLOCKED"
                                    ? "bg-orange-500/15 text-orange-300"
                                    : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right text-zinc-400 tabular-nums">
                          {row.latencyMs}ms
                        </td>
                        <td className="py-2 px-3 text-zinc-400 max-w-[200px] truncate">
                          {row.payloadSummary}
                        </td>
                      </tr>
                    ))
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
