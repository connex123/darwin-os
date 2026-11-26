import { useState } from "react";
import { LayoutGrid, Moon, AlertCircle } from "lucide-react";
import { CommandBar } from "./components/CommandBar";
import { DynamicCanvas } from "./components/DynamicCanvas";
import { GenesisFeed } from "./components/GenesisFeed";
import { HeaderBar } from "./components/HeaderBar";
import { NightShiftTab } from "./components/NightShiftTab";
import { SecurityDrawer } from "./components/SecurityDrawer";
import { SkillGraph } from "./components/SkillGraph";
import { useDarwin } from "./hooks/useDarwin";

type RightTab = "canvas" | "nightshift";

export function App() {
  const {
    bootstrap,
    wsConnected,
    events,
    skills,
    approvals,
    activeSkillId,
    activeUiUrl,
    activeRunResult,
    activeConnectorPulses,
    activePhase,
    isRunning,
    isNightShiftRunning,
    securityAudit,
    error,
    submitPrompt,
    selectSkill,
    clearActiveContext,
    triggerNightShift,
    approveProposal,
    rejectProposal,
    refreshSecurityAudit,
  } = useDarwin();

  const [rightTab, setRightTab] = useState<RightTab>("canvas");
  const [securityOpen, setSecurityOpen] = useState(false);

  const activeSkill = skills.find((s) => s.id === activeSkillId) ?? null;
  const pendingApprovals = approvals.filter(
    (a) => a.status === "PENDING_APPROVAL",
  );

  const handleHeaderNightShift = async () => {
    setRightTab("nightshift");
    await triggerNightShift();
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#09090B] text-zinc-100 overflow-hidden">
      <HeaderBar
        bootstrap={bootstrap}
        wsConnected={wsConnected}
        pendingApprovalsCount={pendingApprovals.length}
        isNightShiftRunning={isNightShiftRunning}
        onOpenSecurity={() => setSecurityOpen(true)}
        onTriggerNightShift={() => void handleHeaderNightShift()}
      />

      {error && (
        <div className="shrink-0 px-4 py-1.5 bg-rose-950/60 border-b border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}

      {/* Main 2-Pane Split Deck */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Pane (5 cols / ~42%): Skill Graph + Genesis Telemetry */}
        <section className="lg:col-span-5 min-h-0 flex flex-col border-r border-zinc-800/90">
          <div className="h-[46%] min-h-[240px] border-b border-zinc-800/90">
            <SkillGraph
              activeConnectors={
                bootstrap?.activeConnectors ?? [
                  "github",
                  "box",
                  "pinecone",
                  "ollama",
                  "anthropic",
                ]
              }
              skills={skills}
              activeSkillId={activeSkillId}
              activeConnectorPulses={activeConnectorPulses}
              activePhase={activePhase}
              onSelectSkill={(id) => {
                selectSkill(id);
                setRightTab("canvas");
              }}
            />
          </div>
          <div className="flex-1 min-h-0">
            <GenesisFeed events={events} />
          </div>
        </section>

        {/* Right Pane (7 cols / ~58%): Dynamic Micro-App Canvas & Night Shift */}
        <section className="lg:col-span-7 min-h-0 flex flex-col">
          <div className="shrink-0 px-4 border-b border-zinc-800/90 bg-[#18181B]/40 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRightTab("canvas")}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition cursor-pointer ${
                rightTab === "canvas"
                  ? "border-emerald-400 text-zinc-100"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-emerald-400" />
              Live Micro-App Canvas
            </button>

            <button
              type="button"
              onClick={() => setRightTab("nightshift")}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition cursor-pointer ${
                rightTab === "nightshift"
                  ? "border-amber-400 text-zinc-100"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Moon className="h-3.5 w-3.5 text-amber-400" />
              Night Shift Briefing
              {pendingApprovals.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {pendingApprovals.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0">
            {rightTab === "canvas" ? (
              <DynamicCanvas
                activeSkill={activeSkill}
                activeUiUrl={activeUiUrl}
                activeRunResult={activeRunResult}
                isRunning={isRunning}
                onQuickPrompt={(prompt) => {
                  void submitPrompt(prompt, { useActiveContext: false });
                }}
              />
            ) : (
              <NightShiftTab
                approvals={approvals}
                isNightShiftRunning={isNightShiftRunning}
                onTriggerScan={triggerNightShift}
                onApprove={approveProposal}
                onReject={rejectProposal}
              />
            )}
          </div>
        </section>
      </main>

      <CommandBar
        activeSkillId={activeSkillId}
        isRunning={isRunning}
        onSubmit={async (prompt, opts) => {
          setRightTab("canvas");
          await submitPrompt(prompt, opts);
        }}
        onClearActiveSkill={clearActiveContext}
      />

      <SecurityDrawer
        open={securityOpen}
        audit={securityAudit}
        onClose={() => setSecurityOpen(false)}
        onRefresh={refreshSecurityAudit}
      />
    </div>
  );
}
export default App;
