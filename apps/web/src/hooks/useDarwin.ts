import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_ROUTES,
  type ApprovalActionResponse,
  type ApprovalRecord,
  type BootstrapResponse,
  type NightShiftTriggerResponse,
  type SecurityAuditResponse,
  type SkillExecutionResult,
  type SkillManifest,
  type TelemetryEvent,
} from "@darwin/shared";

export type DarwinPhase = "idle" | "recall" | "genesis" | "nightshift";

export function useDarwin() {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [skills, setSkills] = useState<SkillManifest[]>([]);
  const [recentRuns, setRecentRuns] = useState<SkillExecutionResult[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [activeUiUrl, setActiveUiUrl] = useState<string | null>(null);
  const [activeRunResult, setActiveRunResult] =
    useState<SkillExecutionResult | null>(null);
  const [activeConnectorPulses, setActiveConnectorPulses] = useState<
    Record<string, number>
  >({});
  const [activePhase, setActivePhase] = useState<DarwinPhase>("idle");
  const [isRunning, setIsRunning] = useState(false);
  const [isNightShiftRunning, setIsNightShiftRunning] = useState(false);
  const [securityAudit, setSecurityAudit] =
    useState<SecurityAuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<number | null>(null);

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
        if (prev) return prev;
        const first = data.skills[0];
        if (!first) return null;
        if (first.hasUI) {
          setActiveUiUrl(API_ROUTES.skillUi(first.id));
        }
        return first.id;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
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
  }, [refreshBootstrap]);

  useEffect(() => {
    let closed = false;
    let attempt = 0;

    const connect = () => {
      if (closed) return;
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${wsProto}//${window.location.host}${API_ROUTES.ws}`);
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
          } else if (ev.type === "SKILL_REGISTERED") {
            void refreshBootstrap();
          } else if (ev.type === "NIGHTSHIFT_PROPOSAL") {
            void refreshBootstrap();
          } else if (ev.type === "RUN_COMPLETED") {
            setActivePhase("idle");
            setIsRunning(false);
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
  }, [refreshBootstrap]);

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
    ) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;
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
        }
        await refreshBootstrap();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsRunning(false);
        setActivePhase("idle");
      }
    },
    [activeSkillId, refreshBootstrap],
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
      await refreshBootstrap();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setIsNightShiftRunning(false);
      setActivePhase("idle");
    }
  }, [refreshBootstrap]);

  const approveProposal = useCallback(
    async (id: string) => {
      setError(null);
      const res = await fetch(API_ROUTES.approveProposal(id), {
        method: "POST",
      });
      const data = (await res.json()) as ApprovalActionResponse;
      if (!res.ok || data.error) {
        setError(data.error ?? `Approval failed (${res.status})`);
      }
      await refreshBootstrap();
      return data;
    },
    [refreshBootstrap],
  );

  const rejectProposal = useCallback(
    async (id: string) => {
      setError(null);
      const res = await fetch(API_ROUTES.rejectProposal(id), {
        method: "POST",
      });
      const data = (await res.json()) as ApprovalActionResponse;
      await refreshBootstrap();
      return data;
    },
    [refreshBootstrap],
  );

  return {
    bootstrap,
    wsConnected,
    events,
    skills,
    recentRuns,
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
    refreshBootstrap,
  };
}
