import type { BootstrapResponse } from "@darwin/shared";
import {
  Cpu,
  Moon,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
} from "lucide-react";

interface HeaderBarProps {
  bootstrap: BootstrapResponse | null;
  wsConnected: boolean;
  pendingApprovalsCount: number;
  isNightShiftRunning: boolean;
  onOpenSecurity: () => void;
  onTriggerNightShift: () => void;
}

export function HeaderBar({
  bootstrap,
  wsConnected,
  pendingApprovalsCount,
  isNightShiftRunning,
  onOpenSecurity,
  onTriggerNightShift,
}: HeaderBarProps) {
  const stats = bootstrap?.stats ?? {
    skillsInstalled: 0,
    pineconeVectors: 0,
    ollamaCalls: 0,
    typesafeCalls: 0,
    frontierCalls: 0,
  };

  return (
    <header className="h-14 shrink-0 border-b border-zinc-800/90 bg-[#09090B]/95 px-4 flex items-center justify-between gap-4">
      {/* Left: Brand & Sprite Pill */}
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500/20 via-cyan-500/20 to-violet-500/20 border border-emerald-500/40 flex items-center justify-center">
          <Cpu className="h-4 w-4 text-emerald-400" />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="font-semibold tracking-wider text-sm text-zinc-100">
            DARWIN OS
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {bootstrap?.spriteHost ?? "darwin-os-b6yee.sprites.app"}
          </span>
          <span
            title={wsConnected ? "Telemetry WebSocket Connected" : "Reconnecting WebSocket"}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border ${
              wsConnected
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                : "bg-amber-500/10 text-amber-400 border-amber-500/25"
            }`}
          >
            {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {wsConnected ? "LIVE" : "SYNC"}
          </span>
        </div>
      </div>

      {/* Center: Live Counters */}
      <div className="hidden lg:flex items-center gap-2">
        <CounterPill
          label="Skills Installed"
          value={stats.skillsInstalled}
          accent="text-emerald-400"
        />
        <CounterPill
          label="Pinecone Vectors"
          value={stats.pineconeVectors}
          accent="text-cyan-400"
        />
        <CounterPill
          label="TypeSafe / Ollama"
          value={stats.ollamaCalls + stats.typesafeCalls}
          accent="text-cyan-300"
        />
        <CounterPill
          label="Anthropic Genesis"
          value={stats.frontierCalls}
          accent="text-violet-400"
        />
      </div>

      {/* Right: Zero Credentials Shield & Night Shift */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenSecurity}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/35 transition cursor-pointer shadow-[0_0_14px_rgba(16,185,129,0.12)]"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          0 CREDENTIALS IN VM
        </button>

        <button
          type="button"
          disabled={isNightShiftRunning}
          onClick={onTriggerNightShift}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 transition cursor-pointer disabled:opacity-50"
        >
          {isNightShiftRunning ? (
            <Sparkles className="h-3.5 w-3.5 text-amber-400 animate-spin" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-amber-400" />
          )}
          <span>{isNightShiftRunning ? "Scanning..." : "Simulate Night Shift"}</span>
          {pendingApprovalsCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40">
              {pendingApprovalsCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}

function CounterPill({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900/90 border border-zinc-800 text-xs">
      <span className="text-zinc-400">{label}</span>
      <span className={`font-mono font-semibold tabular-nums ${accent}`}>
        {value}
      </span>
    </div>
  );
}
