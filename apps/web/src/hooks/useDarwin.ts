import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_ROUTES,
  ProposeApprovalRequestSchema,
  type ApprovalActionResponse,
  type ApprovalRecord,
  type BootstrapResponse,
  type CheckpointRecord,
  type CheckpointsResponse,
  type NightShiftTriggerResponse,
  type ProposeApprovalRequest,
  type SecurityAuditResponse,
  type SkillExecutionResult,
  type SkillManifest,
  type TelemetryEvent,
} from "@darwin/shared";

export type DarwinPhase = "idle" | "recall" | "genesis" | "nightshift";

export interface DarwinToast {
  id: number;
  kind: "success" | "info" | "error";
  title: string;
  detail?: string;
}

export function useDarwin() {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [skills, setSkills] = useState<SkillManifest[]>([]);
  const [recentRuns, setRecentRuns] = useState<SkillExecutionResult[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointRecord[]>([]);
  const [nativeSpriteCheckpoints, setNativeSpriteCheckpoints] = useState(false);
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [activeUiUrl, setActiveUiUrl] = useState<string | null>(null);
  const [activeRunResult, setActiveRunResult] =
    useState<SkillExecutionResult | null>(null);
  const [activeConnectorPulses, setActiveConnectorPulses] = useState<
    Record<string, number>
  >({});
  const [activePhase, setActivePhase] = useState<DarwinPhase>("idle");
  const [isRunning, setIsRunning] = useState(false);
  const [isEvolving, setIsEvolving] = useState(false);
  const [isNightShiftRunning, setIsNightShiftRunning] = useState(false);
  const [isCheckpointBusy, setIsCheckpointBusy] = useState(false);
  const [refreshingSkillId, setRefreshingSkillId] = useState<string | null>(null);
  const [securityAudit, setSecurityAudit] =
    useState<SecurityAuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<DarwinToast | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const activeSkillIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeSkillIdRef.current = activeSkillId;
  }, [activeSkillId]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (kind: DarwinToast["kind"], title: string, detail?: string) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), kind, title, detail });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 5500);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetch(API_ROUTES.bootstrap);
      if (!res.ok) return;
      const data = (await res.json()) as BootstrapResponse;
      setBootstrap(data);
      setSkills(data.skills);
      setRecentRuns(data.recentRuns);
      setApprovals(data.approvals);

      setActiveSkillId((prev) => {
        const stillExists = prev && data.skills.some((s) => s.id === prev);
        if (stillExists) return prev;
        const first = data.skills[0];
        if (!first) {
          setActiveUiUrl(null);
          return null;
        }
        const firstRun = data.recentRuns.find((r) => r.skillId === first.id);
        setActiveRunResult((cur) => cur ?? firstRun ?? null);
        if (firstRun?.uiUrl) {
          setActiveUiUrl(firstRun.uiUrl);
        } else if (first.hasUI) {
          setActiveUiUrl(API_ROUTES.skillUi(first.id));
        } else {
          setActiveUiUrl(null);
        }
        return first.id;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const refreshCheckpoints = useCallback(async () => {
    try {
      const res = await fetch(API_ROUTES.checkpoints);
      if (!res.ok) return;
      const data = (await res.json()) as CheckpointsResponse;
      setNativeSpriteCheckpoints(data.nativeSpriteCheckpoints);
      setCheckpoints(data.checkpoints);
    } catch {
      // Ignore transient checkpoint fetch errors
    }
  }, []);

  const refreshSecurityAudit = useCallback(async () => {
    try {
      const res = await fetch(API_ROUTES.securityAudit);
      if (!res.ok) return;
      const data = (await res.json()) as SecurityAuditResponse;
      setSecurityAudit(data);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  // Expire connector glow pulses cleanly after 2.5 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 2500;
      setActiveConnectorPulses((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [k, ts] of Object.entries(prev)) {
          if (ts > cutoff) {
            next[k] = ts;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void refreshBootstrap();
    void refreshCheckpoints();
  }, [refreshBootstrap, refreshCheckpoints]);

  useEffect(() => {
    let closed = false;
    let attempt = 0;

    const connect = () => {
      if (closed) return;
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(
        `${wsProto}//${window.location.host}${API_ROUTES.ws}`,
      );
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsConnected(true);
      };

      ws.onmessage = (msg) => {
        try {
          const ev = JSON.parse(String(msg.data)) as TelemetryEvent;
          setEvents((prev) => [...prev.slice(-149), ev]);

          if (ev.type === "CONNECTOR_CALL") {
            setActiveConnectorPulses((prev) => ({
              ...prev,
              [ev.service]: Date.now(),
            }));
          } else if (ev.type === "ROUTER_DECISION") {
            setActivePhase(ev.engine === "frontier" ? "genesis" : "recall");
          } else if (ev.type === "GENESIS_STAGE") {
            setActivePhase("genesis");
          } else if (ev.type === "UI_MOUNT") {
            setActiveSkillId(ev.skillId);
            setActiveUiUrl(ev.url);
          } else if (
            ev.type === "SKILL_REGISTERED" ||
            ev.type === "NIGHTSHIFT_PROPOSAL"
          ) {
            void refreshBootstrap();
          } else if (ev.type === "CHECKPOINT_CREATED") {
            void refreshCheckpoints();
          } else if (ev.type === "RUN_COMPLETED") {
            setActivePhase("idle");
            setIsRunning(false);
            setIsEvolving(false);
            setRefreshingSkillId(null);
            void refreshBootstrap();
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (closed) return;
        const delay = Math.min(8000, 750 * Math.pow(1.6, attempt));
        attempt += 1;
        retryTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [refreshBootstrap, refreshCheckpoints]);

  const selectSkill = useCallback(
    (skillId: string) => {
      setActiveSkillId(skillId);
      const skill = skills.find((s) => s.id === skillId);
      const latestRun = recentRuns.find((r) => r.skillId === skillId);
      setActiveRunResult(latestRun ?? null);
      if (latestRun?.uiUrl) {
        setActiveUiUrl(latestRun.uiUrl);
      } else if (skill?.hasUI) {
        setActiveUiUrl(API_ROUTES.skillUi(skill.id));
      } else {
        setActiveUiUrl(null);
      }
    },
    [skills, recentRuns],
  );

  const clearActiveContext = useCallback(() => {
    setActiveSkillId(null);
  }, []);

  const submitPrompt = useCallback(
    async (
      prompt: string,
      opts?: { forceGenesis?: boolean; useActiveContext?: boolean },
    ): Promise<SkillExecutionResult | null> => {
      const trimmed = prompt.trim();
      if (!trimmed) return null;
      setError(null);
      setIsRunning(true);
      setActivePhase("recall");

      try {
        const res = await fetch(API_ROUTES.prompt, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: trimmed,
            ...(opts?.useActiveContext !== false && activeSkillId
              ? { activeSkillId }
              : {}),
            ...(opts?.forceGenesis ? { forceGenesis: true } : {}),
          }),
        });
        const result = (await res.json()) as SkillExecutionResult & {
          error?: string;
        };
        if (!res.ok && !result.skillId) {
          throw new Error(result.error ?? `Request failed (${res.status})`);
        }
        setActiveRunResult(result);
        setActiveSkillId(result.skillId);
        if (result.uiUrl) {
          setActiveUiUrl(result.uiUrl);
        }
        if (!result.success && result.error) {
          setError(result.error);
          showToast("error", "Skill Execution Issue", result.error);
        } else {
          showToast(
            result.cacheHit ? "info" : "success",
            result.cacheHit ? `Recalled ${result.skillId}` : `Synthesized ${result.skillId}`,
            `${result.durationMs}ms · ${result.modelUsed}`,
          );
        }
        await refreshBootstrap();
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", "Execution Failed", msg);
        return null;
      } finally {
        setIsRunning(false);
        setActivePhase("idle");
      }
    },
    [activeSkillId, refreshBootstrap, showToast],
  );

  const refreshSkill = useCallback(
    async (
      skillId: string,
      input?: Record<string, unknown>,
    ): Promise<SkillExecutionResult | null> => {
      setError(null);
      setRefreshingSkillId(skillId);
      setIsRunning(true);
      setActivePhase("recall");

      try {
        const res = await fetch(API_ROUTES.runSkill(skillId), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: input ?? {} }),
        });
        const result = (await res.json()) as SkillExecutionResult & {
          error?: string;
        };
        if (!res.ok && !result.skillId) {
          throw new Error(result.error ?? `Refresh failed (${res.status})`);
        }
        setActiveSkillId(result.skillId);
        setActiveRunResult(result);
        if (result.uiUrl) {
          setActiveUiUrl(result.uiUrl);
        }
        if (!result.success && result.error) {
          setError(result.error);
          showToast("error", `Refresh Failed (${skillId})`, result.error);
        } else {
          showToast(
            "info",
            `Live Data Refreshed · ${skillId}`,
            `${result.durationMs}ms · Zero-token recall`,
          );
        }
        await refreshBootstrap();
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", `Refresh Failed (${skillId})`, msg);
        return null;
      } finally {
        setRefreshingSkillId(null);
        setIsRunning(false);
        setActivePhase("idle");
      }
    },
    [refreshBootstrap, showToast],
  );

  const evolveSkill = useCallback(
    async (
      skillId: string,
      instruction: string,
    ): Promise<SkillExecutionResult | null> => {
      const trimmed = instruction.trim();
      if (!trimmed) return null;
      setError(null);
      setIsEvolving(true);
      setIsRunning(true);
      setActivePhase("genesis");

      try {
        const res = await fetch(API_ROUTES.evolveSkill(skillId), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instruction: trimmed }),
        });
        const result = (await res.json()) as SkillExecutionResult & {
          error?: string;
        };
        if (!res.ok && !result.skillId) {
          throw new Error(result.error ?? `Evolution failed (${res.status})`);
        }
        setActiveSkillId(result.skillId);
        setActiveRunResult(result);
        if (result.uiUrl) {
          setActiveUiUrl(result.uiUrl);
        }
        if (!result.success && result.error) {
          setError(result.error);
          showToast("error", `Evolution Issue (${skillId})`, result.error);
        } else {
          showToast(
            "success",
            `Evolved ${skillId}`,
            `Pre-evolution snapshot saved · ${result.durationMs}ms`,
          );
        }
        await Promise.all([refreshBootstrap(), refreshCheckpoints()]);
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", `Evolution Failed (${skillId})`, msg);
        return null;
      } finally {
        setIsEvolving(false);
        setIsRunning(false);
        setActivePhase("idle");
      }
    },
    [refreshBootstrap, refreshCheckpoints, showToast],
  );

  const deleteSkill = useCallback(
    async (skillId: string): Promise<boolean> => {
      setError(null);
      try {
        const res = await fetch(API_ROUTES.deleteSkill(skillId), {
          method: "DELETE",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error ?? `Delete failed (${res.status})`);
        }
        if (activeSkillIdRef.current === skillId) {
          setActiveSkillId(null);
          setActiveUiUrl(null);
          setActiveRunResult(null);
        }
        showToast("info", `Uninstalled ${skillId}`, "Removed skill & cleared panel.");
        await refreshBootstrap();
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", `Failed to remove ${skillId}`, msg);
        return false;
      }
    },
    [refreshBootstrap, showToast],
  );

  const proposeAction = useCallback(
    async (req: ProposeApprovalRequest): Promise<ApprovalRecord | null> => {
      setError(null);
      try {
        const res = await fetch(API_ROUTES.proposeApproval, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(req),
        });
        const data = (await res.json()) as {
          approval?: ApprovalRecord;
          error?: string;
        };
        if (!res.ok || !data.approval) {
          throw new Error(data.error ?? `Proposal failed (${res.status})`);
        }
        showToast(
          "success",
          "Action Queued for Approval",
          `${data.approval.title} (${req.service})`,
        );
        await refreshBootstrap();
        return data.approval;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", "Action Proposal Rejected", msg);
        return null;
      }
    },
    [refreshBootstrap, showToast],
  );

  // Bidirectional UI -> OS action bridge: strictly validated micro-app proposals
  const proposeActionRef = useRef(proposeAction);
  useEffect(() => {
    proposeActionRef.current = proposeAction;
  }, [proposeAction]);

  const lastProposalSigRef = useRef<{ sig: string; at: number } | null>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        event.origin !== "null" &&
        event.origin !== window.location.origin
      ) {
        return;
      }
      if (!event.data || typeof event.data !== "object") return;
      const raw = event.data as Record<string, unknown>;
      if (raw.type !== "DARWIN_PROPOSE_ACTION") return;

      const inner =
        raw.payload &&
        typeof raw.payload === "object" &&
        typeof (raw.payload as Record<string, unknown>).title === "string"
          ? (raw.payload as Record<string, unknown>)
          : raw;

      const candidate = {
        ...inner,
        skillId:
          typeof inner.skillId === "string" && inner.skillId.trim()
            ? inner.skillId
            : (activeSkillIdRef.current ?? "workspace-app"),
      };

      const parsed = ProposeApprovalRequestSchema.safeParse(candidate);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? "Invalid action payload";
        showToast("error", "Blocked Unsafe Micro-App Action", msg);
        return;
      }

      const sig = `${parsed.data.skillId}:${parsed.data.service}:${parsed.data.action}:${parsed.data.title}`;
      const now = Date.now();
      if (
        lastProposalSigRef.current &&
        lastProposalSigRef.current.sig === sig &&
        now - lastProposalSigRef.current.at < 1500
      ) {
        return;
      }
      lastProposalSigRef.current = { sig, at: now };
      void proposeActionRef.current(parsed.data);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [showToast]);

  const createCheckpoint = useCallback(
    async (comment?: string): Promise<CheckpointRecord | null> => {
      setError(null);
      setIsCheckpointBusy(true);
      try {
        const res = await fetch(API_ROUTES.checkpoints, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            comment && comment.trim() ? { comment: comment.trim() } : {},
          ),
        });
        const data = (await res.json()) as {
          checkpoint?: CheckpointRecord;
          error?: string;
        };
        if (!res.ok || !data.checkpoint) {
          throw new Error(data.error ?? `Checkpoint failed (${res.status})`);
        }
        showToast(
          "success",
          `Checkpoint ${data.checkpoint.id} Created`,
          data.checkpoint.comment,
        );
        await refreshCheckpoints();
        return data.checkpoint;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", "Checkpoint Creation Failed", msg);
        return null;
      } finally {
        setIsCheckpointBusy(false);
      }
    },
    [refreshCheckpoints, showToast],
  );

  const restoreCheckpoint = useCallback(
    async (id: string): Promise<{ ok: boolean; message: string }> => {
      setError(null);
      setIsCheckpointBusy(true);
      try {
        const res = await fetch(API_ROUTES.restoreCheckpoint(id), {
          method: "POST",
        });
        const data = (await res.json()) as {
          ok: boolean;
          id: string;
          restoring: boolean;
          message: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.message || `Restore failed (${res.status})`);
        }
        showToast("info", `Restoring Checkpoint ${id}`, data.message);
        await Promise.all([refreshBootstrap(), refreshCheckpoints()]);
        return { ok: true, message: data.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        showToast("error", `Restore Failed (${id})`, msg);
        return { ok: false, message: msg };
      } finally {
        setIsCheckpointBusy(false);
      }
    },
    [refreshBootstrap, refreshCheckpoints, showToast],
  );

  const triggerNightShift = useCallback(async () => {
    setError(null);
    setIsNightShiftRunning(true);
    setActivePhase("nightshift");
    try {
      const res = await fetch(API_ROUTES.nightShiftTrigger, {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error(`Night Shift failed (${res.status})`);
      }
      const data = (await res.json()) as NightShiftTriggerResponse;
      showToast(
        "success",
        "Night Shift Sweep Complete",
        `${data.proposals.length} proposal${data.proposals.length === 1 ? "" : "s"} · scanned ${data.scannedBoxFiles} Box files & ${data.scannedGithubIssues} issues`,
      );
      await refreshBootstrap();
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      showToast("error", "Night Shift Scan Failed", msg);
      return null;
    } finally {
      setIsNightShiftRunning(false);
      setActivePhase("idle");
    }
  }, [refreshBootstrap, showToast]);

  const approveProposal = useCallback(
    async (id: string) => {
      setError(null);
      const res = await fetch(API_ROUTES.approveProposal(id), {
        method: "POST",
      });
      const data = (await res.json()) as ApprovalActionResponse;
      if (!res.ok || data.error) {
        const msg = data.error ?? `Approval failed (${res.status})`;
        setError(msg);
        showToast("error", "Proposal Execution Failed", msg);
      } else {
        showToast(
          "success",
          "Proposal Executed Safely",
          `${data.approval.title}`,
        );
      }
      await refreshBootstrap();
      return data;
    },
    [refreshBootstrap, showToast],
  );

  const rejectProposal = useCallback(
    async (id: string) => {
      setError(null);
      const res = await fetch(API_ROUTES.rejectProposal(id), {
        method: "POST",
      });
      const data = (await res.json()) as ApprovalActionResponse;
      showToast("info", "Proposal Dismissed", data.approval?.title ?? id);
      await refreshBootstrap();
      return data;
    },
    [refreshBootstrap, showToast],
  );

  return {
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
    proposeAction,
    refreshCheckpoints,
    createCheckpoint,
    restoreCheckpoint,
    triggerNightShift,
    approveProposal,
    rejectProposal,
    refreshSecurityAudit,
    refreshBootstrap,
  };
}
