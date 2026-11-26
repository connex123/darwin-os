import type {
  BootstrapResponse,
  ConnectorService,
  SkillManifest,
} from "@darwin/shared";
import { Cpu, Database, ShieldCheck, Sparkles } from "lucide-react";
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

  return (
    <div className="h-full w-full p-4 flex flex-col lg:flex-row gap-3 overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 rounded-2xl darwin-glass border border-white/[0.09] overflow-hidden relative">
        <SkillGraph
          activeConnectors={activeConnectors}
          skills={skills}
          activeSkillId={activeSkillId}
          activeConnectorPulses={activeConnectorPulses}
          activePhase={activePhase}
          onSelectSkill={onSelectSkill}
        />
      </div>

      {/* Non-overlapping Docked Telemetry & Memory Glass Card */}
      <aside className="w-full lg:w-72 shrink-0 darwin-glass-elevated rounded-2xl p-4 border border-white/[0.11] flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-300 font-semibold">
              Memory &amp; Routing
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-mono text-emerald-300">
              {activePhase.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-black/35 border border-white/[0.06]">
              <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                <Database className="h-3 w-3 text-cyan-400" />
                <span>Pinecone</span>
              </div>
              <div className="mt-1 text-sm font-mono font-semibold text-zinc-100">
                {stats?.pineconeVectors ?? 0} vec
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-black/35 border border-white/[0.06]">
              <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                <Sparkles className="h-3 w-3 text-emerald-400" />
                <span>Skills</span>
              </div>
              <div className="mt-1 text-sm font-mono font-semibold text-zinc-100">
                {stats?.skillsInstalled ?? skills.length} live
              </div>
            </div>
          </div>

          <div className="space-y-2 p-3 rounded-xl bg-black/30 border border-white/[0.06] text-[11px] font-mono text-zinc-400">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-cyan-300" />
                Router Calls
              </span>
              <span className="text-zinc-100 font-semibold">
                {(stats?.ollamaCalls ?? 0) +
                  (stats?.typesafeCalls ?? 0) +
                  (stats?.frontierCalls ?? 0)}
              </span>
            </div>
            <div className="pt-1.5 border-t border-white/[0.06] space-y-1 text-[10px] text-zinc-400">
              <div className="flex items-center justify-between">
                <span>Ollama Cloud / Fallback</span>
                <span className="text-zinc-200">{stats?.ollamaCalls ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>TypeSafe AI Router</span>
                <span className="text-zinc-200">{stats?.typesafeCalls ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Frontier Synthesis</span>
                <span className="text-zinc-200">{stats?.frontierCalls ?? 0}</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Click any synthesized skill node on the left canvas to launch its
            live sandboxed micro-app in Studio.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSecurity}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-mono bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 transition cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Verify 0 Credentials in VM</span>
        </button>
      </aside>
    </div>
  );
}
