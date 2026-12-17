import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  applyNodeChanges,
  type Node,
  type Edge,
  type Connection,
  type NodeProps,
  type NodeChange,
  type EdgeChange,
  type OnNodeDrag,
  MarkerType,
} from "@xyflow/react";
import dagre from "@dagrejs/dagre";
import {
  BookOpen,
  Compass,
  GitBranch,
  LayoutGrid,
  Music,
  Plus,
  Users,
} from "lucide-react";
import type { NodeKind, StoryNode } from "../types";

interface StoryFlowData extends Record<string, unknown> {
  storyNode: StoryNode;
  isSelected: boolean;
}

const StoryFlowNode: React.FC<NodeProps<Node<StoryFlowData>>> = ({ data }) => {
  const { storyNode, isSelected } = data;
  const kindLabel =
    storyNode.type === "scene"
      ? "Scène"
      : storyNode.type === "note"
        ? "Note"
        : "PNJ";

  return (
    <div
      className={`story-node story-node-${storyNode.type} ${isSelected ? "selected" : ""}`}
    >
      <Handle type="target" position={Position.Left} className="flow-handle" />
      <div className="story-node-header">
        <span className={`kind-badge kind-${storyNode.type}`}>{kindLabel}</span>
        <div className="story-node-counts">
          {storyNode.audioCues.length > 0 && (
            <span className="count-pill" title="Pistes audio liées">
              <Music size={11} /> {storyNode.audioCues.length}
            </span>
          )}
          {storyNode.npcIds.length > 0 && (
            <span className="count-pill" title="PNJ liés">
              <Users size={11} /> {storyNode.npcIds.length}
            </span>
          )}
        </div>
      </div>
      <div className="story-node-title">{storyNode.title || "Sans titre"}</div>
      <Handle type="source" position={Position.Right} className="flow-handle" />
    </div>
  );
};

const nodeTypes = { storyNode: StoryFlowNode };

export function computeAutoLayout(
  storyNodes: StoryNode[],
  direction: "LR" | "TB"
): StoryNode[] {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: 55,
    ranksep: 110,
  });

  const width = 230;
  const height = 82;

  for (const n of storyNodes) {
    g.setNode(n.id, { width, height });
  }
  for (const n of storyNodes) {
    for (const parentId of n.parentIds) {
      if (storyNodes.some((p) => p.id === parentId)) {
        g.setEdge(parentId, n.id);
      }
    }
  }

  dagre.layout(g);

  return storyNodes.map((n) => {
    const pos = g.node(n.id);
    return {
      ...n,
      position: {
        x: Math.round(pos.x - width / 2),
        y: Math.round(pos.y - height / 2),
      },
    };
  });
}

interface SceneGraphProps {
  nodes: StoryNode[];
  selectedNodeId: string | null;
  autoCrossfade: boolean;
  onToggleAutoCrossfade: () => void;
  onSelectNode: (nodeId: string) => void;
  onAddNode: (kind: NodeKind) => void;
  onUpdatePositions: (updates: Record<string, { x: number; y: number }>) => void;
  onConnectNodes: (parentId: string, childId: string) => void;
  onDisconnectNodes: (parentId: string, childId: string) => void;
  onAutoLayout: (direction: "LR" | "TB") => void;
}

