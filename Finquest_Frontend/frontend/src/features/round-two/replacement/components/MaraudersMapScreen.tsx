import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import {
  Pin,
  X,
  User,
  Building2,
  Landmark,
  ScrollText,
  SkipForward,
  FileText,
  CheckSquare,
  ArrowRight,
} from 'lucide-react';
import {
  BorrowerDocument,
  BorrowerScenario,
  DossierTabName,
  MapEdge,
  MapNode,
  EdgeVerificationStatus,
} from '../data/contracts';
import { BorrowerWorkspaceState } from '../types/gameState';
import { playDocumentMove } from '../lib/soundEffects';
import {
  MAP_VIEWBOX_WIDTH,
  MAP_VIEWBOX_HEIGHT,
  TOKEN_WIDTH,
  TOKEN_HEIGHT,
  SIGNBOARD_HEIGHT,
  SIGNBOARD_FONT_SIZE,
  Point2D,
  BoundingBox,
  NodeShapeType,
  computeBorrowerEdgesGeometry,
  getNodeCenter,
  getNodeShapeType,
  getNodeTypeLabel,
  getEdgePillText,
  buildRoundedOrthogonalPath,
  offsetOrthogonalPolyline,
} from '../lib/mapGeometry';

interface MaraudersMapScreenProps {
  borrower: BorrowerScenario;
  borrowers: BorrowerScenario[];
  borrowerState: BorrowerWorkspaceState;
  onRevealNodeIds: (nodeIds: string[]) => void;
  onOpenDossierDocument: (tab: DossierTabName) => void;
  onTogglePinDoc: (docId: string) => void;
  onCiteDocInSlip: (docId: string) => void;
  onOpenDecisionSlip: () => void;
  soundEnabled: boolean;
}

type ActiveCardState =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | null;

// Exact Animation Timing Constants (Requirement 2)
const NODE_POP_DURATION_MS = 350;
const EDGE_DRAW_DURATION_MS = 800;
const EDGE_LABEL_FADE_DURATION_MS = 250;
const EDGE_LABEL_START_RATIO = 0.6; // 60% of 800ms = 480ms
const CHAIN_STEP_PAUSE_MS = 300;
const STEP_CYCLE_MS = NODE_POP_DURATION_MS + EDGE_DRAW_DURATION_MS + CHAIN_STEP_PAUSE_MS; // 1450ms

function getIntroSeenKey(borrowerId: string): string {
  return `gringotts_map_intro_seen_${borrowerId}`;
}

function getNodeNoteKey(borrowerId: string, nodeId: string): string {
  return `gringotts_map_note_${borrowerId}_${nodeId}`;
}

/**
 * Computes perpendicular sleeper ticks along an orthogonal polyline.
 */
function computeRailSleepers(
  points: Point2D[],
  spacing = 12,
  halfLen = 4.2
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const sleepers: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 14) continue;

    const ux = dx / segLen;
    const uy = dy / segLen;
    const px = -uy;
    const py = ux;

    const startOffset = 10;
    const endOffset = segLen - 10;
    for (let d = startOffset; d <= endOffset; d += spacing) {
      const cx = p1.x + ux * d;
      const cy = p1.y + uy * d;
      sleepers.push({
        x1: Number((cx - px * halfLen).toFixed(2)),
        y1: Number((cy - py * halfLen).toFixed(2)),
        x2: Number((cx + px * halfLen).toFixed(2)),
        y2: Number((cy + py * halfLen).toFixed(2)),
      });
    }
  }
  return sleepers;
}

/**
 * Computes faint alternating left/right footprint positions along a PAYS track
 * (shown only while the coin travels). Skips any footprint that would overlap
 * the edge label signboard or endpoint nodes, and assigns a delay in step with
 * the 1.5s coin loop.
 */
function computeRouteFootprints(
  points: Point2D[],
  pillBox: BoundingBox,
  spacing = 24
): Array<{ x: number; y: number; angleDeg: number; stepIdx: number; delayMs: number }> {
  const prints: Array<{
    x: number;
    y: number;
    angleDeg: number;
    stepIdx: number;
    delayMs: number;
  }> = [];

  let totalLen = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segLengths.push(len);
    totalLen += len;
  }
  if (totalLen < 40) return prints;

  let stepIdx = 0;
  let cumLen = 0;
  const labelPad = 12;

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const segLen = segLengths[i];
    if (segLen < 20) {
      cumLen += segLen;
      continue;
    }

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const ux = dx / segLen;
    const uy = dy / segLen;
    const nx = -uy;
    const ny = ux;
    const angleDeg = Number(((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1));

    const startMargin = i === 0 ? 22 : 12;
    const endMargin = i === points.length - 2 ? 22 : 12;

    for (let d = startMargin; d <= segLen - endMargin; d += spacing) {
      const lateral = stepIdx % 2 === 0 ? -5.8 : 5.8;
      const fx = Number((p1.x + ux * d + nx * lateral).toFixed(2));
      const fy = Number((p1.y + uy * d + ny * lateral).toFixed(2));

      // Never overlap the edge signboard label box
      const overlapsLabel =
        fx >= pillBox.xMin - labelPad &&
        fx <= pillBox.xMax + labelPad &&
        fy >= pillBox.yMin - labelPad &&
        fy <= pillBox.yMax + labelPad;

      if (!overlapsLabel) {
        const progress = Math.max(0, Math.min(1, (cumLen + d) / totalLen));
        // Step in along with the coin across the 1500ms loop, leaving ~400ms to fade out
        const delayMs = Math.round(progress * 1040);
        prints.push({
          x: fx,
          y: fy,
          angleDeg,
          stepIdx,
          delayMs,
        });
      }
      stepIdx++;
    }

    cumLen += segLen;
  }

  return prints;
}

/**
 * Renders clearly distinct, thicker, high-contrast line styles for the three statuses:
 * - Verified: bold solid double-rail track with sleepers
 * - Unverified: bold dashed double-rail track
 * - Conflicting: wide triple-rail track (outer rails + distinct central conflicting rail)
 */
