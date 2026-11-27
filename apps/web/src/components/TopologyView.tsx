import type {
  BootstrapResponse,
  ConnectorService,
  SkillManifest,
} from "@darwin/shared";
import { Cpu, Database, Layers, ShieldCheck } from "lucide-react";
import type { DarwinPhase } from "../hooks/useDarwin";
import { SkillGraph } from "./SkillGraph";

interface TopologyViewProps {
  activeConnectors: ConnectorService[];
  skills: SkillManifest[];
  activeSkillId: string | null;
  activeConnectorPulses: Record<string, number>;
  activePhase: DarwinPhase;
  bootstrap: BootstrapResponse | null;
  onSelectSkill: (id: string) => void;
  onOpenSecurity: () => void;
}

export function TopologyView({
  activeConnectors,
  skills,
  activeSkillId,
  activeConnectorPulses,
  activePhase,
  bootstrap,
  onSelectSkill,
  onOpenSecurity,
}: TopologyViewProps) {
  const stats = bootstrap?.stats;
  const totalCalls =
    (stats?.ollamaCalls ?? 0) +
    (stats?.typesafeCalls ?? 0) +
    (stats?.frontierCalls ?? 0);

  return (
    <div className="h-full w-full p-5 flex flex-col lg:flex-row gap-4 overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 rounded-2xl border border-[var(--border-hairline)] overflow-hidden relative shadow-xs">
        <SkillGraph
          activeConnectors={activeConnectors}
          skills={skills}
          activeSkillId={activeSkillId}
          activeConnectorPulses={activeConnectorPulses}
          activePhase={activePhase}
          onSelectSkill={onSelectSkill}
        />
      </div>

      {/* Non-overlapping Docked Memory & Routing Card */}
      <aside className="w-full lg:w-72 shrink-0 os-panel-elevated rounded-2xl p-4 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Memory &amp; Routing
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[10px] font-mono uppercase text-[var(--ink-secondary)]">
              {activePhase}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)]">
              <div className="flex items-center gap-1 text-[10px] font-mono text-[var(--ink-muted)]">
                <Database className="h-3 w-3 text-[var(--accent)]" />
                <span>Pinecone</span>
              </div>
              <div className="mt-1 text-base font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                {stats?.pineconeVectors ?? 0} vec
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)]">
              <div className="flex items-center gap-1 text-[10px] font-mono text-[var(--ink-muted)]">
                <Layers className="h-3 w-3 text-[var(--status-ok)]" />
                <span>Panels</span>
              </div>
              <div className="mt-1 text-base font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                {stats?.skillsInstalled ?? skills.length} live
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] space-y-2 text-[11px] font-mono">
            <div className="flex items-center justify-between text-[var(--ink-primary)]">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" />
                Total Calls
              </span>
              <span className="font-semibold tabular-nums">{totalCalls}</span>
            </div>
            <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1 text-[10px] text-[var(--ink-muted)]">
              <div className="flex items-center justify-between">
                <span>Ollama Cloud / Fallback</span>
                <span className="text-[var(--ink-secondary)] tabular-nums">
                  {stats?.ollamaCalls ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>TypeSafe Router</span>
                <span className="text-[var(--ink-secondary)] tabular-nums">
                  {stats?.typesafeCalls ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Frontier Synthesis</span>
                <span className="text-[var(--ink-secondary)] tabular-nums">
                  {stats?.frontierCalls ?? 0}
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            Click any synthesized skill node on the canvas to launch its live
            panel in Studio.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSecurity}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[var(--os-surface-solid)] hover:bg-[var(--os-surface-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] transition cursor-pointer"
        >
          <ShieldCheck
            className="h-3.5 w-3.5"
            style={{ color: "var(--status-ok)" }}
          />
          <span>Verify 0 VM Secrets</span>
        </button>
      </aside>
    </div>
  );
}
