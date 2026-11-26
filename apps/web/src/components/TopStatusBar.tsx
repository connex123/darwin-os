import type { BootstrapResponse, SkillManifest } from "@darwin/shared";
import {
  Activity,
  History,
  Moon,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { NavTab } from "./SidebarRail";

interface TopStatusBarProps {
  activeTab: NavTab;
  activeSkill: SkillManifest | null;
  bootstrap: BootstrapResponse | null;
  wsConnected: boolean;
  checkpointsCount: number;
  isNightShiftRunning: boolean;
  onOpenSecurity: () => void;
  onOpenTimeMachine: () => void;
  onTriggerNightShift: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  home: "Spatial Home",
  workspace: "Micro-App Studio",
  topology: "Agent & Memory Graph",
  nightshift: "Night Shift & Approvals",
};

export function TopStatusBar({
  activeTab,
  activeSkill,
  bootstrap,
  wsConnected,
  checkpointsCount,
  isNightShiftRunning,
  onOpenSecurity,
  onOpenTimeMachine,
  onTriggerNightShift,
}: TopStatusBarProps) {
  const stats = bootstrap?.stats;
  const spriteHost = bootstrap?.spriteHost ?? "darwin-os-b6yee.sprites.app";
  const totalRuns = stats
    ? stats.ollamaCalls + stats.typesafeCalls + stats.frontierCalls
    : 0;

  return (
    <header className="h-12 shrink-0 px-4 border-b border-white/[0.08] darwin-glass flex items-center justify-between gap-3 flex-nowrap whitespace-nowrap z-20">
      {/* Left: Workspace Title & Live Sprite Link */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-zinc-100">
            DARWIN
          </span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-mono text-emerald-300">
            2.0
          </span>
        </div>

        <span className="text-zinc-600 text-xs">/</span>

        <span className="text-xs font-medium text-zinc-300 truncate">
          {TAB_TITLES[activeTab]}
        </span>

        {activeTab === "workspace" && activeSkill && (
          <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] text-zinc-200 max-w-[220px] truncate">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
            <span className="truncate">{activeSkill.name}</span>
            <span className="font-mono text-[10px] text-zinc-400 shrink-0">
              v{activeSkill.version}
            </span>
          </span>
        )}

        <div className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 border border-white/[0.07] text-[11px] font-mono text-zinc-400">
          <Radio
            className={`h-3 w-3 shrink-0 ${
              wsConnected ? "text-emerald-400 animate-pulse" : "text-amber-400"
            }`}
          />
          <span className="text-zinc-200">{wsConnected ? "LIVE" : "SYNC"}</span>
          <span className="text-zinc-600">·</span>
          <span className="truncate max-w-[180px] text-zinc-400">
            {spriteHost}
          </span>
        </div>
      </div>

      {/* Right: Metrics, Security Audit, Time Machine, Night Shift */}
      <div className="flex items-center gap-2 shrink-0">
        {stats && (
          <div className="hidden xl:inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.07] text-[11px] font-mono text-zinc-400">
            <Activity className="h-3 w-3 text-cyan-400" />
            <span>
              <strong className="text-zinc-200 font-medium">
                {stats.skillsInstalled}
              </strong>{" "}
              {stats.skillsInstalled === 1 ? "skill" : "skills"}
            </span>
            <span className="text-zinc-700">·</span>
            <span>
              <strong className="text-zinc-200 font-medium">
                {stats.pineconeVectors}
              </strong>{" "}
              vectors
            </span>
            <span className="text-zinc-700">·</span>
            <span>
              <strong className="text-zinc-200 font-medium">{totalRuns}</strong>{" "}
              calls
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onOpenSecurity}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 transition cursor-pointer"
          title="Inspect live zero-credentials Sprite VM security audit"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>0 CREDENTIALS IN VM</span>
        </button>

        <button
          type="button"
          onClick={onOpenTimeMachine}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.09] transition cursor-pointer"
          title="Open Fly Sprite Time Machine snapshots & rollback"
        >
          <History className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
          <span>Time Machine</span>
          {checkpointsCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-200 font-mono text-[10px]">
              {checkpointsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={isNightShiftRunning}
          onClick={onTriggerNightShift}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 transition cursor-pointer disabled:opacity-50"
          title="Trigger autonomous Night Shift Box + GitHub drift sweep"
        >
          {isNightShiftRunning ? (
            <Sparkles className="h-3.5 w-3.5 animate-spin text-amber-300 shrink-0" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-amber-300 shrink-0" />
          )}
          <span>
            {isNightShiftRunning ? "Sweeping..." : "Simulate Night Shift"}
          </span>
        </button>
      </div>
    </header>
  );
}
