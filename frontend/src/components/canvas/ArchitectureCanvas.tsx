import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  useNodesState,
  useNodesInitialized,
  useReactFlow,
  useStore,
  useEdgesState,
  Position,
  ConnectionLineType,
  MarkerType,
} from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';

import { nodeTypes } from './CustomNodes';
import { edgeTypes } from './CustomEdges';
import { MinimapRadarControl } from './MinimapRadarControl';
import type { GraphNode, GraphEdge, GraphNodeData } from '../../types';

interface ArchitectureCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onSelectNode: (nodeData: GraphNodeData) => void;
  layoutDirection?: 'TB' | 'LR';
  isBlastRadiusActive?: boolean;
  focusNodeId?: string;
}

const getLayoutedElements = (
  nodes: Node[],
  edges: Edge[],
  direction: 'TB' | 'LR' = 'TB'
) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const isHorizontal = direction === 'LR';
  const moduleOverview = nodes.every((node) => node.type === 'moduleNode');
  dagreGraph.setGraph({
    rankdir: direction,
    ranksep: moduleOverview ? 42 : isHorizontal ? 100 : 80,
    nodesep: moduleOverview ? 28 : isHorizontal ? 50 : 60,
  });

  const dimensions = (node: Node) => {
    if (node.type === 'moduleNode') return { width: 240, height: 64 };
    if (node.type === 'symbolNode') return { width: 240, height: 120 };
    return { width: 260, height: 140 };
  };

  nodes.forEach((node) => dagreGraph.setNode(node.id, dimensions(node)));

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    const { width, height } = dimensions(node);

    return {
      ...node,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: nodeWithPosition ? nodeWithPosition.x - width / 2 : 0,
        y: nodeWithPosition ? nodeWithPosition.y - height / 2 : 0,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
};

function GraphViewport({
  graphNodes, direction, focusId,
}: { graphNodes: GraphNode[]; direction: 'TB' | 'LR'; focusId?: string }) {
  const { fitView, getNode } = useReactFlow();
  const ready = useNodesInitialized();
  const width = useStore((store) => store.width);
  const height = useStore((store) => store.height);
  const previous = useRef<{ graphNodes: GraphNode[]; direction: 'TB' | 'LR'; width: number; height: number; focusId?: string }>(null);

  useEffect(() => {
    if (!ready || !width || !height) return;
    const before = previous.current;
    const layoutChanged = !before || before.graphNodes !== graphNodes || before.direction !== direction ||
      before.width !== width || before.height !== height;
    const focusChanged = focusId !== before?.focusId;
    if (!layoutChanged && !focusChanged) return;

    const frame = requestAnimationFrame(() => {
      previous.current = { graphNodes, direction, width, height, focusId };
      if (focusId && getNode(focusId)) {
        void fitView({ nodes: [{ id: focusId }], padding: 0.22, maxZoom: 1 });
      } else if (layoutChanged) {
        void fitView({ padding: 0.14, maxZoom: 1 });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [graphNodes, direction, focusId, ready, width, height, fitView, getNode]);

  return null;
}

export const ArchitectureCanvas: React.FC<ArchitectureCanvasProps> = ({
  nodes: initialNodes,
  edges: initialEdges,
  onSelectNode,
  layoutDirection = 'TB',
  isBlastRadiusActive = false,
  focusNodeId,
}) => {
  const canvas = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  // Format and layout elements whenever input nodes/edges or direction changes
  useEffect(() => {
    const formattedNodes: Node[] = initialNodes.map((n) => ({
      id: n.id,
      type: n.type,
      ariaLabel: n.data.name || n.data.label,
      data: n.data as unknown as Record<string, unknown>,
      position: n.position || { x: 0, y: 0 },
    }));

    const formattedEdges: Edge[] = initialEdges.map((e) => {
      const isViolation = (e.data as any)?.isViolation;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        type: isViolation ? 'driftViolation' : ((e as any)?.type || 'custom'),
        animated: e.animated || isBlastRadiusActive || isViolation,
        data: e.data as unknown as Record<string, unknown>,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: isViolation || isBlastRadiusActive ? '#f43f5e' : '#64748b',
        },
      };
    });

    const layouted = getLayoutedElements(formattedNodes, formattedEdges, layoutDirection);
    setNodes(layouted.nodes);
    setEdges(layouted.edges);
  }, [initialNodes, initialEdges, layoutDirection, isBlastRadiusActive, setNodes, setEdges]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      onSelectNode(node.data as unknown as GraphNodeData);
    },
    [onSelectNode]
  );

  return (
    <div
      ref={canvas}
      style={{ backgroundColor: 'var(--bg-canvas)' }}
      className={'w-full h-full relative' + (compact ? ' nous-graph-overview' : '')}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionLineType={ConnectionLineType.SmoothStep}
        onMove={(_, { zoom }) => {
          canvas.current?.style.setProperty('--nous-graph-zoom', String(zoom));
          setCompact(zoom < 0.55);
        }}
        minZoom={0.002}
        maxZoom={2.5}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="var(--dot-grid-color)"
        />
        <GraphViewport graphNodes={initialNodes} direction={layoutDirection} focusId={focusNodeId} />
        <Controls className="nous-rf-controls" fitViewOptions={{ padding: 0.14 }} />
        <MinimapRadarControl layoutDirection={layoutDirection} />
      </ReactFlow>
    </div>
  );
};
