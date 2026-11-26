import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { CommandPalette } from "./components/CommandPalette";
import { HandoffHUD } from "./components/HandoffHUD";
import { HomeView } from "./components/HomeView";
import { NightShiftTab } from "./components/NightShiftTab";
import { SecurityDrawer } from "./components/SecurityDrawer";
import { SidebarRail, type NavTab } from "./components/SidebarRail";
import { TimeMachineDrawer } from "./components/TimeMachineDrawer";
import { TopologyView } from "./components/TopologyView";
import { TopStatusBar } from "./components/TopStatusBar";
import { WorkspaceView } from "./components/WorkspaceView";
import { useDarwin } from "./hooks/useDarwin";

export function App() {
  const {
    bootstrap,
    wsConnected,
    events,
    skills,
    recentRuns,
    approvals,
    checkpoints,
    nativeSpriteCheckpoints,
    activeSkillId,
    activeUiUrl,
    activeRunResult,
    activeConnectorPulses,
    activePhase,
    isRunning,
    isEvolving,
    isNightShiftRunning,
    isCheckpointBusy,
    refreshingSkillId,
    securityAudit,
    error,
    toast,
    dismissToast,
    submitPrompt,
    selectSkill,
    clearActiveContext,
    refreshSkill,
    evolveSkill,
    deleteSkill,
    triggerNightShift,
    approveProposal,
    rejectProposal,
    refreshSecurityAudit,
    refreshCheckpoints,
    createCheckpoint,
    restoreCheckpoint,
  } = useDarwin();

  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [securityOpen, setSecurityOpen] = useState(false);
  const [timeMachineOpen, setTimeMachineOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(true);
  const [evolveComposerOpen, setEvolveComposerOpen] = useState(false);

  // Global Cmd/Ctrl + K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeSkill = skills.find((s) => s.id === activeSkillId) ?? null;
  const pendingApprovals = approvals.filter(
    (a) => a.status === "PENDING_APPROVAL",
  );
  const activeConnectors = bootstrap?.activeConnectors ?? [
    "github",
    "box",
    "pinecone",
    "ollama",
    "anthropic",
  ];

  const handleSubmitAndFocusWorkspace = async (
    prompt: string,
    opts?: { forceGenesis?: boolean; useActiveContext?: boolean },
  ) => {
    setEvolveComposerOpen(false);
    setActiveTab("workspace");
    return submitPrompt(prompt, opts);
  };

  const handleOpenWorkspaceSkill = (
    skillId: string,
    opts?: { openEvolve?: boolean },
  ) => {
    selectSkill(skillId);
    setEvolveComposerOpen(Boolean(opts?.openEvolve));
    setActiveTab("workspace");
  };

  const handleTopNightShift = async () => {
    setActiveTab("nightshift");
    await triggerNightShift();
  };

  return (
    <div className="h-screen w-screen flex darwin-ambient-canvas text-zinc-100 overflow-hidden select-text">
      {/* Persistent 64px Hark Obsidian Glass Sidebar Rail */}
      <SidebarRail
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        skillsCount={skills.length}
        pendingApprovalsCount={pendingApprovals.length}
        checkpointsCount={checkpoints.length}
        onOpenSecurity={() => setSecurityOpen(true)}
        onOpenTimeMachine={() => setTimeMachineOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      {/* Right Main Shell */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <TopStatusBar
          activeTab={activeTab}
          activeSkill={activeSkill}
          bootstrap={bootstrap}
          wsConnected={wsConnected}
          checkpointsCount={checkpoints.length}
          isNightShiftRunning={isNightShiftRunning}
          onOpenSecurity={() => setSecurityOpen(true)}
          onOpenTimeMachine={() => setTimeMachineOpen(true)}
          onTriggerNightShift={() => void handleTopNightShift()}
        />

        {error && (
          <div className="shrink-0 px-4 py-1.5 bg-rose-950/70 border-b border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            <span className="truncate">{error}</span>
          </div>
        )}

        {/* Active OS Surface */}
        <main className="flex-1 min-h-0 relative overflow-hidden">
          {activeTab === "home" && (
            <HomeView
              skills={skills}
              recentRuns={recentRuns}
              approvals={approvals}
              activeSkillId={activeSkillId}
              activeConnectors={activeConnectors}
              activeConnectorPulses={activeConnectorPulses}
              isRunning={isRunning}
              refreshingSkillId={refreshingSkillId}
              onSubmitPrompt={handleSubmitAndFocusWorkspace}
              onOpenWorkspaceSkill={handleOpenWorkspaceSkill}
              onRefreshSkill={(id) => {
                selectSkill(id);
                setActiveTab("workspace");
                return refreshSkill(id);
              }}
              onDeleteSkill={deleteSkill}
              onApproveProposal={approveProposal}
              onRejectProposal={rejectProposal}
              onClearActiveContext={clearActiveContext}
              onOpenNightShift={() => setActiveTab("nightshift")}
            />
          )}

          {activeTab === "workspace" && (
            <WorkspaceView
              skills={skills}
              activeSkill={activeSkill}
              activeUiUrl={activeUiUrl}
              activeRunResult={activeRunResult}
              events={events}
              isRunning={isRunning}
              isEvolving={isEvolving}
              refreshingSkillId={refreshingSkillId}
              feedOpen={feedOpen}
              evolveComposerOpen={evolveComposerOpen}
              onToggleFeed={() => setFeedOpen((v) => !v)}
              onSetEvolveComposerOpen={setEvolveComposerOpen}
              onSelectSkill={selectSkill}
              onRefreshSkill={refreshSkill}
              onEvolveSkill={evolveSkill}
              onSubmitPrompt={submitPrompt}
              onBackHome={() => setActiveTab("home")}
            />
          )}

          {activeTab === "topology" && (
            <TopologyView
              activeConnectors={activeConnectors}
              skills={skills}
              activeSkillId={activeSkillId}
              activeConnectorPulses={activeConnectorPulses}
              activePhase={activePhase}
              bootstrap={bootstrap}
              onSelectSkill={(id) => handleOpenWorkspaceSkill(id)}
              onOpenSecurity={() => setSecurityOpen(true)}
            />
          )}

          {activeTab === "nightshift" && (
            <NightShiftTab
              approvals={approvals}
              isNightShiftRunning={isNightShiftRunning}
              onTriggerScan={triggerNightShift}
              onApprove={approveProposal}
              onReject={rejectProposal}
            />
          )}
        </main>
      </div>

      {/* Live Multi-Stage Floating Handoff HUD */}
      <HandoffHUD
        visible={isRunning || isEvolving || isNightShiftRunning}
        isEvolving={isEvolving}
        isNightShiftRunning={isNightShiftRunning}
        events={events}
        onInspectFeed={() => {
          setFeedOpen(true);
          setActiveTab("workspace");
        }}
      />

      {/* Non-intrusive Obsidian Glass Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm darwin-glass-elevated rounded-xl px-4 py-3 border border-white/[0.14] shadow-2xl flex items-start gap-3 darwin-animate-in">
          {toast.kind === "error" ? (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          ) : toast.kind === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-zinc-100">
              {toast.title}
            </div>
            {toast.detail && (
              <div className="mt-0.5 text-[11px] font-mono text-zinc-400 break-words">
                {toast.detail}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={dismissToast}
            className="p-0.5 rounded hover:bg-white/[0.08] text-zinc-400 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Command Palette (Ctrl/Cmd + K) */}
      <CommandPalette
        open={paletteOpen}
        skills={skills}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActiveTab}
        onSelectSkill={selectSkill}
        onRefreshSkill={refreshSkill}
        onOpenTimeMachine={() => setTimeMachineOpen(true)}
        onOpenSecurity={() => setSecurityOpen(true)}
        onTriggerNightShift={triggerNightShift}
        onSubmitMission={handleSubmitAndFocusWorkspace}
      />

      {/* Zero-Credentials VM Security Audit Drawer */}
      <SecurityDrawer
        open={securityOpen}
        audit={securityAudit}
        onClose={() => setSecurityOpen(false)}
        onRefresh={refreshSecurityAudit}
      />

      {/* Fly Sprite Time Machine Checkpoints Drawer */}
      <TimeMachineDrawer
        open={timeMachineOpen}
        checkpoints={checkpoints}
        nativeSpriteCheckpoints={nativeSpriteCheckpoints}
        isBusy={isCheckpointBusy}
        onClose={() => setTimeMachineOpen(false)}
        onRefresh={refreshCheckpoints}
        onCreateCheckpoint={createCheckpoint}
        onRestoreCheckpoint={restoreCheckpoint}
      />
    </div>
  );
}

export default App;
