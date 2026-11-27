import { useEffect, useMemo, useState } from "react";
import type { SkillManifest } from "@darwin/shared";
import {
  ArrowRight,
  History,
  Home,
  Layers,
  Moon,
  Network,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { NavTab } from "./TopNavDock";

interface CommandPaletteProps {
  open: boolean;
  skills: SkillManifest[];
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onSelectSkill: (id: string) => void;
  onRefreshSkill: (id: string) => Promise<unknown>;
  onOpenTimeMachine: () => void;
  onOpenSecurity: () => void;
  onTriggerNightShift: () => Promise<unknown>;
  onSubmitMission: (prompt: string) => Promise<unknown>;
}

interface PaletteItem {
  id: string;
  section: "Navigation & OS" | "Installed Panels" | "Quick Blueprints";
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette({
  open,
  skills,
  onClose,
  onNavigate,
  onSelectSkill,
  onRefreshSkill,
  onOpenTimeMachine,
  onOpenSecurity,
  onTriggerNightShift,
  onSubmitMission,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const base: PaletteItem[] = [
      {
        id: "nav-home",
        section: "Navigation & OS",
        title: "Go to Spatial Home",
        subtitle: "Command surface, live embedded panels & proactive briefings",
        icon: <Home className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onNavigate("home");
          onClose();
        },
      },
      {
        id: "nav-workspace",
        section: "Navigation & OS",
        title: "Open Panels Studio",
        subtitle: "Interactive sandboxed panels, source inspector & evolution",
        icon: <Layers className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onNavigate("workspace");
          onClose();
        },
      },
      {
        id: "nav-topology",
        section: "Navigation & OS",
        title: "Open System Topology",
        subtitle: "Sprites Connectors, Darwin Core & installed panels schematic",
        icon: <Network className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onNavigate("topology");
          onClose();
        },
      },
      {
        id: "nav-nightshift",
        section: "Navigation & OS",
        title: "Open Night Shift Briefing",
        subtitle: "Review dry-run verified remediation proposals",
        icon: <Moon className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onNavigate("nightshift");
          onClose();
        },
      },
      {
        id: "os-timemachine",
        section: "Navigation & OS",
        title: "Open Fly Sprite Time Machine",
        subtitle: "Capture snapshot or restore VM filesystem state",
        icon: <History className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onClose();
          onOpenTimeMachine();
        },
      },
      {
        id: "os-security",
        section: "Navigation & OS",
        title: "Open Zero-Credentials Security Audit",
        subtitle: "Inspect live process.env keys & connector gateway logs",
        icon: (
          <ShieldCheck
            className="h-4 w-4"
            style={{ color: "var(--status-ok)" }}
          />
        ),
        action: () => {
          onClose();
          onOpenSecurity();
        },
      },
      {
        id: "os-nightshift-run",
        section: "Navigation & OS",
        title: "Run Night Shift Scan",
        subtitle: "Sweep Box specs vs GitHub issues for spec drift",
        icon: <Moon className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onClose();
          onNavigate("nightshift");
          void onTriggerNightShift();
        },
      },
    ];

    const skillItems: PaletteItem[] = skills.flatMap((skill) => [
      {
        id: `skill-open-${skill.id}`,
        section: "Installed Panels",
        title: `Open ${skill.name}`,
        subtitle: `v${skill.version} · ${skill.requiredConnectors.join(", ")} · ${skill.usageCount} runs`,
        icon: <Layers className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onSelectSkill(skill.id);
          onNavigate("workspace");
          onClose();
        },
      },
      {
        id: `skill-refresh-${skill.id}`,
        section: "Installed Panels",
        title: `Refresh Live: ${skill.name}`,
        subtitle: "Execute cached skill against live connectors",
        icon: <RefreshCw className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onClose();
          onNavigate("workspace");
          void onRefreshSkill(skill.id);
        },
      },
    ]);

    const missions: PaletteItem[] = [
      {
        id: "mission-drift",
        section: "Quick Blueprints",
        title: "Synthesize Box vs GitHub Spec Drift Tracker",
        subtitle: "Cross-reference specs in Box against open GitHub issues",
        icon: <Sparkles className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onClose();
          onNavigate("workspace");
          void onSubmitMission(
            "Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker.",
          );
        },
      },
      {
        id: "mission-sprint",
        section: "Quick Blueprints",
        title: "Build GitHub Issue Priority & Release Readiness Board",
        subtitle: "Audit open GitHub issues and Box roadmap specs",
        icon: <Sparkles className="h-4 w-4 text-[var(--accent)]" />,
        action: () => {
          onClose();
          onNavigate("workspace");
          void onSubmitMission(
            "Audit open GitHub issues and Box roadmap specs to build a release readiness priority matrix.",
          );
        },
      },
    ];

    const all = [...base, ...skillItems, ...missions];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q),
    );
  }, [
    skills,
    query,
    onNavigate,
    onClose,
    onSelectSkill,
    onRefreshSkill,
    onOpenTimeMachine,
    onOpenSecurity,
    onTriggerNightShift,
    onSubmitMission,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length === 0 ? 0 : (prev + 1) % items.length,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length === 0 ? 0 : (prev - 1 + items.length) % items.length,
        );
      } else if (e.key === "Enter") {
        const chosen = items[selectedIndex];
        if (chosen) {
          e.preventDefault();
          chosen.action();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 backdrop-blur-xs"
      style={{ backgroundColor: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl os-panel-elevated rounded-2xl overflow-hidden os-animate-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
          <Search className="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to space, open a panel, take checkpoint, or launch blueprint..."
            className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1.5 rounded-full hover:bg-[var(--os-surface-subtle)] text-[var(--ink-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--ink-muted)]">
              No matching OS actions or panels for &quot;{query}&quot;.
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.action}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                    active
                      ? "bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--ink-primary)]"
                      : "border border-transparent text-[var(--ink-primary)] hover:bg-[var(--os-surface-subtle)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[var(--ink-secondary)] truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-[var(--ink-muted)]">
                      {item.section}
                    </span>
                    <ArrowRight
                      className={`h-3.5 w-3.5 ${
                        active ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                      }`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border-hairline)] bg-[var(--os-surface-subtle)] flex items-center justify-between text-[10px] font-mono text-[var(--ink-muted)]">
          <span>↑↓ Navigate · Enter Execute · Esc Close</span>
          <span>⌘K</span>
        </div>
      </div>
    </div>
  );
}
