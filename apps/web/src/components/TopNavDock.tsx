import { Command, History, Moon, ShieldCheck, Sun } from "lucide-react";

export type NavTab = "home" | "workspace" | "topology" | "nightshift";
export type OsTheme = "light" | "dark";

interface TopNavDockProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: OsTheme;
  onToggleTheme: () => void;
  spriteHost: string;
  wsConnected: boolean;
  skillsCount: number;
  pendingApprovalsCount: number;
  checkpointsCount: number;
  onOpenSecurity: () => void;
  onOpenTimeMachine: () => void;
  onOpenCommandPalette: () => void;
}

const NAV_ITEMS: ReadonlyArray<{ id: NavTab; label: string }> = [
  { id: "home", label: "Home" },
  { id: "workspace", label: "Panels" },
  { id: "topology", label: "Topology" },
  { id: "nightshift", label: "Briefing" },
];

export function TopNavDock({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  spriteHost,
  wsConnected,
  skillsCount,
  pendingApprovalsCount,
  checkpointsCount,
  onOpenSecurity,
  onOpenTimeMachine,
  onOpenCommandPalette,
}: TopNavDockProps) {
  return (
    <header className="h-[60px] shrink-0 px-5 border-b border-[var(--border-hairline)] os-panel flex items-center justify-between gap-4 flex-nowrap whitespace-nowrap z-30">
      {/* Left: Bespoke Geometric Emblem, Wordmark, Quiet Live Indicator */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onSelectTab("home")}
          className="inline-flex items-center gap-2.5 text-[var(--ink-primary)] hover:opacity-80 transition cursor-pointer"
          title="Darwin OS Home"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-[var(--accent)] shrink-0"
          >
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
            <ellipse
              cx="12"
              cy="12"
              rx="9"
              ry="4.2"
              transform="rotate(-32 12 12)"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="12" cy="12" r="2.1" fill="currentColor" />
          </svg>
          <span className="text-[15px] font-semibold tracking-[-0.02em]">
            Darwin
          </span>
        </button>

        <span
          title={`Live Fly Sprite: ${spriteHost}`}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]"
        >
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{
              backgroundColor: wsConnected ? "var(--status-ok)" : "var(--status-warn)",
            }}
          />
          <span>{wsConnected ? "Live" : "Syncing"}</span>
        </span>
      </div>

      {/* Center: Tactile Segmented Space Switcher */}
      <nav
        aria-label="Primary Spaces"
        className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)]"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          const badge =
            item.id === "nightshift" && pendingApprovalsCount > 0
              ? pendingApprovalsCount
              : item.id === "workspace" && skillsCount > 0
                ? skillsCount
                : undefined;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                active
                  ? "bg-[var(--os-surface-solid)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-xs"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent"
              }`}
            >
              <span>{item.label}</span>
              {badge !== undefined && (
                <span
                  className="min-w-[16px] h-4 px-1 rounded-full text-[10px] font-mono inline-flex items-center justify-center leading-none"
                  style={
                    item.id === "nightshift"
                      ? {
                          backgroundColor: "var(--status-warn-bg)",
                          color: "var(--status-warn)",
                        }
                      : {
                          backgroundColor: "var(--accent-tint)",
                          color: "var(--accent)",
                        }
                  }
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Restrained Utility Triggers + Atmospheric Theme Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSecurity}
          title="Zero-Credentials VM Security Audit"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] transition cursor-pointer"
        >
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--status-ok)" }}
          />
          <span className="hidden md:inline font-mono">0 VM Secrets</span>
        </button>

        <button
          type="button"
          onClick={onOpenTimeMachine}
          title="Fly Sprite Time Machine Checkpoints"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] transition cursor-pointer"
        >
          <History className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <span className="hidden md:inline">Time Machine</span>
          {checkpointsCount > 0 && (
            <span className="font-mono text-[10px] text-[var(--ink-muted)]">
              {checkpointsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Command Palette (Ctrl/Cmd + K)"
          aria-label="Open Command Palette"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-mono bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] transition cursor-pointer"
        >
          <Command className="h-3 w-3" />
          <span>K</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "dark"
              ? "Switch to atmospheric daylight theme"
              : "Switch to twilight dark theme"
          }
          title={
            theme === "dark"
              ? "Atmospheric Daylight"
              : "Twilight Dark"
          }
          className="h-8 w-8 rounded-full inline-flex items-center justify-center bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-[var(--border-hairline)] transition cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </header>
  );
}