export const SceneGraph: React.FC<SceneGraphProps> = ({
  nodes,
  selectedNodeId,
  autoCrossfade,
  onToggleAutoCrossfade,
  onSelectNode,
  onAddNode,
  onUpdatePositions,
  onConnectNodes,
  onDisconnectNodes,
  onAutoLayout,
}) => {
  const [flowNodes, setFlowNodes] = useState<Node<StoryFlowData>[]>(() =>
    nodes.map((n) => ({
      id: n.id,
      type: "storyNode",
      position: n.position,
      data: {
        storyNode: n,
        isSelected: n.id === selectedNodeId,
      },
      selected: n.id === selectedNodeId,
    }))
  );

  // Sync external campaign node updates while preserving React Flow's internal
  // state (measured dimensions, dragging flags, etc.) so nodes and edges never flicker or disappear.
  useEffect(() => {
    setFlowNodes((prev) => {
      const prevById = new Map(prev.map((p) => [p.id, p]));
      return nodes.map((n) => {
        const existing = prevById.get(n.id);
        return {
          ...existing,
          id: n.id,
          type: "storyNode",
          position: existing?.dragging ? existing.position : n.position,
          data: {
            storyNode: n,
            isSelected: n.id === selectedNodeId,
          },
          selected: n.id === selectedNodeId,
        };
      });
    });
  }, [nodes, selectedNodeId]);

  const flowEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    for (const n of nodes) {
      for (const parentId of n.parentIds) {
        if (!nodes.some((p) => p.id === parentId)) continue;
        edges.push({
          id: `${parentId}->${n.id}`,
          source: parentId,
          target: n.id,
          animated: n.id === selectedNodeId || parentId === selectedNodeId,
          markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
          style: { strokeWidth: 2 },
        });
      }
    }
    return edges;
  }, [nodes, selectedNodeId]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<Node<StoryFlowData>>[]) => {
      const safeChanges = changes.filter((c) => c.type !== "remove");
      setFlowNodes((nds) => applyNodeChanges(safeChanges, nds));
    },
    []
  );

  const handleNodeDragStop: OnNodeDrag<Node<StoryFlowData>> = useCallback(
    (_event, _node, draggedNodes) => {
      const committed: Record<string, { x: number; y: number }> = {};
      for (const n of draggedNodes) {
        committed[n.id] = {
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
        };
      }
      if (Object.keys(committed).length > 0) {
        onUpdatePositions(committed);
      }
    },
    [onUpdatePositions]
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      for (const change of changes) {
        if (change.type === "remove") {
          const [parentId, childId] = change.id.split("->");
          if (parentId && childId) {
            onDisconnectNodes(parentId, childId);
          }
        }
      }
    },
    [onDisconnectNodes]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target && connection.source !== connection.target) {
        onConnectNodes(connection.source, connection.target);
      }
    },
    [onConnectNodes]
  );

  return (
    <main className="graph-container">
      <div className="graph-toolbar">
        <div className="toolbar-group">
          <button className="btn btn-sm btn-primary" onClick={() => onAddNode("scene")}>
            <Plus size={14} />
            <Compass size={14} />
            <span>Scène</span>
          </button>
          <button className="btn btn-sm" onClick={() => onAddNode("note")}>
            <Plus size={14} />
            <BookOpen size={14} />
            <span>Note</span>
          </button>
          <button className="btn btn-sm" onClick={() => onAddNode("npc")}>
            <Plus size={14} />
            <Users size={14} />
            <span>Nœud PNJ</span>
          </button>
        </div>

        <div className="toolbar-group">
          <button
            className="btn btn-sm"
            onClick={() => onAutoLayout("LR")}
            title="Disposition horizontale (Frise chronologique)"
          >
            <LayoutGrid size={14} />
            <span>Frise</span>
          </button>
          <button
            className="btn btn-sm"
            onClick={() => onAutoLayout("TB")}
            title="Disposition verticale (Arbre de possibilités)"
          >
            <GitBranch size={14} />
            <span>Arbre</span>
          </button>
          <label className="toggle-label" title="Lancer automatiquement les ambiances en cliquant sur une scène">
            <input
              type="checkbox"
              checked={autoCrossfade}
              onChange={onToggleAutoCrossfade}
            />
            <span>Fondu auto</span>
          </label>
        </div>
      </div>

      <div className="flow-wrapper">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onNodesChange={handleNodesChange}
          onNodeDragStop={handleNodeDragStop}
          onEdgesChange={handleEdgesChange}
          onConnect={handleConnect}
          onNodeClick={(_e, node) => onSelectNode(node.id)}
          fitView
          deleteKeyCode={["Delete", "Backspace"]}
        >
          <Background gap={22} size={1} color="#2c3344" />
          <Controls />
          <MiniMap
            nodeColor={(n) => {
              const kind = (n.data as StoryFlowData)?.storyNode?.type;
              if (kind === "scene") return "#d97706";
              if (kind === "note") return "#3b82f6";
              return "#10b981";
            }}
            maskColor="rgba(15, 18, 25, 0.7)"
          />
        </ReactFlow>
      </div>
    </main>
  );
};
