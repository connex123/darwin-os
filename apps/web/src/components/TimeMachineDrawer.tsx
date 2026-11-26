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
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full darwin-glass-elevated border-l border-white/[0.1] flex flex-col shadow-2xl darwin-animate-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
              <History className="h-4.5 w-4.5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Fly Sprite Time Machine
              </h2>
              <p className="text-xs text-zinc-400">
                Copy-on-write VM checkpoints &amp; instant pre-evolution rollback
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onRefresh()}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] cursor-pointer disabled:opacity-50"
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
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Runtime Engine Mode Banner */}
          <div className="p-3.5 rounded-xl bg-black/35 border border-white/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HardDrive className="h-4 w-4 text-cyan-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  {nativeSpriteCheckpoints
                    ? "Native Fly Sprite Checkpoints Active"
                    : "Local Workspace Snapshot Index"}
                </div>
                <div className="text-[11px] font-mono text-zinc-400">
                  {nativeSpriteCheckpoints
                    ? "/.sprite/bin/sprite-env checkpoints"
                    : "workspace/snapshots/checkpoints.json"}
                </div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                nativeSpriteCheckpoints
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                  : "bg-cyan-500/15 text-cyan-200 border-cyan-400/35"
              }`}
            >
              {nativeSpriteCheckpoints ? "SPRITE NVMe COW" : "DEV SNAPSHOT"}
            </span>
          </div>

          {/* Capture Snapshot Form */}
          <form
            onSubmit={(e) => void handleCapture(e)}
            className="darwin-glass rounded-xl p-3.5 border border-white/[0.09] space-y-2.5"
          >
            <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Capture Immutable Checkpoint
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional label (e.g. Before spec-drift v1.2)"
                className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-white/[0.09] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/45"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-zinc-950 transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Take VM Checkpoint</span>
              </button>
            </div>
          </form>

          {/* Timeline */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              <span>Snapshot History ({checkpoints.length})</span>
              <span>Newest first</span>
            </div>

            {checkpoints.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-white/[0.1] text-center text-xs text-zinc-500 space-y-2">
                <Sparkles className="h-5 w-5 text-zinc-600 mx-auto" />
                <p>
                  No checkpoints recorded yet. Take a snapshot above or evolve a
                  skill — Darwin auto-saves one before every edit.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {checkpoints.map((cp) => {
                  const confirming = confirmRestoreId === cp.id;
                  return (
                    <div
                      key={cp.id}
                      className="darwin-glass rounded-xl p-3.5 border border-white/[0.08] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 font-mono text-[11px] font-semibold text-cyan-200">
                            {cp.id}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] font-mono text-[10px] text-zinc-400">
                            {cp.source}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-zinc-100 break-words">
                          {cp.comment}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-500">
                          {new Date(cp.createdAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {!confirming ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRestoreId(cp.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-amber-500/20 text-zinc-200 hover:text-amber-200 border border-white/[0.09] hover:border-amber-400/35 transition cursor-pointer disabled:opacity-50"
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
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 border border-amber-400/45 cursor-pointer disabled:opacity-50"
                            >
                              Confirm Rollback
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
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
