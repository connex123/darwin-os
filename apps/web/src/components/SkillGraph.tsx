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
  { id: "typesafe", label: "TypeSafe AI", subtitle: "Jev Decision" },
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
      className={`w-[148px] px-2.5 py-1.5 rounded-lg border text-left transition-all duration-200 ${
        data.pulsing
          ? "bg-emerald-950/70 border-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.45)]"
          : "bg-[#18181B] border-zinc-800 hover:border-zinc-700"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] font-semibold text-zinc-100 truncate">
          {data.label}
        </span>
        <span
          className={`h-2 w-2 rounded-full shrink-0 ${
            data.pulsing
              ? "bg-emerald-400 animate-ping"
              : data.connected
                ? "bg-emerald-400"
                : "bg-cyan-400/70"
          }`}
          title={data.connected ? "Connected via Sprites Gateway" : "Ollama Calibrated Fallback"}
        />
      </div>
      <div className="text-[10px] text-zinc-400 font-mono truncate">
        {data.subtitle}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!bg-zinc-600 !border-zinc-900 !w-2 !h-2"
      />
    </div>
  );
}

function CoreNode({ data }: NodeProps<Node<CoreNodeData>>) {
  const ringStyle =
    data.phase === "genesis"
      ? "border-violet-400 shadow-[0_0_26px_rgba(139,92,246,0.45)] bg-violet-950/30"
      : data.phase === "recall"
        ? "border-cyan-400 shadow-[0_0_24px_rgba(6,182,212,0.4)] bg-cyan-950/30"
        : data.phase === "nightshift"
          ? "border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.35)] bg-amber-950/25"
          : "border-emerald-500/60 shadow-[0_0_16px_rgba(16,185,129,0.18)] bg-[#18181B]";

  const statusText =
    data.phase === "genesis"
      ? "GENESIS SYNTHESIS"
      : data.phase === "recall"
        ? "PINECONE RECALL"
        : data.phase === "nightshift"
          ? "NIGHT SHIFT"
          : "EXT4 READY";

  return (
    <div
      className={`w-[162px] px-3 py-3 rounded-xl border-2 text-center transition-all duration-300 ${ringStyle}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-emerald-400 !border-zinc-950 !w-2.5 !h-2.5"
      />
      <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
        Fly Sprite VM
      </div>
      <div className="text-xs font-bold tracking-wider text-zinc-100 mt-0.5">
        DARWIN CORE
      </div>
      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-zinc-950/80 border border-zinc-800 text-emerald-300">
        {statusText}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!bg-cyan-400 !border-zinc-950 !w-2.5 !h-2.5"
      />
    </div>
  );
}

function SkillNode({ data }: NodeProps<Node<SkillNodeData>>) {
  return (
    <div
      className={`w-[164px] px-2.5 py-2 rounded-lg border cursor-pointer transition-all duration-200 ${
        data.selected
          ? "bg-cyan-950/50 border-cyan-400 shadow-[0_0_18px_rgba(6,182,212,0.35)]"
          : "bg-[#18181B] border-zinc-700 hover:border-emerald-500/60"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-cyan-400 !border-zinc-950 !w-2 !h-2"
      />
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold text-zinc-100 truncate">
          {data.label}
        </span>
        {data.hasUI && (
          <span className="px-1 py-0.2 rounded text-[9px] font-mono bg-violet-500/20 text-violet-300 border border-violet-500/30">
            UI
          </span>
        )}
      </div>
      <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-zinc-400">
        <span className="truncate">{data.skillId}</span>
        <span>{data.usageCount}×</span>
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
        position: { x: 16, y: 12 + idx * 54 },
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
          stroke: pulsing ? "#10B981" : "#27272A",
          strokeWidth: pulsing ? 2.5 : 1.25,
        },
      });
    });

    builtNodes.push({
      id: "darwin-core",
      type: "core",
      position: { x: 222, y: 132 },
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
        position: { x: 438, y: 142 },
        data: {
          skillId: "no-skills-yet",
          label: "Awaiting First Genesis",
          hasUI: false,
          usageCount: 0,
          selected: false,
        } satisfies SkillNodeData,
      });
      builtEdges.push({
        id: "edge-placeholder",
        source: "darwin-core",
        target: "skill-placeholder",
        style: { stroke: "#27272A", strokeDasharray: "4 4" },
      });
    } else {
      visibleSkills.forEach((skill, idx) => {
        const isSelected = skill.id === activeSkillId;
        builtNodes.push({
          id: `skill-${skill.id}`,
          type: "skill",
          position: { x: 438, y: 24 + idx * 64 },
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
            stroke: isSelected ? "#06B6D4" : "#3F3F46",
            strokeWidth: isSelected ? 2.2 : 1.4,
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
    <div className="h-full w-full relative bg-[#09090B]">
      <div className="absolute top-2.5 left-3 z-10 flex items-center gap-2 pointer-events-none">
        <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 bg-zinc-900/90 border border-zinc-800 px-2 py-0.5 rounded">
          Live Cognitive Topology
        </span>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        onNodeClick={(_event, node) => {
          if (node.id.startsWith("skill-") && node.id !== "skill-placeholder") {
            onSelectSkill(node.id.slice("skill-".length));
          }
        }}
      >
        <Background color="#18181B" gap={18} />
        <Controls
          position="bottom-right"
          showInteractive={false}
          className="!bg-zinc-900 !border-zinc-800"
        />
      </ReactFlow>
    </div>
  );
}