function renderEdgeTrackByStatus(
  points: Point2D[],
  status: EdgeVerificationStatus,
  isPays: boolean
) {
  const centerPath = buildRoundedOrthogonalPath(points, 10);

  if (status === 'Conflicting') {
    const outerLeft = buildRoundedOrthogonalPath(offsetOrthogonalPolyline(points, -5.2), 8);
    const outerRight = buildRoundedOrthogonalPath(offsetOrthogonalPolyline(points, 5.2), 8);
    const sleepers = computeRailSleepers(points, 13, 6.4);

    return (
      <g>
        {sleepers.map((s, idx) => (
          <line
            key={idx}
            x1={s.x1}
            y1={s.y1}
            x2={s.x2}
            y2={s.y2}
            stroke="#594133"
            strokeOpacity="0.55"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        ))}
        {/* Triple high-contrast rails for Conflicting */}
        <path
          d={outerLeft}
          fill="none"
          stroke="#1B1612"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={centerPath}
          fill="none"
          stroke="#6B2327"
          strokeWidth={2.0}
          strokeDasharray="4, 3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={outerRight}
          fill="none"
          stroke="#1B1612"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {isPays && (
          <path
            d={centerPath}
            fill="none"
            stroke="transparent"
            strokeWidth={2}
            markerEnd="url(#rail-pays-arrow)"
          />
        )}
      </g>
    );
  }

  if (status === 'Unverified') {
    const railLeft = buildRoundedOrthogonalPath(offsetOrthogonalPolyline(points, -2.6), 9);
    const railRight = buildRoundedOrthogonalPath(offsetOrthogonalPolyline(points, 2.6), 9);

    return (
      <g>
        <path
          d={railLeft}
          fill="none"
          stroke="#1B1612"
          strokeWidth={2.2}
          strokeDasharray="9, 6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={railRight}
          fill="none"
          stroke="#1B1612"
          strokeWidth={2.2}
          strokeDasharray="9, 6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {isPays && (
          <path
            d={centerPath}
            fill="none"
            stroke="transparent"
            strokeWidth={2}
            markerEnd="url(#rail-pays-arrow)"
          />
        )}
      </g>
    );
  }

  // Verified: Bold solid double-rail with cross sleepers
  const railLeft = buildRoundedOrthogonalPath(offsetOrthogonalPolyline(points, -2.5), 10);
  const railRight = buildRoundedOrthogonalPath(offsetOrthogonalPolyline(points, 2.5), 10);
  const sleepers = computeRailSleepers(points, 12, 4.2);

  return (
    <g>
      {sleepers.map((s, idx) => (
        <line
          key={idx}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke="#594133"
          strokeOpacity="0.6"
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      ))}
      <path
        d={railLeft}
        fill="none"
        stroke="#1B1612"
        strokeWidth={2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={railRight}
        fill="none"
        stroke="#1B1612"
        strokeWidth={2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {isPays && (
        <path
          d={centerPath}
          fill="none"
          stroke="transparent"
          strokeWidth={2}
          markerEnd="url(#rail-pays-arrow)"
        />
      )}
    </g>
  );
}

/**
 * Large Clear Legend Sample SVG (68px wide) for the Bottom-Left Filter Legend.
 */
const TrackStatusSampleSvg: React.FC<{
  status: EdgeVerificationStatus;
  width?: number;
}> = ({ status, width = 68 }) => {
  const samplePts: Point2D[] = [
    { x: 5, y: 13 },
    { x: width - 5, y: 13 },
  ];
  return (
    <svg
      width={width}
      height={26}
      viewBox={`0 0 ${width} 26`}
      role="img"
      aria-label={`${status} line style`}
      className="shrink-0 overflow-visible"
    >
      {renderEdgeTrackByStatus(samplePts, status, false)}
    </svg>
  );
};

/**
 * Entity Type Icon for Nodes (person = User, company = Building2, account = Vault/Landmark, document = Parchment/ScrollText).
 */
const NodeEntityIcon: React.FC<{ shapeType: NodeShapeType }> = ({ shapeType }) => {
  const isDoc = shapeType === 'record';
  const colorClass = isDoc ? 'text-[#7A5824]' : 'text-[#D9B45F]';
  const iconProps = { className: `w-4 h-4 ${colorClass} shrink-0` };

  switch (shapeType) {
    case 'person':
      return <User {...iconProps} />;
    case 'account':
      return <Landmark {...iconProps} />;
    case 'record':
      return <ScrollText {...iconProps} />;
    case 'business':
    default:
      return <Building2 {...iconProps} />;
  }
};

export const MaraudersMapScreen: React.FC<MaraudersMapScreenProps> = ({
  borrower,
  borrowerState,
  onRevealNodeIds,
  onOpenDossierDocument,
  onTogglePinDoc,
  onCiteDocInSlip,
  onOpenDecisionSlip,
  soundEnabled,
}) => {
  const [activeCard, setActiveCard] = useState<ActiveCardState>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<EdgeVerificationStatus | 'All'>('All');

  // Team note text for currently open node card (saved in sessionStorage per borrower + node)
  const [nodeNoteText, setNodeNoteText] = useState<string>('');

  // Intro animation state (once per borrower per session in sessionStorage)
  const [introPlaying, setIntroPlaying] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(getIntroSeenKey(borrower.id)) !== 'true';
    } catch {
      return false;
    }
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // One coordinate system for tracks, labels and node cards: the map is laid out
  // on a fixed 1320x640 stage and uniformly scaled to fit, so nodes can never drift
  // away from their tracks at any viewport width or height.
  // Callback ref: the stage may mount after the first render (intro / loading states).
  const [stageHost, setStageHost] = useState<HTMLDivElement | null>(null);
  const [stageScale, setStageScale] = useState(1);
  useLayoutEffect(() => {
    const host = stageHost;
    if (!host) return;
    const fit = () => {
      const { width, height } = host.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setStageScale(Math.min(width / MAP_VIEWBOX_WIDTH, height / MAP_VIEWBOX_HEIGHT));
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    return () => observer.disconnect();
  }, [stageHost]);

  // Ensure all nodes in this borrower's graph are marked revealed in gameState
  useEffect(() => {
    const allIds = borrower.mapNodes.map((n) => n.id);
    const missing = allIds.filter((id) => !borrowerState.revealedMapNodeIds.includes(id));
    if (missing.length > 0) {
      onRevealNodeIds(missing);
    }
  }, [borrower.id, borrower.mapNodes, borrowerState.revealedMapNodeIds, onRevealNodeIds]);

  const handleOpenNodeCard = (nodeId: string) => {
    try {
      setNodeNoteText(
        sessionStorage.getItem(getNodeNoteKey(borrower.id, nodeId)) ?? ''
      );
    } catch {
      setNodeNoteText('');
    }
    setActiveCard({ type: 'node', id: nodeId });
  };

  const handleUpdateNodeNote = (val: string) => {
    const clamped = val.slice(0, 140);
    setNodeNoteText(clamped);
    if (activeCard?.type === 'node') {
      try {
        sessionStorage.setItem(getNodeNoteKey(borrower.id, activeCard.id), clamped);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const nodeMap = useMemo(() => {
    const m: Record<string, MapNode> = {};
    for (const n of borrower.mapNodes) {
      m[n.id] = n;
    }
    return m;
  }, [borrower.mapNodes]);

  const edgesGeometry = useMemo(
    () => computeBorrowerEdgesGeometry(borrower),
    [borrower]
  );

  /**
   * Computes chain step indices and exact millisecond delays for the intro animation:
   * - Node pop-in: 350ms (scale 0.9 -> 1 with opacity)
   * - Edge draw: 800ms per edge, starting after its source node has appeared
   * - Edge label fade-in: 250ms, starting when the edge is 60% drawn (+480ms)
   * - Pause before the next node in a chain: 300ms
   */
  const introSchedule = useMemo(() => {
    const nodeStep: Record<string, number> = {};
    for (const n of borrower.mapNodes) {
      // Base step by column, refined by topological dependencies
      nodeStep[n.id] = n.column;
    }

    // Refine steps so every target node appears at least 1 step after its source node
    for (let pass = 0; pass < 6; pass++) {
      for (const e of borrower.mapEdges) {
        const uStep = nodeStep[e.fromNodeId] ?? 0;
        const vStep = nodeStep[e.toNodeId] ?? 0;
        if (vStep <= uStep) {
          nodeStep[e.toNodeId] = uStep + 1;
        }
      }
    }

    // Normalize minimum step to 0
    const minStep = Math.min(...Object.values(nodeStep), 0);
    for (const id of Object.keys(nodeStep)) {
      nodeStep[id] -= minStep;
    }

    const nodeDelayMs: Record<string, number> = {};
    const edgeDrawDelayMs: Record<string, number> = {};
    const edgeLabelDelayMs: Record<string, number> = {};
    let maxEndMs = 0;

    for (const n of borrower.mapNodes) {
      const s = nodeStep[n.id] ?? 0;
      const delay = s * STEP_CYCLE_MS;
      nodeDelayMs[n.id] = delay;
      maxEndMs = Math.max(maxEndMs, delay + NODE_POP_DURATION_MS);
    }

    for (const e of borrower.mapEdges) {
      const srcStep = nodeStep[e.fromNodeId] ?? 0;
      const drawStart = srcStep * STEP_CYCLE_MS + NODE_POP_DURATION_MS;
      const labelStart = drawStart + EDGE_DRAW_DURATION_MS * EDGE_LABEL_START_RATIO; // +480ms
      edgeDrawDelayMs[e.id] = drawStart;
      edgeLabelDelayMs[e.id] = labelStart;
      maxEndMs = Math.max(maxEndMs, drawStart + EDGE_DRAW_DURATION_MS);
    }

    return {
      nodeDelayMs,
      edgeDrawDelayMs,
      edgeLabelDelayMs,
      totalDurationMs: maxEndMs + 150,
    };
  }, [borrower.mapNodes, borrower.mapEdges]);

  const finishIntro = useCallback(() => {
    setIntroPlaying(false);
    try {
      sessionStorage.setItem(getIntroSeenKey(borrower.id), 'true');
    } catch {
      // Ignore storage errors
    }
  }, [borrower.id]);

  // Auto-complete intro once the chain sequence finishes
  useEffect(() => {
    if (!introPlaying) return;
    const timer = window.setTimeout(() => {
      finishIntro();
    }, introSchedule.totalDurationMs);
    return () => window.clearTimeout(timer);
  }, [introPlaying, introSchedule.totalDurationMs, finishIntro]);

  // Visible edges under the active bottom-left Legend filter
  const visibleEdges = useMemo(() => {
    if (statusFilter === 'All') return borrower.mapEdges;
    return borrower.mapEdges.filter((e) => e.verificationStatus === statusFilter);
  }, [borrower.mapEdges, statusFilter]);

  // Nodes connected to at least one visible edge (for dimming unconnected nodes when filtered)
  const nodesWithVisibleEdges = useMemo(() => {
    const s = new Set<string>();
    for (const e of visibleEdges) {
      s.add(e.fromNodeId);
      s.add(e.toNodeId);
    }
    return s;
  }, [visibleEdges]);

  // Hover on a node: that node and its directly connected nodes/edges stay bright, everything else dims to ~35%
  const hoveredNeighborhood = useMemo(() => {
    if (!hoveredNodeId) return null;
    const connectedNodes = new Set<string>([hoveredNodeId]);
    const connectedEdges = new Set<string>();

    for (const e of visibleEdges) {
      if (e.fromNodeId === hoveredNodeId || e.toNodeId === hoveredNodeId) {
        connectedEdges.add(e.id);
        connectedNodes.add(e.fromNodeId);
        connectedNodes.add(e.toNodeId);
      }
    }
    return { connectedNodes, connectedEdges };
  }, [hoveredNodeId, visibleEdges]);

  // Determine which documents mention a given node (for Node Card "Mentioned in:")
  const getDocumentsMentioningNode = useCallback(
    (node: MapNode): BorrowerDocument[] => {
      const matchedDocIds = new Set<string>();

      // 1. Any document that is the source of an edge incident to this node
      for (const edge of borrower.mapEdges) {
        if (edge.fromNodeId === node.id || edge.toNodeId === node.id) {
          matchedDocIds.add(edge.sourceDocId);
        }
      }

      // 2. Any document whose text or fields mention the node's name, shortId, or aliases
      const terms = [node.name, node.shortId, ...node.aliases]
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 3);

      for (const doc of borrower.documents) {
        const haystack = [
          doc.title,
          doc.issuer,
          doc.introText,
          doc.referenceNumber,
          ...doc.fields.map((f) => `${f.label} ${f.value} ${f.refCode ?? ''}`),
        ]
          .join(' ')
          .toLowerCase();

        if (terms.some((term) => haystack.includes(term))) {
          matchedDocIds.add(doc.id);
        }
      }

      return borrower.documents.filter((doc) => matchedDocIds.has(doc.id));
    },
    [borrower.mapEdges, borrower.documents]
  );

  // Keyboard listener: Escape closes any open detail card (no zoom/pan shortcuts)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeCard) {
        setActiveCard(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCard]);

  // Check if a PAYS edge should animate its 1.5s coin dot + faint footprints
  const isPaysEdgeCoinActive = (edge: MapEdge): boolean => {
    if (edge.verb !== 'PAYS →') return false;
    if (hoveredEdgeId === edge.id) return true;
    if (activeCard?.type === 'edge' && activeCard.id === edge.id) return true;
    if (hoveredNodeId === edge.fromNodeId || hoveredNodeId === edge.toNodeId) return true;
    if (
      activeCard?.type === 'node' &&
      (activeCard.id === edge.fromNodeId || activeCard.id === edge.toNodeId)
    ) {
      return true;
    }
    return false;
  };

  // Compute anchored card position in percentage of the map canvas, clamped to stay fully visible
  const getAnchoredCardStyle = (anchorPoint: Point2D, cardWidth = 340, cardHeight = 270): React.CSSProperties => {
    const xPct = (anchorPoint.x / MAP_VIEWBOX_WIDTH) * 100;
    const yPct = (anchorPoint.y / MAP_VIEWBOX_HEIGHT) * 100;

    // Place card to the right of nodes in columns 0..2, and to the left of nodes in columns 3..4
    const placeLeft = xPct > 62;
    const placeAbove = yPct > 58;

    return {
      left: `${Math.max(4, Math.min(96, xPct))}%`,
      top: `${Math.max(8, Math.min(92, yPct))}%`,
      width: `${cardWidth}px`,
      maxHeight: `${cardHeight + 80}px`,
      transform: `translate(${placeLeft ? 'calc(-100% - 22px)' : '22px'}, ${
        placeAbove ? 'calc(-100% - 14px)' : '-20%'
      })`,
    };
  };

  const selectedNode =
    activeCard?.type === 'node' ? nodeMap[activeCard.id] ?? null : null;
  const selectedEdge =
    activeCard?.type === 'edge'
      ? borrower.mapEdges.find((e) => e.id === activeCard.id) ?? null
      : null;

  const mentionedDocsForSelectedNode = useMemo(
    () => (selectedNode ? getDocumentsMentioningNode(selectedNode) : []),
    [selectedNode, getDocumentsMentioningNode]
  );

  const areAllMentionedDocsPinned =
    mentionedDocsForSelectedNode.length > 0 &&
    mentionedDocsForSelectedNode.every((d) =>
      borrowerState.pinnedDocIds.includes(d.id)
    );

  const handleTogglePinAllMentionedDocs = () => {
    if (mentionedDocsForSelectedNode.length === 0) return;
    if (soundEnabled) playDocumentMove();
    if (areAllMentionedDocsPinned) {
      // Unpin all mentioned docs
      for (const doc of mentionedDocsForSelectedNode) {
        if (borrowerState.pinnedDocIds.includes(doc.id)) {
          onTogglePinDoc(doc.id);
        }
      }
    } else {
      // Pin any unpinned mentioned docs
      for (const doc of mentionedDocsForSelectedNode) {
        if (!borrowerState.pinnedDocIds.includes(doc.id)) {
          onTogglePinDoc(doc.id);
        }
      }
    }
  };

  const handleLegendClick = (status: EdgeVerificationStatus) => {
    setStatusFilter((prev) => (prev === status ? 'All' : status));
  };

  return (
    <div className="h-full min-h-0 w-full overflow-hidden flex flex-col p-3 select-none font-sans-clean">
      {/* Scoped Keyframes for Exact Chain Timings, 1.5s Coin Travel & Step-In/400ms Fade-Out Footprints */}
      <style>{`
        @keyframes mapChainNodePop {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.9);
          }
          100% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
          }
        }

        @keyframes mapChainEdgeDraw {
          0% {
            stroke-dashoffset: 1000;
            opacity: 0.25;
          }
          15% {
            opacity: 1;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }

        @keyframes mapChainFadeIn {
          0% {
            opacity: 0;
          }
          100% {
            opacity: 1;
          }
        }

        @keyframes mapPaysCoinLoopStraight {
          0% {
            transform: translate3d(0px, 0px, 0);
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          100% {
            transform: translate3d(var(--coin-dx, 100px), var(--coin-dy, 0px), 0);
            opacity: 0;
          }
        }

        @keyframes mapPaysCoinLoopPath {
          0% {
            offset-distance: 6%;
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          100% {
            offset-distance: 94%;
            opacity: 0;
          }
        }

        /* Footprints step in to ~45% opacity in step with the 1.5s coin loop, then fade out over ~400ms (27% of 1500ms) */
        @keyframes mapFootprintStep {
          0% {
            opacity: 0;
            transform: scale(0.85);
          }
          5% {
            opacity: 0.46;
            transform: scale(1);
          }
          10% {
            opacity: 0.44;
            transform: scale(1);
          }
          32% {
            opacity: 0;
            transform: scale(0.95);
          }
          100% {
            opacity: 0;
            transform: scale(0.95);
          }
        }

        .reduce-motion .map-intro-node,
        .reduce-motion .map-intro-edge,
        .reduce-motion .map-intro-label {
          animation: mapChainFadeIn 200ms ease-out both !important;
          stroke-dashoffset: 0 !important;
        }

        .reduce-motion .map-pays-coin-straight,
        .reduce-motion .map-pays-coin-curved,
        .reduce-motion .map-pays-footprint {
          animation: none !important;
          opacity: 0 !important;
        }

        @media (prefers-reduced-motion: reduce) {
          .map-intro-node,
          .map-intro-edge,
          .map-intro-label {
            animation: mapChainFadeIn 200ms ease-out both !important;
            stroke-dashoffset: 0 !important;
          }

          .map-pays-coin-straight,
          .map-pays-coin-curved,
          .map-pays-footprint {
            animation: none !important;
            opacity: 0 !important;
          }
        }
      `}</style>

      {/* FULL-SPACE FIXED MARAUDER'S MAP CANVAS (Fits 1366x768 without zoom/pan or scroll) */}
      <div
        ref={containerRef}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (
            target === containerRef.current ||
            target.dataset.mapBg === 'true'
          ) {
            setActiveCard(null);
          }
        }}
        className="flex-1 w-full h-full rounded-md map-parchment-board border-2 border-[#7A5824] relative overflow-hidden"
      >
        {/* TOP-LEFT OVERLAY: Skip Intro button when intro sequence is playing */}
        {introPlaying && (
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={finishIntro}
              className="px-3.5 h-10 rounded-md bg-[#2A1D17] hover:bg-[#3A2A22] text-[#F3EEE2] border border-[#D9B45F] shadow-md text-[15px] font-semibold flex items-center gap-1.5 cursor-pointer transition-opacity duration-150"
              title="Skip map intro animation"
            >
              <SkipForward className="w-4 h-4 text-[#D9B45F]" />
              <span>Skip</span>
            </button>
          </div>
        )}

        {/* DECORATIVE INK-STYLE COMPASS IN TOP-RIGHT CORNER (Non-interactive) */}
        <div
          aria-hidden="true"
          className="absolute top-3.5 right-4 z-10 pointer-events-none opacity-45"
        >
          <svg width="68" height="68" viewBox="-38 -38 76 76">
            <circle cx="0" cy="0" r="28" fill="none" stroke="#594133" strokeWidth="1.2" />
            <circle
              cx="0"
              cy="0"
              r="22"
              fill="none"
              stroke="#7A5824"
              strokeWidth="0.8"
              strokeDasharray="2,3"
            />
            <path
              d="M0,-30 L4.5,-6 L30,0 L4.5,6 L0,30 L-4.5,6 L-30,0 L-4.5,-6 Z"
              fill="#594133"
              fillOpacity="0.65"
              stroke="#1B1612"
              strokeWidth="0.8"
            />
            <circle cx="0" cy="0" r="2.5" fill="#1B1612" />
            <text
              x="0"
              y="-31"
              textAnchor="middle"
              fontSize="9"
              fontFamily="'Cinzel', Georgia, serif"
              fontWeight="bold"
              fill="#1B1612"
            >
              N
            </text>
          </svg>
        </div>

        {/* FIXED MAP STAGE (1320x640, uniformly scaled to the available space) */}
        <div
          ref={setStageHost}
          data-map-bg="true"
          className="w-full h-full relative overflow-hidden"
        >
        <div
          data-map-bg="true"
          data-map-stage="true"
          className="absolute left-1/2 top-1/2"
          style={{
            width: `${MAP_VIEWBOX_WIDTH}px`,
            height: `${MAP_VIEWBOX_HEIGHT}px`,
            transform: `translate(-50%, -50%) scale(${stageScale})`,
            transformOrigin: 'center center',
          }}
        >
          {/* SVG GRAPH LAYER: Edges, Footprints, Coin Dots, and Edge Signboard Labels */}
          <svg
            data-map-bg="true"
            viewBox={`0 0 ${MAP_VIEWBOX_WIDTH} ${MAP_VIEWBOX_HEIGHT}`}
            width={MAP_VIEWBOX_WIDTH}
            height={MAP_VIEWBOX_HEIGHT}
            className="absolute inset-0 pointer-events-auto"
          >
            <defs>
              <marker
                id="rail-pays-arrow"
                markerWidth="11"
                markerHeight="11"
                refX="8.8"
                refY="5.5"
                orient="auto"
              >
                <path
                  d="M0.5,1.2 L9.5,5.5 L0.5,9.8 L2.6,5.5 Z"
                  fill="#1B1612"
                  stroke="#B08D4A"
                  strokeWidth="0.7"
                />
              </marker>
            </defs>

            {/* Subtle Inner Parchment Border */}
            <rect
              data-map-bg="true"
              x="8"
              y="8"
              width={MAP_VIEWBOX_WIDTH - 16}
              height={MAP_VIEWBOX_HEIGHT - 16}
              rx="6"
              fill="transparent"
              stroke="#7A5824"
              strokeOpacity="0.28"
              strokeWidth="1.2"
            />

            {/* PASS 1: EDGES (With 800ms stroke-dashoffset intro draw and 35% hover dimming) */}
            {visibleEdges.map((edge) => {
              const fromNode = nodeMap[edge.fromNodeId];
              const toNode = nodeMap[edge.toNodeId];
              const geom = edgesGeometry[edge.id];
              if (!fromNode || !toNode || !geom) return null;

              const isEdgeSelected =
                activeCard?.type === 'edge' && activeCard.id === edge.id;
              const isEdgeHovered = hoveredEdgeId === edge.id;
              const isPays = edge.verb === 'PAYS →';
              const isPaysActive = isPaysEdgeCoinActive(edge);

              // Hover on a node dims unconnected edges to 35% opacity (150ms)
              const isDimmedByHover =
                hoveredNeighborhood !== null &&
                !hoveredNeighborhood.connectedEdges.has(edge.id);

              const drawDelay = introSchedule.edgeDrawDelayMs[edge.id] ?? 0;

              return (
                <g
                  key={`edge-${edge.id}`}
                  style={{ opacity: isDimmedByHover ? 0.35 : 1 }}
                  className="transition-opacity duration-150"
                >
                  {/* Animated Ink Draw Wrapper */}
                  <g
                    className={introPlaying ? 'map-intro-edge' : undefined}
                    style={
                      introPlaying
                        ? {
                            strokeDasharray: 1000,
                            strokeDashoffset: 1000,
                            animation: `mapChainEdgeDraw ${EDGE_DRAW_DURATION_MS}ms ease-out ${drawDelay}ms forwards`,
                          }
                        : undefined
                    }
                  >
                    {/* Wide transparent hit target for clicking/hovering the edge */}
                    <path
                      d={geom.svgPath}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={22}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (soundEnabled) playDocumentMove();
                        setActiveCard({ type: 'edge', id: edge.id });
                      }}
                    />

                    {/* Subtle Gold Highlight Halo when Edge is Selected, Hovered, or Active (200ms fade for reduced-motion) */}
                    <path
                      d={geom.svgPath}
                      fill="none"
                      stroke="#D9B45F"
                      strokeOpacity={
                        isEdgeSelected
                          ? 0.65
                          : isEdgeHovered || isPaysActive
                            ? 0.38
                            : 0
                      }
                      strokeWidth={edge.verificationStatus === 'Conflicting' ? 16 : 11}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none transition-opacity duration-200"
                    />

                    {/* Draw animated ink guide path during intro so stroke-dashoffset reveals smoothly */}
                    {introPlaying ? (
                      <path
                        d={geom.svgPath}
                        pathLength={1000}
                        fill="none"
                        stroke="#1B1612"
                        strokeWidth={3.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{
                          strokeDasharray: 1000,
                          strokeDashoffset: 1000,
                          animation: `mapChainEdgeDraw ${EDGE_DRAW_DURATION_MS}ms ease-out ${drawDelay}ms forwards`,
                        }}
                      />
                    ) : null}

                    {/* Full Status Track (Verified double, Unverified dashed, Conflicting triple) */}
                    <g
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (soundEnabled) playDocumentMove();
                        setActiveCard({ type: 'edge', id: edge.id });
                      }}
                      className="cursor-pointer"
                      style={
                        introPlaying
                          ? {
                              opacity: 0,
                              animation: `mapChainFadeIn 200ms ease-out ${
                                drawDelay + EDGE_DRAW_DURATION_MS * 0.45
                              }ms forwards`,
                            }
                          : undefined
                      }
                    >
                      {renderEdgeTrackByStatus(
                        geom.points,
                        edge.verificationStatus,
                        isPays
                      )}
                    </g>
                  </g>
                </g>
              );
            })}

            {/* PASS 2: PAYS COIN DOT & FAINT FOOTPRINTS (1.5s loop ONLY while hovered or selected) */}
            {visibleEdges.map((edge) => {
              if (!isPaysEdgeCoinActive(edge)) return null;
              const geom = edgesGeometry[edge.id];
              if (!geom) return null;

              const footprints = computeRouteFootprints(
                geom.points,
                geom.pillAndSealBox,
                24
              );
              const isStraight = geom.points.length === 2;
              const dx = geom.cartTargetPoint.x - geom.cartRestPoint.x;
              const dy = geom.cartTargetPoint.y - geom.cartRestPoint.y;

              return (
                <g key={`pays-active-${edge.id}`} className="pointer-events-none">
                  {/* Faint alternating footprints along the Pays route in step with the coin, fading out in ~400ms */}
                  {footprints.map((fp) => (
                    <g
                      key={fp.stepIdx}
                      transform={`translate(${fp.x}, ${fp.y}) rotate(${fp.angleDeg})`}
                    >
                      <g
                        className="map-pays-footprint"
                        style={{
                          opacity: 0,
                          animation: `mapFootprintStep 1500ms ease-out ${fp.delayMs}ms infinite`,
                        }}
                      >
                        <ellipse cx="0" cy="0" rx="2.6" ry="1.35" fill="#594133" />
                        <circle cx="-3.2" cy="0" r="0.95" fill="#7A5824" />
                      </g>
                    </g>
                  ))}

                  {/* Traveling Gold Coin Dot (1 loop in 1.5s) */}
                  {isStraight ? (
                    <g
                      transform={`translate(${geom.cartRestPoint.x}, ${geom.cartRestPoint.y})`}
                    >
                      <g
                        className="map-pays-coin-straight"
                        style={
                          {
                            '--coin-dx': `${Math.round(dx)}px`,
                            '--coin-dy': `${Math.round(dy)}px`,
                            animation: 'mapPaysCoinLoopStraight 1500ms linear infinite',
                          } as React.CSSProperties
                        }
                      >
                        <circle
                          cx="0"
                          cy="0"
                          r="5.5"
                          fill="#D9B45F"
                          stroke="#1B1612"
                          strokeWidth="1.3"
                        />
                        <circle cx="-1.5" cy="-1.5" r="1.6" fill="#F3EEE2" />
                      </g>
                    </g>
                  ) : (
                    <circle
                      r="5.5"
                      fill="#D9B45F"
                      stroke="#1B1612"
                      strokeWidth="1.3"
                      className="map-pays-coin-curved"
                      style={
                        {
                          offsetPath: `path('${geom.svgPath}')`,
                          animation: 'mapPaysCoinLoopPath 1500ms linear infinite',
                        } as React.CSSProperties
                      }
                    />
                  )}
                </g>
              );
            })}

            {/* PASS 3: EDGE LABELS (250ms fade-in starting when edge is 60% drawn; 16px text) */}
            {visibleEdges.map((edge) => {
              const fromNode = nodeMap[edge.fromNodeId];
              const toNode = nodeMap[edge.toNodeId];
              const geom = edgesGeometry[edge.id];
              if (!fromNode || !toNode || !geom) return null;

              const isEdgeSelected =
                activeCard?.type === 'edge' && activeCard.id === edge.id;
              const isEdgeHovered = hoveredEdgeId === edge.id;
              const isDimmedByHover =
                hoveredNeighborhood !== null &&
                !hoveredNeighborhood.connectedEdges.has(edge.id);

              const labelDelay = introSchedule.edgeLabelDelayMs[edge.id] ?? 0;
              const accessibleLabel = `${fromNode.name} ${geom.pillText} ${toNode.name} (${edge.verificationStatus})`;

              return (
                <g
                  key={`label-${edge.id}`}
                  transform={`translate(${geom.pillCenter.x}, ${geom.pillCenter.y})`}
                  tabIndex={0}
                  role="button"
                  aria-label={accessibleLabel}
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() => setHoveredEdgeId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (soundEnabled) playDocumentMove();
                    setActiveCard({ type: 'edge', id: edge.id });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      if (soundEnabled) playDocumentMove();
                      setActiveCard({ type: 'edge', id: edge.id });
                    }
                  }}
                  style={{ opacity: isDimmedByHover ? 0.35 : 1 }}
                  className="cursor-pointer focus:outline-none transition-opacity duration-150"
                >
                  <g
                    className={introPlaying ? 'map-intro-label' : undefined}
                    style={
                      introPlaying
                        ? {
                            opacity: 0,
                            animation: `mapChainFadeIn ${EDGE_LABEL_FADE_DURATION_MS}ms ease-out ${labelDelay}ms forwards`,
                          }
                        : undefined
                    }
                  >
                    <rect
                      x={-geom.pillWidth / 2}
                      y={-SIGNBOARD_HEIGHT / 2}
                      width={geom.pillWidth}
                      height={SIGNBOARD_HEIGHT}
                      rx={5}
                      fill={isEdgeSelected ? '#2A1D17' : '#F3EEE2'}
                      stroke={
                        isEdgeSelected
                          ? '#D9B45F'
                          : isEdgeHovered
                            ? '#1B1612'
                            : '#7A5824'
                      }
                      strokeWidth={isEdgeSelected ? 2 : 1.5}
                    />
                    <text
                      x={0}
                      y={5.2}
                      textAnchor="middle"
                      fill={isEdgeSelected ? '#F3EEE2' : '#1B1612'}
                      fontSize={SIGNBOARD_FONT_SIZE}
                      fontWeight="600"
                      fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                    >
                      {geom.pillText}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* HTML LAYER: LARGER SHAPE-CODED NODES (Full 2-Line Name, 16px Min, 350ms Pop-In) */}
          {borrower.mapNodes.map((node) => {
            const center = getNodeCenter(node);
            const leftPct = (center.x / MAP_VIEWBOX_WIDTH) * 100;
            const topPct = (center.y / MAP_VIEWBOX_HEIGHT) * 100;
            const shapeType = getNodeShapeType(node);
            const isNodeSelected =
              activeCard?.type === 'node' && activeCard.id === node.id;

            // Dimming rules:
            // 1. If a status filter is active and this node has no visible edges -> 0.35
            // 2. If hovering a node and this node is not in its direct neighborhood -> 0.35
            const isDimmedByFilter =
              statusFilter !== 'All' && !nodesWithVisibleEdges.has(node.id);
            const isDimmedByHover =
              hoveredNeighborhood !== null &&
              !hoveredNeighborhood.connectedNodes.has(node.id);
            const isDimmed = isDimmedByFilter || isDimmedByHover;

            const nodeDelay = introSchedule.nodeDelayMs[node.id] ?? 0;

            // Distinct shape & palette styling by type (Person = round, Company = rectangle, Account = vault, Document = parchment)
            let shapeClasses = '';
            if (shapeType === 'person') {
              shapeClasses =
                'rounded-full bg-[#2A1D17] text-[#F3EEE2] border-2 border-[#B08D4A] px-4 py-2';
            } else if (shapeType === 'account') {
              shapeClasses =
                'rounded-lg bg-[#1E1411] text-[#F3EEE2] border-2 border-[#D9B45F] px-3 py-2 shadow-inner';
            } else if (shapeType === 'record') {
              shapeClasses =
                'rounded-xs bg-[#F3EEE2] text-[#1B1612] border-2 border-[#7A5824] px-3 py-2';
            } else {
              // Company = rectangle
              shapeClasses =
                'rounded-md bg-[#2A1D17] text-[#F3EEE2] border-2 border-[#B08D4A] px-3 py-2';
            }

            return (
              <div
                key={node.id}
                tabIndex={0}
                role="button"
                aria-label={`${node.name} (${getNodeTypeLabel(shapeType)})`}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (soundEnabled) playDocumentMove();
                  handleOpenNodeCard(node.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    if (soundEnabled) playDocumentMove();
                    handleOpenNodeCard(node.id);
                  }
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${TOKEN_WIDTH}px`,
                  minHeight: `${TOKEN_HEIGHT}px`,
                  transform: 'translate(-50%, -50%)',
                  opacity: isDimmed ? 0.35 : 1,
                  ...(introPlaying
                    ? {
                        opacity: 0,
                        animation: `mapChainNodePop ${NODE_POP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1) ${nodeDelay}ms forwards`,
                      }
                    : {}),
                }}
                className={`absolute ${
                  introPlaying ? 'map-intro-node' : ''
                } ${shapeClasses} shadow-md flex flex-col items-center justify-center gap-1 cursor-pointer transition-opacity duration-150 focus:outline-none focus:ring-2 focus:ring-[#D9B45F] ${
                  isNodeSelected ? 'ring-2 ring-[#D9B45F] border-[#D9B45F]' : ''
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 w-full">
                  <NodeEntityIcon shapeType={shapeType} />
                  <span
                    className={`text-[16px] leading-[1.18] font-semibold text-center break-words ${
                      shapeType === 'record' ? 'text-[#1B1612]' : 'text-[#F3EEE2]'
                    }`}
                  >
                    {node.name}
                  </span>
                </div>
              </div>
            );
          })}

          {/* ANCHORED NODE DETAIL CARD (Requirement 3a: Name, Type, Mentioned in, Pin to Evidence Tray, Team Notes) */}
          {selectedNode && (
            <div
              ref={cardRef}
              onClick={(e) => e.stopPropagation()}
              style={getAnchoredCardStyle(getNodeCenter(selectedNode), 350, 310)}
              className="absolute z-30 rounded-md bg-[#F3EEE2] text-[#1B1612] border-2 border-[#7A5824] shadow-2xl p-4 flex flex-col gap-3 overflow-y-auto cursor-default"
              role="dialog"
              aria-label={`${selectedNode.name} details`}
            >
              {/* Header: Name + Type + Close X */}
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#7A5824]/30">
                <div>
                  <h3 className="font-display text-[17px] font-bold text-[#1B1612] leading-snug">
                    {selectedNode.name}
                  </h3>
                  <div className="text-[16px] text-[#594133] font-medium mt-0.5">
                    {getNodeTypeLabel(getNodeShapeType(selectedNode))} ·{' '}
                    <span className="font-mono text-[14px]">{selectedNode.shortId}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCard(null)}
                  aria-label="Close card"
                  className="p-1 rounded hover:bg-[#DFCFAA] text-[#594133] hover:text-[#1B1612] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Mentioned in: clickable document links */}
              <div>
                <div className="text-[16px] font-semibold text-[#433528] mb-1.5">
                  Mentioned in:
                </div>
                <ul className="space-y-1.5">
                  {mentionedDocsForSelectedNode.map((doc) => {
                    const isDocPinned = borrowerState.pinnedDocIds.includes(doc.id);
                    return (
                      <li
                        key={doc.id}
                        className="flex items-center justify-between gap-2 rounded bg-[#EADFC4] border border-[#7A5824]/35 px-2.5 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (soundEnabled) playDocumentMove();
                            onOpenDossierDocument(doc.tab);
                          }}
                          className="text-left text-[16px] text-[#1B1612] hover:text-[#7A5824] hover:underline flex items-center gap-1.5 cursor-pointer min-w-0"
                          title={`Open ${doc.tab} in Dossier`}
                        >
                          <FileText className="w-4 h-4 text-[#7A5824] shrink-0" />
                          <span className="truncate">{doc.tab}</span>
                          <span className="font-mono text-[13px] text-[#594133] shrink-0">
                            ({doc.referenceNumber})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (soundEnabled) playDocumentMove();
                            onTogglePinDoc(doc.id);
                          }}
                          title={
                            isDocPinned
                              ? 'Pinned in Evidence Tray (click to unpin)'
                              : 'Pin this document to Evidence Tray'
                          }
                          aria-label={`Pin ${doc.tab} to Evidence Tray`}
                          className={`p-1 rounded border cursor-pointer shrink-0 ${
                            isDocPinned
                              ? 'bg-[#D4C19B] border-[#7A5824] text-[#7A5824]'
                              : 'bg-[#F3EEE2] hover:bg-[#DFCFAA] border-[#7A5824]/40 text-[#594133]'
                          }`}
                        >
                          <Pin
                            className={`w-3.5 h-3.5 ${
                              isDocPinned ? 'fill-current' : ''
                            }`}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Pin to Evidence Tray Button */}
              <button
                type="button"
                onClick={handleTogglePinAllMentionedDocs}
                className={`w-full py-2 px-3 rounded border text-[16px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-opacity duration-150 ${
                  areAllMentionedDocsPinned
                    ? 'bg-[#D4C19B] border-[#7A5824] text-[#1B1612] font-semibold'
                    : 'bg-[#EADFC4] hover:bg-[#DFCFAA] border-[#7A5824]/60 text-[#1B1612]'
                }`}
              >
                <Pin
                  className={`w-4 h-4 text-[#7A5824] ${
                    areAllMentionedDocsPinned ? 'fill-current' : ''
                  }`}
                />
                <span>
                  {areAllMentionedDocsPinned
                    ? 'Pinned to Evidence Tray'
                    : 'Pin to Evidence Tray'}
                </span>
              </button>

              {/* Team-Notes Box (max 140 chars, saved per borrower and node in sessionStorage) */}
              <div className="pt-1 border-t border-[#7A5824]/25">
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor={`node-note-${selectedNode.id}`}
                    className="text-[14px] font-semibold text-[#433528]"
                  >
                    Team notes
                  </label>
                  <span className="font-mono text-[12px] text-[#594133]">
                    {nodeNoteText.length}/140
                  </span>
                </div>
                <textarea
                  id={`node-note-${selectedNode.id}`}
                  rows={2}
                  maxLength={140}
                  value={nodeNoteText}
                  onChange={(e) => handleUpdateNodeNote(e.target.value)}
                  placeholder="Add note for your team..."
                  className="w-full rounded bg-[#F8F4EA] border border-[#7A5824]/50 px-2.5 py-1.5 text-[16px] text-[#1B1612] placeholder-[#594133]/60 focus:outline-none focus:ring-2 focus:ring-[#7A5824] resize-none"
                />
              </div>
            </div>
          )}

          {/* ANCHORED EDGE DETAIL CARD (Relation + Source Document & Ref only; no status row) */}
          {selectedEdge && edgesGeometry[selectedEdge.id] && (
            <div
              ref={cardRef}
              onClick={(e) => e.stopPropagation()}
              style={getAnchoredCardStyle(
                edgesGeometry[selectedEdge.id].pillCenter,
                340,
                160
              )}
              className="absolute z-30 rounded-md bg-[#F3EEE2] text-[#1B1612] border-2 border-[#7A5824] shadow-2xl p-4 flex flex-col gap-3 cursor-default"
              role="dialog"
              aria-label="Connection details"
            >
              {/* Header: Relation + Close X */}
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#7A5824]/30">
                <div>
                  <div className="font-display text-[17px] font-bold text-[#1B1612]">
                    {getEdgePillText(selectedEdge)}
                  </div>
                  <div className="text-[16px] text-[#433528] mt-0.5">
                    {nodeMap[selectedEdge.fromNodeId]?.name} →{' '}
                    {nodeMap[selectedEdge.toNodeId]?.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCard(null)}
                  aria-label="Close card"
                  className="p-1 rounded hover:bg-[#DFCFAA] text-[#594133] hover:text-[#1B1612] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Source Document and Ref (Ref opens document in Dossier) */}
              <div className="text-[16px] text-[#1B1612] flex flex-wrap items-baseline gap-1.5">
                <span className="font-medium">{selectedEdge.sourceTab},</span>
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onOpenDossierDocument(selectedEdge.sourceTab);
                  }}
                  className="font-mono text-[16px] text-[#7A5824] hover:text-[#1B1612] underline decoration-[#7A5824] underline-offset-2 cursor-pointer"
                  title={`Open ${selectedEdge.sourceTab} in Dossier`}
                >
                  Ref {selectedEdge.referenceNumber}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onTogglePinDoc(selectedEdge.sourceDocId);
                  }}
                  className="px-2 py-1.5 rounded border border-[#7A5824]/55 bg-[#EADFC4] hover:bg-[#DFCFAA] text-[14px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <Pin className="w-3.5 h-3.5" />
                  {borrowerState.pinnedDocIds.includes(selectedEdge.sourceDocId)
                    ? 'Pinned'
                    : 'Pin evidence'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onCiteDocInSlip(selectedEdge.sourceDocId);
                  }}
                  className="px-2 py-1.5 rounded border border-[#7A5824]/55 bg-[#EADFC4] hover:bg-[#DFCFAA] text-[14px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  {borrowerState.citedDocs[selectedEdge.sourceDocId]
                    ? 'Cited in slip'
                    : 'Cite in slip'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (soundEnabled) playDocumentMove();
                  onOpenDecisionSlip();
                }}
                className="w-full px-3 py-1.5 rounded bg-[#1E1411] hover:bg-[#2A1D17] border border-[#B08D4A] text-[#F3EEE2] text-[14px] font-semibold flex items-center justify-center gap-1.5"
              >
                Proceed to Decision Slip
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
        </div>

        {/* BOTTOM-LEFT CLICKABLE TRACK LEGEND FILTER (Larger & Clearer; Requirement 3e) */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute left-3 bottom-3 z-20 rounded-md bg-[#F3EEE2]/95 border-2 border-[#7A5824] shadow-lg px-3.5 py-2 flex items-center gap-3 text-[#1B1612] pointer-events-auto"
        >
          <span className="font-serif-cinzel text-[13px] uppercase tracking-wider font-bold text-[#594133] mr-1">
            Track Legend
          </span>

          {(['Verified', 'Unverified', 'Conflicting'] as EdgeVerificationStatus[]).map(
            (status) => {
              const isActive = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => handleLegendClick(status)}
                  aria-pressed={isActive}
                  title={`Filter by ${status} connections (click again to show all)`}
                  className={`px-3 py-1.5 rounded flex items-center gap-2.5 border transition-opacity duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-[#D4C19B] border-[#1B1612] ring-1 ring-[#1B1612]'
                      : 'bg-[#EADFC4]/80 hover:bg-[#DFCFAA] border-[#7A5824]/45'
                  }`}
                >
                  <TrackStatusSampleSvg status={status} width={64} />
                  <span className="text-[16px] font-semibold text-[#1B1612]">
                    {status}
                  </span>
                </button>
              );
            }
          )}

          {statusFilter !== 'All' && (
            <button
              type="button"
              onClick={() => setStatusFilter('All')}
              className="px-3 py-1.5 rounded bg-[#2A1D17] hover:bg-[#3A2A22] text-[#F3EEE2] border border-[#B08D4A] text-[15px] font-medium cursor-pointer transition-opacity duration-150"
            >
              Show all
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
