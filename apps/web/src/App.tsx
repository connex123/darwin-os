import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { CommandPalette } from "./components/CommandPalette";
import { HandoffHUD } from "./components/HandoffHUD";
import { HomeView } from "./components/HomeView";
import { NightShiftTab } from "./components/NightShiftTab";
import { SecurityDrawer } from "./components/SecurityDrawer";
import { TimeMachineDrawer } from "./components/TimeMachineDrawer";
import { TopNavDock, type NavTab, type OsTheme } from "./components/TopNavDock";
import { TopologyView } from "./components/TopologyView";
import { WorkspaceView } from "./components/WorkspaceView";
import { useDarwin } from "./hooks/useDarwin";

function getInitialTheme(): OsTheme {
  try {
    return localStorage.getItem("darwin-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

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

  const [theme, setTheme] = useState<OsTheme>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [securityOpen, setSecurityOpen] = useState(false);
  const [timeMachineOpen, setTimeMachineOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(true);
  const [evolveComposerOpen, setEvolveComposerOpen] = useState(false);

  // Sync theme to document root & localStorage cleanly
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("darwin-theme", theme);
    } catch {
      // Ignore storage unavailability
    }
  }, [theme]);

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
  const latestCheckpointId = checkpoints[0]?.id ?? null;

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

  return (
    <div className="h-screen w-screen flex flex-col os-atmosphere text-[var(--ink-primary)] overflow-hidden select-text">
      <TopNavDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "dark" ? "light" : "dark"))
        }
        spriteHost={bootstrap?.spriteHost ?? "darwin-os-b6yee.sprites.app"}
        wsConnected={wsConnected}
        skillsCount={skills.length}
        pendingApprovalsCount={pendingApprovals.length}
        checkpointsCount={checkpoints.length}
        onOpenSecurity={() => setSecurityOpen(true)}
        onOpenTimeMachine={() => setTimeMachineOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      {error && (
        <div
          className="shrink-0 px-5 py-2 border-b text-xs flex items-center gap-2"
          style={{
            backgroundColor: "var(--status-err-bg)",
            borderColor: "var(--status-err-border)",
            color: "var(--status-err)",
          }}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}

      {/* Full-Screen Spatial OS View */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === "home" && (
          <HomeView
            skills={skills}
            recentRuns={recentRuns}
            approvals={approvals}
            bootstrap={bootstrap}
            activeSkillId={activeSkillId}
            activeConnectors={activeConnectors}
            activeConnectorPulses={activeConnectorPulses}
            latestCheckpointId={latestCheckpointId}
            isRunning={isRunning}
            isNightShiftRunning={isNightShiftRunning}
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
            onTriggerNightShift={triggerNightShift}
            onOpenNightShift={() => setActiveTab("nightshift")}
            onOpenTimeMachine={() => setTimeMachineOpen(true)}
          />
        )}

        {activeTab === "workspace" && (
          <WorkspaceView
            theme={theme}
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

      {/* Non-intrusive OS Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm os-panel-elevated rounded-2xl px-4 py-3 flex items-start gap-3 os-animate-in">
          {toast.kind === "error" ? (
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5"
              style={{ color: "var(--status-err)" }}
            />
          ) : toast.kind === "success" ? (
            <CheckCircle2
              className="h-4 w-4 shrink-0 mt-0.5"
              style={{ color: "var(--status-ok)" }}
            />
          ) : (
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent)]" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--ink-primary)]">
              {toast.title}
            </div>
            {toast.detail && (
              <div className="mt-0.5 text-[11px] font-mono text-[var(--ink-secondary)] break-words">
                {toast.detail}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="p-0.5 rounded-full hover:bg-[var(--os-surface-subtle)] text-[var(--ink-muted)] cursor-pointer shrink-0"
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
