import { useMemo } from "react";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import type { ConnectorService, SkillManifest } from "@darwin/shared";
import type { DarwinPhase } from "../hooks/useDarwin";

interface SkillGraphProps {
  activeConnectors: ConnectorService[];
  skills: SkillManifest[];
  activeSkillId: string | null;
  activeConnectorPulses: Record<string, number>;
  activePhase: DarwinPhase;
  onSelectSkill: (skillId: string) => void;
}

const DISPLAY_CONNECTORS: Array<{
  id: ConnectorService;
  label: string;
  subtitle: string;
}> = [
  { id: "github", label: "GitHub", subtitle: "Repos & Issues" },
  { id: "box", label: "Box", subtitle: "Specs & Docs" },
  { id: "pinecone", label: "Pinecone", subtitle: "Vector Memory" },
  { id: "ollama", label: "Ollama Cloud", subtitle: "Fast Inference" },
  { id: "typesafe", label: "TypeSafe AI", subtitle: "Calibrated Router" },
  { id: "anthropic", label: "Anthropic", subtitle: "Claude Sonnet 4.6" },
];

type ConnectorNodeData = {
  label: string;
  subtitle: string;
  connected: boolean;
  pulsing: boolean;
};

type CoreNodeData = {
  phase: DarwinPhase;
  skillCount: number;
};

type SkillNodeData = {
  skillId: string;
  label: string;
  hasUI: boolean;
  usageCount: number;
  selected: boolean;
};

function ConnectorNode({ data }: NodeProps<Node<ConnectorNodeData>>) {
  return (
    <div
      className="w-[156px] px-3 py-2 rounded-xl border text-left transition-all duration-200"
      style={{
        backgroundColor: "var(--os-surface-solid)",
        borderColor: data.pulsing
          ? "var(--accent)"
          : "var(--border-hairline)",
        boxShadow: "var(--shadow-panel)",
      }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] font-semibold text-[var(--ink-primary)] truncate">
          {data.label}
        </span>
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{
            backgroundColor: data.pulsing
              ? "var(--accent)"
              : data.connected
                ? "var(--status-ok)"
                : "var(--status-warn)",
          }}
          title={
            data.connected
              ? "Connected via Sprites Gateway"
              : "Fallback Routing Active"
          }
        />
      </div>
      <div className="text-[10px] text-[var(--ink-muted)] font-mono truncate">
        {data.subtitle}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!bg-[var(--border-strong)] !border-[var(--os-surface-solid)] !w-2 !h-2"
      />
    </div>
  );
}

function CoreNode({ data }: NodeProps<Node<CoreNodeData>>) {
  const active = data.phase !== "idle";
  const statusText =
    data.phase === "genesis"
      ? "Synthesizing"
      : data.phase === "recall"
        ? "Pinecone Recall"
        : data.phase === "nightshift"
          ? "Night Shift"
          : "ext4 Persistent";

  return (
    <div
      className="w-[172px] px-3.5 py-3.5 rounded-2xl border text-center transition-all duration-200"
      style={{
        backgroundColor: "var(--os-surface-solid)",
        borderColor: active ? "var(--accent)" : "var(--border-strong)",
        boxShadow: "var(--shadow-elevated)",
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-[var(--accent)] !border-[var(--os-surface-solid)] !w-2.5 !h-2.5"
      />
      <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--ink-muted)]">
        Fly Sprite VM
      </div>
      <div className="text-xs font-semibold tracking-tight text-[var(--ink-primary)] mt-0.5">
        Darwin Core
      </div>
      <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[var(--os-surface-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            backgroundColor: active ? "var(--accent)" : "var(--status-ok)",
          }}
        />
        <span>{statusText}</span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!bg-[var(--accent)] !border-[var(--os-surface-solid)] !w-2.5 !h-2.5"
      />
    </div>
  );
}

