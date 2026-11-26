import {
  Command,
  Dna,
  History,
  Home,
  Layers,
  Moon,
  Network,
  ShieldCheck,
} from "lucide-react";

export type NavTab = "home" | "workspace" | "topology" | "nightshift";

interface SidebarRailProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  skillsCount: number;
  pendingApprovalsCount: number;
  checkpointsCount: number;
  onOpenSecurity: () => void;
  onOpenTimeMachine: () => void;
  onOpenCommandPalette: () => void;
}

export function SidebarRail({
  activeTab,
  onSelectTab,
  skillsCount,
  pendingApprovalsCount,
  checkpointsCount,
  onOpenSecurity,
  onOpenTimeMachine,
  onOpenCommandPalette,
}: SidebarRailProps) {
  return (
    <aside
      aria-label="Primary OS Navigation"
      className="w-16 shrink-0 h-full darwin-glass-elevated border-r border-white/[0.08] flex flex-col items-center justify-between py-3 select-none z-30"
    >
      {/* Top Emblem + Primary Views */}
      <div className="flex flex-col items-center gap-3 w-full">
        <button
          type="button"
          onClick={() => onSelectTab("home")}
          title="Darwin OS Home"
          className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500/25 via-cyan-500/15 to-violet-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shadow-[0_0_20px_-6px_rgba(16,185,129,0.75)] hover:scale-105 transition cursor-pointer"
        >
          <Dna className="h-5 w-5" />
        </button>

        <div className="w-7 h-px bg-white/[0.08] my-0.5" />

        <nav className="flex flex-col items-center gap-1.5 w-full px-1.5">
          <RailButton
            active={activeTab === "home"}
            onClick={() => onSelectTab("home")}
            icon={<Home className="h-4 w-4" />}
            label="Home"
            title="Spatial Home & Composer"
          />
          <RailButton
            active={activeTab === "workspace"}
            onClick={() => onSelectTab("workspace")}
            icon={<Layers className="h-4 w-4" />}
            label="Studio"
            title="Micro-App Workspace & Evolution"
            badge={skillsCount > 0 ? skillsCount : undefined}
            badgeTone="cyan"
          />
          <RailButton
            active={activeTab === "topology"}
            onClick={() => onSelectTab("topology")}
            icon={<Network className="h-4 w-4" />}
            label="Graph"
            title="Live Agent & Connector Topology"
          />
          <RailButton
            active={activeTab === "nightshift"}
            onClick={() => onSelectTab("nightshift")}
            icon={<Moon className="h-4 w-4" />}
            label="Shift"
            title="Night Shift Autonomous Proposals"
            badge={pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined}
            badgeTone="amber"
          />
        </nav>
      </div>

      {/* Bottom OS Utility Triggers */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        <div className="w-7 h-px bg-white/[0.08] mb-1" />

        <RailButton
          active={false}
          onClick={onOpenCommandPalette}
          icon={<Command className="h-4 w-4" />}
          label="⌘K"
          title="Command Palette (Ctrl/Cmd + K)"
        />
        <RailButton
          active={false}
          onClick={onOpenTimeMachine}
          icon={<History className="h-4 w-4" />}
          label="Snap"
          title="Fly Sprite Time Machine Checkpoints"
          badge={checkpointsCount > 0 ? checkpointsCount : undefined}
          badgeTone="zinc"
        />
        <RailButton
          active={false}
          onClick={onOpenSecurity}
          icon={<ShieldCheck className="h-4 w-4 text-emerald-400" />}
          label="Zero"
          title="Zero-Credentials VM Security Audit"
          pulseDot
        />
      </div>
    </aside>
  );
}

interface RailButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  title: string;
  badge?: number;
  badgeTone?: "amber" | "cyan" | "zinc";
  pulseDot?: boolean;
}

function RailButton({
  active,
  onClick,
  icon,
  label,
  title,
  badge,
  badgeTone = "cyan",
  pulseDot = false,
}: RailButtonProps) {
  const badgeClasses =
    badgeTone === "amber"
      ? "bg-amber-500 text-zinc-950 font-bold"
      : badgeTone === "cyan"
        ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40"
        : "bg-zinc-700/80 text-zinc-200 border border-white/10";

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-current={active ? "page" : undefined}
      className={`relative w-full py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
        active
          ? "bg-white/[0.09] text-emerald-300 border border-white/[0.14] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.09)]"
          : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] border border-transparent"
      }`}
    >
      {active && (
        <span className="absolute left-0 top-2.5 bottom-2.5 w-0.5 rounded-r-full bg-emerald-400" />
      )}
      {icon}
      <span className="text-[10px] font-medium tracking-tight leading-none">
        {label}
      </span>

      {badge !== undefined && badge > 0 && (
        <span
          className={`absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono flex items-center justify-center leading-none ${badgeClasses}`}
        >
          {badge}
        </span>
      )}

      {pulseDot && (
        <span className="absolute top-1.5 right-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
      )}
    </button>
  );
}
