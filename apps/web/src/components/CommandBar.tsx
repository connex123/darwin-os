import { useState, type FormEvent } from "react";
import { ArrowUp, Loader2, Sparkles, X } from "lucide-react";

interface CommandBarProps {
  activeSkillId: string | null;
  isRunning: boolean;
  onSubmit: (
    prompt: string,
    opts?: { forceGenesis?: boolean; useActiveContext?: boolean },
  ) => Promise<void>;
  onClearActiveSkill: () => void;
}

const DEMO_PRESETS = [
  {
    label: "1. Box vs GitHub Drift Tracker",
    prompt:
      "Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker.",
  },
  {
    label: "2. Follow-up: High Priority Only",
    prompt: "Filter to high-priority drift only.",
  },
  {
    label: "3. PR & Milestone Readiness",
    prompt:
      "Audit open GitHub pull requests and Box roadmap milestones into a release readiness board.",
  },
];

export function CommandBar({
  activeSkillId,
  isRunning,
  onSubmit,
  onClearActiveSkill,
}: CommandBarProps) {
  const [prompt, setPrompt] = useState("");
  const [forceGenesis, setForceGenesis] = useState(false);

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || isRunning) return;
    setPrompt("");
    await onSubmit(text, { forceGenesis, useActiveContext: true });
  };

  return (
    <footer className="shrink-0 border-t border-zinc-800/90 bg-[#09090B] px-4 py-2.5 space-y-2">
      {/* Quick Presets & Active Skill Context */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isRunning}
              onClick={() => void onSubmit(preset.prompt, { forceGenesis, useActiveContext: true })}
              className="px-2.5 py-1 rounded-md text-[11px] bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 hover:border-zinc-700 transition cursor-pointer disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {activeSkillId && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
              <span>Context: {activeSkillId}</span>
              <button
                type="button"
                onClick={onClearActiveSkill}
                className="hover:text-white cursor-pointer"
                title="Clear active skill context"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          <button
            type="button"
            onClick={() => setForceGenesis((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono border transition cursor-pointer ${
              forceGenesis
                ? "bg-violet-500/20 text-violet-300 border-violet-500/45"
                : "bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Force Genesis
          </button>
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={(e) => void handleFormSubmit(e)} className="flex items-center gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={isRunning}
          placeholder="Ask Darwin to analyze Box specs, inspect GitHub repos, or synthesize a new verified tool & UI..."
          className="flex-1 bg-[#18181B] border border-zinc-800 focus:border-emerald-500/60 focus:outline-none rounded-xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500"
        />
        <button
          type="submit"
          disabled={isRunning || prompt.trim().length === 0}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRunning ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUp className="h-4 w-4" />
          )}
          <span>{isRunning ? "Evolving" : "Execute"}</span>
        </button>
      </form>
    </footer>
  );
}