function SkillNode({ data }: NodeProps<Node<SkillNodeData>>) {
  return (
    <div
      className="w-[178px] px-3 py-2.5 rounded-xl border cursor-pointer transition-all duration-200"
      style={{
        backgroundColor: "var(--os-surface-solid)",
        borderColor: data.selected
          ? "var(--accent)"
          : "var(--border-hairline)",
        boxShadow: "var(--shadow-panel)",
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-[var(--accent)] !border-[var(--os-surface-solid)] !w-2 !h-2"
      />
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] font-semibold text-[var(--ink-primary)] truncate">
          {data.label}
        </span>
        {data.hasUI && (
          <span
            className="px-1.5 py-0.5 rounded text-[9px] font-mono border"
            style={{
              backgroundColor: "var(--accent-tint)",
              color: "var(--accent)",
              borderColor: "var(--accent-border)",
            }}
          >
            UI
          </span>
        )}
      </div>
      <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-[var(--ink-muted)]">
        <span className="truncate">{data.skillId}</span>
        <span>{data.usageCount}x</span>
      </div>
    </div>
  );
}

const nodeTypes = {
  connector: ConnectorNode,
  core: CoreNode,
  skill: SkillNode,
};

export function SkillGraph({
  activeConnectors,
  skills,
  activeSkillId,
  activeConnectorPulses,
  activePhase,
  onSelectSkill,
}: SkillGraphProps) {
  const { nodes, edges } = useMemo(() => {
    const builtNodes: Node[] = [];
    const builtEdges: Edge[] = [];
    const now = Date.now();

    DISPLAY_CONNECTORS.forEach((conn, idx) => {
      const pulsing =
        (activeConnectorPulses[conn.id] ?? 0) > now - 2500;
      const connected = activeConnectors.includes(conn.id);
      builtNodes.push({
        id: `conn-${conn.id}`,
        type: "connector",
        position: { x: 16, y: 12 + idx * 58 },
        data: {
          label: conn.label,
          subtitle: conn.subtitle,
          connected,
          pulsing,
        } satisfies ConnectorNodeData,
      });

      builtEdges.push({
        id: `edge-conn-${conn.id}`,
        source: `conn-${conn.id}`,
        target: "darwin-core",
        animated: pulsing,
        style: {
          stroke: pulsing ? "var(--accent)" : "var(--flow-edge)",
          strokeWidth: pulsing ? 2 : 1.25,
        },
      });
    });

    builtNodes.push({
      id: "darwin-core",
      type: "core",
      position: { x: 230, y: 138 },
      data: {
        phase: activePhase,
        skillCount: skills.length,
      } satisfies CoreNodeData,
    });

    const visibleSkills = skills.slice(0, 6);
    if (visibleSkills.length === 0) {
      builtNodes.push({
        id: "skill-placeholder",
        type: "skill",
        position: { x: 454, y: 146 },
        data: {
          skillId: "no-skills-yet",
          label: "Awaiting First Panel",
          hasUI: false,
          usageCount: 0,
          selected: false,
        } satisfies SkillNodeData,
      });
      builtEdges.push({
        id: "edge-placeholder",
        source: "darwin-core",
        target: "skill-placeholder",
        style: { stroke: "var(--flow-edge)", strokeDasharray: "4 4" },
      });
    } else {
      visibleSkills.forEach((skill, idx) => {
        const isSelected = skill.id === activeSkillId;
        builtNodes.push({
          id: `skill-${skill.id}`,
          type: "skill",
          position: { x: 454, y: 36 + idx * 72 },
          data: {
            skillId: skill.id,
            label: skill.name,
            hasUI: skill.hasUI,
            usageCount: skill.usageCount,
            selected: isSelected,
          } satisfies SkillNodeData,
        });

        builtEdges.push({
          id: `edge-skill-${skill.id}`,
          source: "darwin-core",
          target: `skill-${skill.id}`,
          animated: isSelected,
          style: {
            stroke: isSelected ? "var(--accent)" : "var(--flow-edge)",
            strokeWidth: isSelected ? 2 : 1.3,
          },
        });
      });
    }

    return { nodes: builtNodes, edges: builtEdges };
  }, [
    activeConnectors,
    skills,
    activeSkillId,
    activeConnectorPulses,
    activePhase,
  ]);

  return (
    <div className="h-full w-full relative bg-[var(--os-surface)]">
      <div className="absolute top-3 left-3.5 z-10 pointer-events-none">
        <span className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-[0.12em] bg-[var(--os-surface-solid)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]">
          System Topology
        </span>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        onNodeClick={(_event, node) => {
          if (node.id.startsWith("skill-") && node.id !== "skill-placeholder") {
            onSelectSkill(node.id.slice("skill-".length));
          }
        }}
      >
        <Background color="var(--flow-dots)" gap={20} />
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
