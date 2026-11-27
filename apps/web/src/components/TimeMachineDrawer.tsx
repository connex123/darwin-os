import { useEffect, useState } from "react";
import type { CheckpointRecord } from "@darwin/shared";
import {
  Camera,
  HardDrive,
  History,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";

interface TimeMachineDrawerProps {
  open: boolean;
  checkpoints: CheckpointRecord[];
  nativeSpriteCheckpoints: boolean;
  isBusy: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onCreateCheckpoint: (comment?: string) => Promise<unknown>;
  onRestoreCheckpoint: (id: string) => Promise<{ ok: boolean; message: string }>;
}

export function TimeMachineDrawer({
  open,
  checkpoints,
  nativeSpriteCheckpoints,
  isBusy,
  onClose,
  onRefresh,
  onCreateCheckpoint,
  onRestoreCheckpoint,
}: TimeMachineDrawerProps) {
  const [comment, setComment] = useState("");
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmRestoreId(null);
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

  const handleCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    await onCreateCheckpoint(comment.trim() || undefined);
    setComment("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end backdrop-blur-xs"
      style={{ backgroundColor: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full os-panel-elevated border-l border-[var(--border-hairline)] flex flex-col os-animate-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center">
              <History className="h-4.5 w-4.5 text-[var(--accent)]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Fly Sprite Time Machine
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Copy-on-write VM checkpoints &amp; instant rollback
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onRefresh()}
              aria-label="Refresh checkpoints"
              className="p-2 rounded-full bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] cursor-pointer disabled:opacity-50"
              title="Refresh Checkpoints"
            >
              <RefreshCw
                className={`h-4 w-4 ${isBusy ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Time Machine"
              title="Close Time Machine (Esc)"
              className="p-2 rounded-full bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Runtime Engine Mode Banner */}
          <div className="p-3.5 rounded-xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HardDrive className="h-4 w-4 text-[var(--accent)] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[var(--ink-primary)]">
                  {nativeSpriteCheckpoints
                    ? "Native Fly Sprite Checkpoints Active"
                    : "Local Workspace Snapshot Index"}
                </div>
                <div className="text-[11px] font-mono text-[var(--ink-muted)]">
                  {nativeSpriteCheckpoints
                    ? "/.sprite/bin/sprite-env checkpoints"
                    : "workspace/snapshots/checkpoints.json"}
                </div>
              </div>
            </div>
            <span
              className="px-2.5 py-0.5 rounded-full text-[10px] font-mono border shrink-0"
              style={
                nativeSpriteCheckpoints
                  ? {
                      backgroundColor: "var(--status-ok-bg)",
                      color: "var(--status-ok)",
                      borderColor: "var(--status-ok-border)",
                    }
                  : {
                      backgroundColor: "var(--accent-tint)",
                      color: "var(--accent)",
                      borderColor: "var(--accent-border)",
                    }
              }
            >
              {nativeSpriteCheckpoints ? "SPRITE NVMe COW" : "DEV SNAPSHOT"}
            </span>
          </div>

          {/* Capture Snapshot Form */}
          <form
            onSubmit={(e) => void handleCapture(e)}
            className="p-4 rounded-2xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] space-y-2.5"
          >
            <label className="block text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Capture Immutable Checkpoint
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional label (e.g. Before spec-drift v1.2)"
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--os-base)] border border-[var(--border-hairline)] text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-border)]"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Take Checkpoint</span>
              </button>
            </div>
          </form>

          {/* Timeline */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              <span>Snapshot History ({checkpoints.length})</span>
              <span>Newest first</span>
            </div>

            {checkpoints.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-[var(--border-hairline)] text-center text-xs text-[var(--ink-muted)] space-y-2">
                <Sparkles className="h-5 w-5 mx-auto opacity-60" />
                <p>
                  No checkpoints recorded yet. Take a snapshot above or evolve a
                  panel — Darwin auto-saves one before every edit.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] overflow-hidden">
                {checkpoints.map((cp) => {
                  const confirming = confirmRestoreId === cp.id;
                  return (
                    <div
                      key={cp.id}
                      className="p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] font-mono text-[11px] font-semibold text-[var(--accent)]">
                            {cp.id}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] font-mono text-[10px] text-[var(--ink-muted)]">
                            {cp.source}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[var(--ink-primary)] break-words">
                          {cp.comment}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--ink-muted)]">
                          {new Date(cp.createdAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {!confirming ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRestoreId(cp.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--os-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--ink-primary)] border border-[var(--border-hairline)] transition cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setConfirmRestoreId(null);
                                void onRestoreCheckpoint(cp.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50"
                              style={{
                                backgroundColor: "var(--status-warn-bg)",
                                color: "var(--status-warn)",
                                borderColor: "var(--status-warn-border)",
                              }}
                            >
                              Confirm Rollback
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
