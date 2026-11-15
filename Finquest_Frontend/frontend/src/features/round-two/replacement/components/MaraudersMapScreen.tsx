import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Eye,
  Search,
  List,
  Network,
  FileText,
  Pin,
  CheckSquare,
  ExternalLink,
  ArrowRight,
  X,
  User,
  Building2,
  Landmark,
  ScrollText,
} from 'lucide-react';
import {
  BorrowerScenario,
  DossierTabName,
  MapColumnIndex,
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
  COLUMN_X_CENTERS,
  SIGNBOARD_WIDTH,
  SIGNBOARD_HEIGHT,
  Point2D,
  NodeShapeType,
  computeBorrowerEdgesGeometry,
  getNodeCenter,
  getNodeShapeType,
  getEdgePillText,
  buildRoundedOrthogonalPath,
  offsetOrthogonalPolyline,
  validateAllBorrowerMapsGeometry,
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

const COLUMNS: MapColumnIndex[] = [0, 1, 2, 3, 4];

const CONCISE_COLUMN_HEADERS: Record<MapColumnIndex, string> = {
  0: 'Borrower',
  1: 'Enterprise',
  2: 'Supplier',
  3: 'Account',
  4: 'Record',
};

let hasRunDevGeometryValidation = false;

/**
 * Generates perpendicular sleeper tick coordinates along an orthogonal polyline.
 * Every edge uses one consistent railway track style (two thin rails with faint sleepers).
 */
function computeRailSleepers(
  points: Point2D[],
  spacing = 11,
  halfLen = 3.0
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const sleepers: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 12) continue;

    const ux = dx / segLen;
    const uy = dy / segLen;
    const px = -uy;
    const py = ux;

    const startOffset = 9;
    const endOffset = segLen - 9;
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
 * Renders a single railway track (two thin parallel rails + faint sleepers) along `trackPoints`.
 */
function renderSingleRailwayTrack(
  trackPoints: Point2D[],
  options: {
    dashed: boolean;
    railGaugeHalf?: number;
    sleeperHalfLen?: number;
    cornerRadius?: number;
  }
) {
  const railGaugeHalf = options.railGaugeHalf ?? 1.55;
  const sleeperHalfLen = options.sleeperHalfLen ?? 2.9;
  const cornerRadius = options.cornerRadius ?? 9;

  const railLeftPts = offsetOrthogonalPolyline(trackPoints, -railGaugeHalf);
  const railRightPts = offsetOrthogonalPolyline(trackPoints, railGaugeHalf);
  const railLeftPath = buildRoundedOrthogonalPath(railLeftPts, cornerRadius);
  const railRightPath = buildRoundedOrthogonalPath(railRightPts, cornerRadius);
  const sleepers = computeRailSleepers(trackPoints, 11, sleeperHalfLen);

  return (
    <g>
      {/* Faint Wooden/Brass Sleepers */}
      {sleepers.map((s, idx) => (
        <line
          key={idx}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke="#594133"
          strokeOpacity="0.46"
          strokeWidth={1.15}
          strokeLinecap="round"
        />
      ))}

      {/* Two Thin Parallel Rails (Same thickness for all edges) */}
      <path
        d={railLeftPath}
        fill="none"
        stroke="#1B1612"
        strokeWidth={1.25}
        strokeDasharray={options.dashed ? '6, 4.5' : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={railRightPath}
        fill="none"
        stroke="#1B1612"
        strokeWidth={1.25}
        strokeDasharray={options.dashed ? '6, 4.5' : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * Renders the unified track representation for any edge status:
 * - Verified = solid railway track (two thin rails + faint sleepers)
 * - Unverified = dashed (broken) railway track (two dashed rails + faint sleepers)
 * - Conflicting = two separate railway tracks with a clear 6px gap between them
 */
function renderEdgeRailwayByStatus(
  points: Point2D[],
  status: EdgeVerificationStatus,
  isPays: boolean
) {
  const centerPath = buildRoundedOrthogonalPath(points, 9);

  if (status === 'Conflicting') {
    // Two separate tracks with a 6px clear gap between their inner rails:
    // Track A centered at -4.25px (rails at -5.5px and -3.0px)
    // Track B centered at +4.25px (rails at +3.0px and +5.5px)
    // Inner gap between -3.0px and +3.0px is exactly 6.0px!
    const trackAPoints = offsetOrthogonalPolyline(points, -4.25);
    const trackBPoints = offsetOrthogonalPolyline(points, 4.25);

    return (
      <g>
        {renderSingleRailwayTrack(trackAPoints, {
          dashed: false,
          railGaugeHalf: 1.25,
          sleeperHalfLen: 2.3,
          cornerRadius: 7,
        })}
        {renderSingleRailwayTrack(trackBPoints, {
          dashed: false,
          railGaugeHalf: 1.25,
          sleeperHalfLen: 2.3,
          cornerRadius: 7,
        })}
        {isPays && (
          <path
            d={centerPath}
            fill="none"
            stroke="transparent"
            strokeWidth={1.25}
            markerEnd="url(#rail-pays-arrow)"
          />
        )}
      </g>
    );
  }

  return (
    <g>
      {renderSingleRailwayTrack(points, {
        dashed: status === 'Unverified',
        railGaugeHalf: 1.55,
        sleeperHalfLen: 2.9,
        cornerRadius: 9,
      })}
      {isPays && (
        <path
          d={centerPath}
          fill="none"
          stroke="transparent"
          strokeWidth={1.25}
          markerEnd="url(#rail-pays-arrow)"
        />
      )}
    </g>
  );
}

/**
 * Small Station Type Icon for Node Tags (person, business, account, record).
 */
const StationNodeTypeIcon: React.FC<{ shapeType: NodeShapeType }> = ({ shapeType }) => {
  const iconProps = { className: 'w-3.5 h-3.5 text-[#D9B45F] shrink-0' };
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

/**
 * Large Legend Sample (58px wide) for Bottom-Left Track Legend and Inspector Status Badge.
 */
const TrackStatusSampleSvg: React.FC<{
  status: EdgeVerificationStatus;
  width?: number;
}> = ({ status, width = 58 }) => {
  const samplePts: Point2D[] = [
    { x: 4, y: 11 },
    { x: width - 4, y: 11 },
  ];
  return (
    <svg
      width={width}
      height={22}
      viewBox={`0 0 ${width} 22`}
      role="img"
      aria-label={`${status} track style`}
      className="shrink-0 overflow-visible"
    >
      {status === 'Conflicting' ? (
        <g>
          {renderSingleRailwayTrack(
            [
              { x: 4, y: 6.75 },
              { x: width - 4, y: 6.75 },
            ],
            { dashed: false, railGaugeHalf: 1.25, sleeperHalfLen: 2.2 }
          )}
          {renderSingleRailwayTrack(
            [
              { x: 4, y: 15.25 },
              { x: width - 4, y: 15.25 },
            ],
            { dashed: false, railGaugeHalf: 1.25, sleeperHalfLen: 2.2 }
          )}
        </g>
      ) : (
        renderSingleRailwayTrack(samplePts, {
          dashed: status === 'Unverified',
          railGaugeHalf: 1.55,
          sleeperHalfLen: 2.9,
        })
      )}
    </svg>
  );
};

export const MaraudersMapScreen: React.FC<MaraudersMapScreenProps> = ({
  borrower,
  borrowers,
  borrowerState,
  onRevealNodeIds,
  onOpenDossierDocument,
  onTogglePinDoc,
  onCiteDocInSlip,
  onOpenDecisionSlip,
  soundEnabled,
}) => {
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [focusedEdgeId, setFocusedEdgeId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [recentlyRevealedIds, setRecentlyRevealedIds] = useState<Set<string>>(new Set());

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const prevBorrowerIdRef = useRef<string>(borrower.id);

  // Run developer-only geometry validator once across all 6 borrowers
  useEffect(() => {
    if (!hasRunDevGeometryValidation) {
      hasRunDevGeometryValidation = true;
      validateAllBorrowerMapsGeometry(borrowers, true);
    }
  }, [borrowers]);

  // Reset inspector selection when switching borrowers
  useEffect(() => {
    if (prevBorrowerIdRef.current !== borrower.id) {
      prevBorrowerIdRef.current = borrower.id;
      setSelectedEdgeId(null);
      setHoveredEdgeId(null);
      setFocusedEdgeId(null);
      setRecentlyRevealedIds(new Set());
    }
  }, [borrower.id]);

  // Pause coin-dot animations when browser tab is hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const revealedSet = useMemo(
    () => new Set(borrowerState.revealedMapNodeIds),
    [borrowerState.revealedMapNodeIds]
  );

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

  // For each revealed node, compute which unrevealed neighbor nodes it directly connects to
  const unrevealedNeighborsByNode = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const node of borrower.mapNodes) {
      map[node.id] = [];
    }
    for (const edge of borrower.mapEdges) {
      if (revealedSet.has(edge.fromNodeId) && !revealedSet.has(edge.toNodeId)) {
        if (!map[edge.fromNodeId].includes(edge.toNodeId)) {
          map[edge.fromNodeId].push(edge.toNodeId);
        }
      }
      if (revealedSet.has(edge.toNodeId) && !revealedSet.has(edge.fromNodeId)) {
        if (!map[edge.toNodeId].includes(edge.fromNodeId)) {
          map[edge.toNodeId].push(edge.fromNodeId);
        }
      }
    }
    return map;
  }, [borrower.mapNodes, borrower.mapEdges, revealedSet]);

  const frontierUnrevealedNodes = useMemo(() => {
    const frontierSet = new Set<string>();
    for (const rId of borrowerState.revealedMapNodeIds) {
      const neighbors = unrevealedNeighborsByNode[rId] ?? [];
      for (const nId of neighbors) {
        frontierSet.add(nId);
      }
    }
    return frontierSet;
  }, [borrowerState.revealedMapNodeIds, unrevealedNeighborsByNode]);

  const allNodesRevealed = borrower.mapNodes.every((n) => revealedSet.has(n.id));

  const triggerRevealWithInkBlot = (nodeIdsToReveal: string[]) => {
    const newOnes = nodeIdsToReveal.filter((id) => !revealedSet.has(id));
    if (newOnes.length === 0) return;
    if (soundEnabled) playDocumentMove();
    setRecentlyRevealedIds((prev) => {
      const next = new Set(prev);
      for (const id of newOnes) next.add(id);
      return next;
    });
    onRevealNodeIds(newOnes);
  };

  const handleRevealNeighbors = (nodeId: string) => {
    const neighbors = unrevealedNeighborsByNode[nodeId] ?? [];
    if (neighbors.length === 0) return;
    triggerRevealWithInkBlot(neighbors);
  };

  const handleRevealAll = () => {
    triggerRevealWithInkBlot(borrower.mapNodes.map((n) => n.id));
  };

  // Search matches ONLY nodes and documents/edges that are ALREADY revealed
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const revealedNodeMatchesSearch = (node: MapNode): boolean => {
    if (!normalizedSearch) return false;
    if (!revealedSet.has(node.id)) return false;
    return (
      node.name.toLowerCase().includes(normalizedSearch) ||
      node.shortId.toLowerCase().includes(normalizedSearch) ||
      node.aliases.some((a) => a.toLowerCase().includes(normalizedSearch))
    );
  };

  const revealedEdgeMatchesSearch = (edge: MapEdge): boolean => {
    if (!normalizedSearch) return false;
    if (!revealedSet.has(edge.fromNodeId) || !revealedSet.has(edge.toNodeId)) return false;
    return (
      edge.sourceTab.toLowerCase().includes(normalizedSearch) ||
      edge.referenceNumber.toLowerCase().includes(normalizedSearch) ||
      edge.hoverSentence.toLowerCase().includes(normalizedSearch) ||
      getEdgePillText(edge).toLowerCase().includes(normalizedSearch)
    );
  };

  const selectedEdge = useMemo(
    () => borrower.mapEdges.find((e) => e.id === selectedEdgeId) ?? null,
    [borrower.mapEdges, selectedEdgeId]
  );

  const isSelectedDocPinned = selectedEdge
    ? borrowerState.pinnedDocIds.includes(selectedEdge.sourceDocId)
    : false;
  const isSelectedDocCited = selectedEdge
    ? Boolean(borrowerState.citedDocs[selectedEdge.sourceDocId]?.cited)
    : false;

  // Check if main-chain Owns edge (n1 -> n2) is currently revealed
  const isMainOwnsEdgeRevealed = useMemo(() => {
    const ownsEdge = borrower.mapEdges.find(
      (e) =>
        nodeMap[e.fromNodeId]?.column === 0 &&
        nodeMap[e.toNodeId]?.column === 1 &&
        nodeMap[e.toNodeId]?.row === 0
    );
    if (!ownsEdge) return false;
    return revealedSet.has(ownsEdge.fromNodeId) && revealedSet.has(ownsEdge.toNodeId);
  }, [borrower.mapEdges, nodeMap, revealedSet]);

  return (
    <div
      className={`h-[calc(100vh-56px)] w-full overflow-hidden flex flex-col px-3 py-2 select-none font-sans-clean ${
        isTabHidden ? 'map-idle-paused' : ''
      }`}
    >
      {/* MAIN WORKSPACE: Map Sheet (Left >= 78%) + Right Inspector (<= 22%) */}
      <div className="flex-1 flex gap-2.5 min-h-0 overflow-hidden">
        {/* LEFT: Bright Parchment Map Sheet (#EADFC4) or Accessible List View */}
        <div className="flex-1 min-w-0 rounded-md map-parchment-board border-2 border-[#7A5824] flex flex-col overflow-hidden relative">
          {/* Thin Top Column Header Strip + Compact Right Corner Utilities */}
          <div className="relative bg-[#DFCFAA]/90 border-b border-[#7A5824]/60 h-9 shrink-0 flex items-center">
            {viewMode === 'map' ? (
              <div className="w-full grid grid-cols-5 text-center">
                {COLUMNS.map((colIdx) => (
                  <div
                    key={colIdx}
                    className="font-serif-cinzel text-[11px] uppercase tracking-widest font-bold text-[#1B1612] border-r last:border-r-0 border-[#7A5824]/30 truncate px-1"
                  >
                    {CONCISE_COLUMN_HEADERS[colIdx]}
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-3 font-serif-cinzel text-xs uppercase tracking-widest font-bold text-[#1B1612]">
                Gringotts Underground Rail — Connection Ledger ({borrower.name})
              </div>
            )}

            {/* Compact Right-Side Controls inside the Top Strip: Search Icon, Reveal All, Map/List Icons */}
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 z-20">
              {searchOpen ? (
                <div className="flex items-center bg-[#F3EEE2] border border-[#7A5824] rounded px-1.5 py-0.5 shadow-xs">
                  <Search className="w-3.5 h-3.5 text-[#7A5824] shrink-0 mr-1" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find revealed..."
                    aria-label="Search revealed nodes and documents"
                    className="w-28 text-xs text-[#1B1612] placeholder-[#594133]/60 bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    title="Close search"
                    aria-label="Close search"
                    className="text-[#594133] hover:text-[#1B1612] ml-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  title="Search revealed entities or documents"
                  aria-label="Search revealed entities or documents"
                  className="p-1.5 rounded bg-[#2A1D17] hover:bg-[#3A2A22] text-[#F3EEE2] border border-[#B08D4A] cursor-pointer shadow-xs"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              )}

              {!allNodesRevealed && (
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="px-2 py-1 rounded bg-[#2A1D17] hover:bg-[#3A2A22] text-[#F3EEE2] border border-[#B08D4A] font-serif-cinzel text-[11px] uppercase tracking-wider font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                  title="Reveal all nodes on this borrower's map"
                >
                  <Eye className="w-3 h-3 text-[#D9B45F]" />
                  <span>Reveal all</span>
                </button>
              )}

              <div className="flex items-center bg-[#2A1D17] p-0.5 rounded border border-[#B08D4A]">
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  title="Rail Map View"
                  aria-label="Rail Map View"
                  className={`p-1 rounded-xs cursor-pointer transition-colors ${
                    viewMode === 'map'
                      ? 'bg-[#D9B45F] text-[#1B1612]'
                      : 'text-[#F3EEE2]/75 hover:text-[#F3EEE2]'
                  }`}
                >
                  <Network className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="Accessible List View"
                  aria-label="Accessible List View"
                  className={`p-1 rounded-xs cursor-pointer transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[#D9B45F] text-[#1B1612]'
                      : 'text-[#F3EEE2]/75 hover:text-[#F3EEE2]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'map' ? (
            /* Horizontal scroll wrapper if viewport < 1366px so node names never shrink below 14px */
            <div className="relative flex-1 w-full h-full overflow-x-auto overflow-y-hidden">
              <div
                className="relative w-full min-w-[1040px] h-full"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setSelectedEdgeId(null);
                  }
                }}
              >
                {/* SVG Board Layer: Compass Rose, Column Dividers, Unified Railway Tracks, Brass Junction Dots, Coin Dots, Signboard Plates */}
                <svg
                  viewBox={`0 0 ${MAP_VIEWBOX_WIDTH} ${MAP_VIEWBOX_HEIGHT}`}
                  preserveAspectRatio="none"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      setSelectedEdgeId(null);
                    }
                  }}
                  className="absolute inset-0 w-full h-full pointer-events-auto"
                >
                  <defs>
                    {/* Directional Arrowhead ONLY for PAYS edges */}
                    <marker
                      id="rail-pays-arrow"
                      markerWidth="10"
                      markerHeight="10"
                      refX="8.2"
                      refY="5"
                      orient="auto"
                    >
                      <path
                        d="M0.5,1.2 L9,5 L0.5,8.8 L2.4,5 Z"
                        fill="#1B1612"
                        stroke="#B08D4A"
                        strokeWidth="0.6"
                      />
                    </marker>
                  </defs>

                  {/* Subtle Brass Inner Frame & Vertical Inter-Column Guide Lines */}
                  <rect
                    x="6"
                    y="6"
                    width={MAP_VIEWBOX_WIDTH - 12}
                    height={MAP_VIEWBOX_HEIGHT - 12}
                    rx="4"
                    fill="none"
                    stroke="#7A5824"
                    strokeOpacity="0.32"
                    strokeWidth="1.2"
                    className="pointer-events-none"
                  />

                  {[0, 1, 2, 3].map((colIdx) => {
                    const dividerX =
                      (COLUMN_X_CENTERS[colIdx as MapColumnIndex] +
                        COLUMN_X_CENTERS[(colIdx + 1) as MapColumnIndex]) /
                      2;
                    return (
                      <line
                        key={colIdx}
                        x1={dividerX}
                        y1={12}
                        x2={dividerX}
                        y2={MAP_VIEWBOX_HEIGHT - 12}
                        stroke="#7A5824"
                        strokeOpacity="0.16"
                        strokeDasharray="3,6"
                        strokeWidth="1"
                        className="pointer-events-none"
                      />
                    );
                  })}

                  {/* Faint Architectural Compass Rose Watermark in Top-Right Parchment Corner */}
                  <g
                    transform={`translate(${MAP_VIEWBOX_WIDTH - 66}, 54)`}
                    opacity="0.14"
                    className="pointer-events-none"
                  >
                    <circle cx="0" cy="0" r="28" fill="none" stroke="#7A5824" strokeWidth="1.1" />
                    <circle cx="0" cy="0" r="19" fill="none" stroke="#1B1612" strokeWidth="0.8" />
                    <path
                      d="M0,-32 L4,-7 L32,0 L4,7 L0,32 L-4,7 L-32,0 L-4,-7 Z"
                      fill="#7A5824"
                    />
                    <text
                      x="0"
                      y="-35"
                      textAnchor="middle"
                      fontSize="8"
                      fontFamily="'Cinzel', Georgia, serif, system-ui, sans-serif"
                      fontWeight="bold"
                      fill="#1B1612"
                    >
                      N
                    </text>
                  </g>

                  {/* PASS 1: Unified Railway Tracks (Same thickness for all edges; status encoded in track) */}
                  {borrower.mapEdges.map((edge) => {
                    const fromNode = nodeMap[edge.fromNodeId];
                    const toNode = nodeMap[edge.toNodeId];
                    const geom = edgesGeometry[edge.id];
                    if (!fromNode || !toNode || !geom) return null;

                    const bothRevealed =
                      revealedSet.has(fromNode.id) && revealedSet.has(toNode.id);
                    if (!bothRevealed) return null;

                    const isSelected = selectedEdgeId === edge.id;
                    const isHovered = hoveredEdgeId === edge.id;
                    const isFocused = focusedEdgeId === edge.id;
                    const isSearchMatch = revealedEdgeMatchesSearch(edge);
                    const isPays = edge.verb === 'PAYS →';

                    // Other edges dim slightly when an edge is selected
                    const isDimmed =
                      selectedEdgeId !== null && !isSelected && !isSearchMatch;

                    return (
                      <g
                        key={`track-${edge.id}`}
                        onClick={() => {
                          if (soundEnabled) playDocumentMove();
                          setSelectedEdgeId(edge.id);
                        }}
                        onMouseEnter={() => setHoveredEdgeId(edge.id)}
                        onMouseLeave={() => setHoveredEdgeId(null)}
                        style={{ opacity: isDimmed ? 0.42 : 1 }}
                        className="cursor-pointer transition-opacity duration-150"
                      >
                        {/* Wide transparent click target */}
                        <path
                          d={geom.svgPath}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={18}
                        />

                        {/* Gold outline and soft glow on the selected edge (or search match), SAME track thickness */}
                        {(isSelected || isSearchMatch) && (
                          <>
                            <path
                              d={geom.svgPath}
                              fill="none"
                              stroke="#D9B45F"
                              strokeOpacity="0.38"
                              strokeWidth={
                                edge.verificationStatus === 'Conflicting' ? 17 : 10
                              }
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d={geom.svgPath}
                              fill="none"
                              stroke="#D9B45F"
                              strokeOpacity="0.88"
                              strokeWidth={
                                edge.verificationStatus === 'Conflicting' ? 12.5 : 6.2
                              }
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </>
                        )}

                        {!isSelected && (isHovered || isFocused) && (
                          <path
                            d={geom.svgPath}
                            fill="none"
                            stroke="#D9B45F"
                            strokeOpacity="0.32"
                            strokeWidth={
                              edge.verificationStatus === 'Conflicting' ? 13 : 7.5
                            }
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}

                        {/* Short port-to-junction stub if main track edge is not yet revealed */}
                        {geom.junctionStubPoints && !isMainOwnsEdgeRevealed && (
                          <g>
                            {renderSingleRailwayTrack(geom.junctionStubPoints, {
                              dashed: edge.verificationStatus === 'Unverified',
                              railGaugeHalf: 1.55,
                              sleeperHalfLen: 2.9,
                            })}
                          </g>
                        )}

                        {/* Unified Railway Track (Verified = solid, Unverified = dashed, Conflicting = double track with 6px gap) */}
                        {renderEdgeRailwayByStatus(
                          geom.points,
                          edge.verificationStatus,
                          isPays
                        )}

                        {/* Small Brass Junction Dot where a decoy branch leaves or joins the main track */}
                        {geom.junctionDot && (
                          <circle
                            cx={geom.junctionDot.x}
                            cy={geom.junctionDot.y}
                            r={4.2}
                            fill="#D9B45F"
                            stroke="#1B1612"
                            strokeWidth={1.3}
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* PASS 2: Coin Dots Traveling ONLY on the Selected PAYS Track */}
                  {borrower.mapEdges.map((edge) => {
                    if (edge.verb !== 'PAYS →') return null;
                    if (selectedEdgeId !== edge.id) return null;

                    const fromNode = nodeMap[edge.fromNodeId];
                    const toNode = nodeMap[edge.toNodeId];
                    const geom = edgesGeometry[edge.id];
                    if (!fromNode || !toNode || !geom) return null;

                    const bothRevealed =
                      revealedSet.has(fromNode.id) && revealedSet.has(toNode.id);
                    if (!bothRevealed) return null;

                    const isStraight = geom.points.length === 2;
                    const dx = geom.cartTargetPoint.x - geom.cartRestPoint.x;
                    const dy = geom.cartTargetPoint.y - geom.cartRestPoint.y;

                    if (isStraight) {
                      const coinStyle = {
                        '--coin-dx': `${Math.round(dx)}px`,
                        '--coin-dy': `${Math.round(dy)}px`,
                      } as React.CSSProperties;

                      return (
                        <g
                          key={`coins-${edge.id}`}
                          transform={`translate(${geom.cartRestPoint.x}, ${geom.cartRestPoint.y})`}
                          className="pointer-events-none"
                        >
                          <g style={coinStyle} className="map-coin-dot-straight">
                            <circle
                              cx="0"
                              cy="0"
                              r="4"
                              fill="#D9B45F"
                              stroke="#1B1612"
                              strokeWidth="1.1"
                            />
                            <circle cx="-1" cy="-1" r="1.2" fill="#F3EEE2" />
                          </g>
                          <g
                            style={coinStyle}
                            className="map-coin-dot-straight map-coin-dot-delay"
                          >
                            <circle
                              cx="0"
                              cy="0"
                              r="4"
                              fill="#D9B45F"
                              stroke="#1B1612"
                              strokeWidth="1.1"
                            />
                            <circle cx="-1" cy="-1" r="1.2" fill="#F3EEE2" />
                          </g>
                        </g>
                      );
                    }

                    // Curved or elbow PAYS track: use CSS offset-path along geom.svgPath
                    const offsetStyle = {
                      offsetPath: `path('${geom.svgPath}')`,
                    } as React.CSSProperties;

                    return (
                      <g key={`coins-${edge.id}`} className="pointer-events-none">
                        <circle
                          r="4"
                          fill="#D9B45F"
                          stroke="#1B1612"
                          strokeWidth="1.1"
                          style={offsetStyle}
                          className="map-coin-dot-curved"
                        />
                        <circle
                          r="4"
                          fill="#D9B45F"
                          stroke="#1B1612"
                          strokeWidth="1.1"
                          style={offsetStyle}
                          className="map-coin-dot-curved map-coin-dot-delay"
                        />
                      </g>
                    );
                  })}

                  {/* PASS 3: Uniform Brass Signboard Plates (88x24px, 14px clean sans font, sentence case) */}
                  {borrower.mapEdges.map((edge) => {
                    const fromNode = nodeMap[edge.fromNodeId];
                    const toNode = nodeMap[edge.toNodeId];
                    const geom = edgesGeometry[edge.id];
                    if (!fromNode || !toNode || !geom) return null;

                    const bothRevealed =
                      revealedSet.has(fromNode.id) && revealedSet.has(toNode.id);
                    if (!bothRevealed) return null;

                    const isSelected = selectedEdgeId === edge.id;
                    const isHovered = hoveredEdgeId === edge.id;
                    const isFocused = focusedEdgeId === edge.id;
                    const isSearchMatch = revealedEdgeMatchesSearch(edge);
                    const isActive = isSelected || isHovered || isFocused || isSearchMatch;
                    const isDimmed =
                      selectedEdgeId !== null && !isSelected && !isSearchMatch;

                    const accessibleEdgeLabel = `${fromNode.name} — ${geom.pillText} — ${toNode.name} (${edge.verificationStatus}, ${edge.sourceTab}, ${edge.referenceNumber})`;

                    return (
                      <g
                        key={`plate-${edge.id}`}
                        transform={`translate(${geom.pillCenter.x}, ${geom.pillCenter.y})`}
                        tabIndex={0}
                        role="button"
                        aria-label={accessibleEdgeLabel}
                        onClick={() => {
                          if (soundEnabled) playDocumentMove();
                          setSelectedEdgeId(edge.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (soundEnabled) playDocumentMove();
                            setSelectedEdgeId(edge.id);
                          }
                        }}
                        onMouseEnter={() => setHoveredEdgeId(edge.id)}
                        onMouseLeave={() => setHoveredEdgeId(null)}
                        onFocus={() => setFocusedEdgeId(edge.id)}
                        onBlur={() => setFocusedEdgeId(null)}
                        style={{ opacity: isDimmed ? 0.55 : 1 }}
                        className="cursor-pointer focus:outline-none transition-opacity duration-150"
                      >
                        <title>{accessibleEdgeLabel}</title>

                        {/* Soft Gold Selection Halo around Signboard Plate */}
                        {(isSelected || isSearchMatch) && (
                          <rect
                            x={-SIGNBOARD_WIDTH / 2 - 2.5}
                            y={-SIGNBOARD_HEIGHT / 2 - 2.5}
                            width={SIGNBOARD_WIDTH + 5}
                            height={SIGNBOARD_HEIGHT + 5}
                            rx={5.5}
                            fill="none"
                            stroke="#D9B45F"
                            strokeOpacity="0.85"
                            strokeWidth={2}
                          />
                        )}

                        {/* Uniform Brass Signboard Plate Body (88 x 24 px) */}
                        <rect
                          x={-SIGNBOARD_WIDTH / 2}
                          y={-SIGNBOARD_HEIGHT / 2}
                          width={SIGNBOARD_WIDTH}
                          height={SIGNBOARD_HEIGHT}
                          rx={4}
                          fill={isSelected ? '#2A1D17' : '#F3EEE2'}
                          stroke={isSelected ? '#D9B45F' : isActive ? '#1B1612' : '#7A5824'}
                          strokeWidth={isSelected ? 1.8 : 1.3}
                        />

                        {/* Tiny Brass Rivet Dots on Left & Right of Signboard Plate */}
                        <circle
                          cx={-SIGNBOARD_WIDTH / 2 + 4}
                          cy={0}
                          r={1.1}
                          fill={isSelected ? '#D9B45F' : '#7A5824'}
                        />
                        <circle
                          cx={SIGNBOARD_WIDTH / 2 - 4}
                          cy={0}
                          r={1.1}
                          fill={isSelected ? '#D9B45F' : '#7A5824'}
                        />

                        {/* 14px Clean Sans Sentence-Case Label ("Pays 85 G", "Owns", "Guarantees", "Family of", "Appears in") */}
                        <text
                          x={0}
                          y={4.8}
                          textAnchor="middle"
                          fill={isSelected ? '#F3EEE2' : '#1B1612'}
                          fontSize="14"
                          fontWeight="600"
                          fontFamily="'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
                        >
                          {geom.pillText}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* HTML Layer: Station-Style Node Tags (Small type icon + entity name >= 14px only; reference codes in Inspector) */}
                {borrower.mapNodes.map((node) => {
                  const isRevealed = revealedSet.has(node.id);
                  const isFrontierPlaceholder =
                    !isRevealed && frontierUnrevealedNodes.has(node.id);

                  if (!isRevealed && !isFrontierPlaceholder) return null;

                  const center = getNodeCenter(node);
                  const leftPct = (center.x / MAP_VIEWBOX_WIDTH) * 100;
                  const topPct = (center.y / MAP_VIEWBOX_HEIGHT) * 100;
                  const shapeType = getNodeShapeType(node);

                  if (isFrontierPlaceholder) {
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => triggerRevealWithInkBlot([node.id])}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                          width: `${TOKEN_WIDTH}px`,
                          height: `${TOKEN_HEIGHT}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        title="Sealed station — click or press Enter to unfold"
                        aria-label={`Sealed station in ${CONCISE_COLUMN_HEADERS[node.column]} column — activate to reveal`}
                        className="absolute rounded-md bg-[#2A1D17]/20 hover:bg-[#2A1D17]/35 border border-dashed border-[#7A5824] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[#7A5824]"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-[#2A1D17] text-[#D9B45F] border border-[#B08D4A] font-sans-clean text-[11px] font-semibold">
                          +1 Sealed
                        </span>
                        <span className="text-[11px] font-sans-clean text-[#1B1612]/80 font-semibold">
                          Unfold station
                        </span>
                      </button>
                    );
                  }

                  const unrevealedCount = unrevealedNeighborsByNode[node.id]?.length ?? 0;
                  const matchesSearch = revealedNodeMatchesSearch(node);
                  const isNewlyRevealed = recentlyRevealedIds.has(node.id);

                  return (
                    <div
                      key={node.id}
                      tabIndex={unrevealedCount > 0 ? 0 : undefined}
                      role={unrevealedCount > 0 ? 'button' : undefined}
                      aria-label={
                        unrevealedCount > 0
                          ? `${node.name} — ${unrevealedCount} unrevealed connection${
                              unrevealedCount > 1 ? 's' : ''
                            }. Press Enter to unfold.`
                          : node.name
                      }
                      onClick={() => {
                        if (unrevealedCount > 0) {
                          handleRevealNeighbors(node.id);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (unrevealedCount > 0 && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          handleRevealNeighbors(node.id);
                        }
                      }}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${TOKEN_WIDTH}px`,
                        minHeight: `${TOKEN_HEIGHT}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute rounded-md bg-[#2A1D17] text-[#F3EEE2] border-2 px-2 py-1.5 shadow-md flex items-center justify-center gap-1.5 transition-shadow ${
                        isNewlyRevealed ? 'animate-map-ink-blot' : ''
                      } ${
                        matchesSearch
                          ? 'border-[#D9B45F] ring-3 ring-[#D9B45F]/80'
                          : 'border-[#B08D4A]'
                      } ${
                        unrevealedCount > 0
                          ? 'cursor-pointer hover:border-[#D9B45F] focus:outline-none focus:ring-2 focus:ring-[#D9B45F]'
                          : ''
                      }`}
                    >
                      {/* Top & Bottom Brass Station Plaque Trim Lines */}
                      <div className="absolute top-0.5 left-2 right-2 h-[1px] bg-[#B08D4A]/40 pointer-events-none" />
                      <div className="absolute bottom-0.5 left-2 right-2 h-[1px] bg-[#B08D4A]/40 pointer-events-none" />

                      {/* Small Station Entity Type Icon */}
                      <StationNodeTypeIcon shapeType={shapeType} />

                      {/* Station Entity Name Only (min 14px, wraps up to 2 lines; reference codes moved to Inspector) */}
                      <div className="text-[14px] leading-[1.15] font-semibold text-[#F3EEE2] line-clamp-2 break-words text-left">
                        {node.name}
                      </div>

                      {/* "+N" Badge for Unrevealed Connected Nodes */}
                      {unrevealedCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRevealNeighbors(node.id);
                          }}
                          title={`Unfold +${unrevealedCount} connected station${
                            unrevealedCount > 1 ? 's' : ''
                          }`}
                          className="absolute -top-2.5 -right-2 px-1.5 py-0.5 rounded-full bg-[#D9B45F] hover:bg-[#E8C97A] text-[#1B1612] border border-[#1B1612] font-mono-tabular text-[11px] leading-none font-bold shadow cursor-pointer"
                        >
                          +{unrevealedCount}
                        </button>
                      )}
                    </div>
                  );
                })}

                {/* BOTTOM-LEFT TRACK STATUS LEGEND (With Larger Visual Samples of Verified, Unverified, and Conflicting 6px-Gap Double Track) */}
                <div className="absolute left-3 bottom-2.5 z-10 rounded-md bg-[#F3EEE2]/95 border border-[#7A5824] shadow-md px-3 py-1.5 flex items-center gap-4 text-[#1B1612] pointer-events-auto">
                  <span className="font-serif-cinzel text-[11px] uppercase tracking-wider font-bold text-[#594133]">
                    Track Legend
                  </span>

                  <div className="flex items-center gap-2">
                    <TrackStatusSampleSvg status="Verified" width={56} />
                    <span className="text-[13px] font-semibold text-[#1B1612]">Verified</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <TrackStatusSampleSvg status="Unverified" width={56} />
                    <span className="text-[13px] font-semibold text-[#1B1612]">Unverified</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <TrackStatusSampleSvg status="Conflicting" width={56} />
                    <span className="text-[13px] font-semibold text-[#1B1612]">
                      Conflicting
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ACCESSIBLE LIST VIEW OF REVEALED CONNECTIONS */
            <div className="flex-1 bg-[#F3EEE2] text-[#1B1612] overflow-y-auto p-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#2A1D17] text-[#D9B45F] font-serif-cinzel uppercase tracking-wider border-b border-[#7A5824]">
                    <th className="py-2 px-3">From Station</th>
                    <th className="py-2 px-3">Relationship</th>
                    <th className="py-2 px-3">To Station</th>
                    <th className="py-2 px-3">Track Status</th>
                    <th className="py-2 px-3">Source Document</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#7A5824]/25">
                  {borrower.mapEdges
                    .filter(
                      (edge) =>
                        revealedSet.has(edge.fromNodeId) && revealedSet.has(edge.toNodeId)
                    )
                    .map((edge) => {
                      const fromNode = nodeMap[edge.fromNodeId];
                      const toNode = nodeMap[edge.toNodeId];
                      const isSelected = selectedEdgeId === edge.id;
                      const matchesSearch = revealedEdgeMatchesSearch(edge);
                      return (
                        <tr
                          key={edge.id}
                          tabIndex={0}
                          onClick={() => {
                            if (soundEnabled) playDocumentMove();
                            setSelectedEdgeId(edge.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (soundEnabled) playDocumentMove();
                              setSelectedEdgeId(edge.id);
                            }
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#D9B45F]/35 font-semibold'
                              : matchesSearch
                              ? 'bg-[#D9B45F]/20'
                              : 'hover:bg-[#EADFC4]'
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <span className="text-[14px] font-semibold text-[#1B1612]">
                              {fromNode?.name}
                            </span>{' '}
                            <span className="font-mono-tabular text-[11px] text-[#594133]">
                              ({fromNode?.shortId})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[14px] font-semibold text-[#7A5824]">
                            {getEdgePillText(edge)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="text-[14px] font-semibold text-[#1B1612]">
                              {toNode?.name}
                            </span>{' '}
                            <span className="font-mono-tabular text-[11px] text-[#594133]">
                              ({toNode?.shortId})
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="inline-flex items-center gap-2">
                              <TrackStatusSampleSvg
                                status={edge.verificationStatus}
                                width={42}
                              />
                              <span className="text-xs font-semibold text-[#1B1612]">
                                {edge.verificationStatus}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-[#1B1612]">
                            {edge.sourceTab} ({edge.referenceNumber})
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* RIGHT INSPECTOR PANEL (At most 22% width; displays station reference codes & connection details) */}
        <aside className="w-[22%] min-w-[236px] max-w-[292px] shrink-0 rounded-md bg-[#2A1D17] border border-[#B08D4A]/80 shadow-xl p-3 flex flex-col justify-between overflow-y-auto">
          {selectedEdge ? (
            <div className="space-y-2.5">
              {/* Header: Signboard Label & Track Status */}
              <div className="pb-2 border-b border-[#B08D4A]/35">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="px-2.5 py-0.5 rounded bg-[#1E1411] border border-[#D9B45F]/70 text-[13px] font-semibold text-[#D9B45F]">
                    {getEdgePillText(selectedEdge)}
                  </span>

                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#F3EEE2] text-[#1B1612] border border-[#B08D4A]">
                    <TrackStatusSampleSvg
                      status={selectedEdge.verificationStatus}
                      width={34}
                    />
                    <span className="text-xs font-semibold text-[#1B1612]">
                      {selectedEdge.verificationStatus}
                    </span>
                  </div>
                </div>

                {/* Station Names + Reference Codes (Moved from Node Tags into the Inspector) */}
                <div className="mt-2 p-2 rounded bg-[#1E1411]/90 border border-[#B08D4A]/40 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[#F3EEE2] truncate">
                      {nodeMap[selectedEdge.fromNodeId]?.name}
                    </span>
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#D9B45F] shrink-0">
                      {nodeMap[selectedEdge.fromNodeId]?.shortId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#B08D4A]/20">
                    <span className="text-xs font-semibold text-[#F3EEE2] truncate">
                      → {nodeMap[selectedEdge.toNodeId]?.name}
                    </span>
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#D9B45F] shrink-0">
                      {nodeMap[selectedEdge.toNodeId]?.shortId}
                    </span>
                  </div>
                </div>
              </div>

              {/* Plain Sentence */}
              <p className="text-xs text-[#EADFC4] leading-relaxed">
                {selectedEdge.hoverSentence}
              </p>

              {/* Source Document Card (reference, date, short note) */}
              <div className="p-2.5 rounded bg-[#EADFC4] text-[#1B1612] border border-[#7A5824] shadow-inner">
                <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[#594133] pb-1 border-b border-[#7A5824]/30">
                  <span className="font-bold">{selectedEdge.referenceNumber}</span>
                  <span>{selectedEdge.date}</span>
                </div>
                <div className="font-serif-cinzel text-xs font-bold text-[#1B1612] mt-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#7A5824] shrink-0" />
                  <span className="truncate">{selectedEdge.sourceTab}</span>
                </div>
                <p className="text-[11px] text-[#1B1612] mt-1.5 leading-snug bg-[#F3EEE2] p-2 rounded border border-[#7A5824]/30">
                  {selectedEdge.thumbnailExcerpt}
                </p>
              </div>

              {/* Three Inspector Action Buttons */}
              <div className="space-y-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onOpenDossierDocument(selectedEdge.sourceTab);
                  }}
                  className="w-full py-1.5 px-2.5 rounded bg-[#1E1411] hover:bg-[#3A2A22] border border-[#D9B45F]/70 text-xs font-serif-cinzel uppercase tracking-wider text-[#D9B45F] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Open Source Document</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onTogglePinDoc(selectedEdge.sourceDocId);
                  }}
                  className={`w-full py-1.5 px-2.5 rounded border text-xs font-serif-cinzel uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSelectedDocPinned
                      ? 'bg-[#D9B45F]/20 border-[#D9B45F] text-[#F3EEE2] font-bold'
                      : 'bg-[#1E1411] hover:bg-[#3A2A22] border-[#B08D4A]/60 text-[#EADFC4]'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isSelectedDocPinned ? 'Pinned in Evidence Tray' : 'Pin to Evidence Tray'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playDocumentMove();
                    onCiteDocInSlip(selectedEdge.sourceDocId);
                  }}
                  className={`w-full py-1.5 px-2.5 rounded border text-xs font-serif-cinzel uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSelectedDocCited
                      ? 'bg-[#D9B45F]/25 border-[#D9B45F] text-[#F3EEE2] font-bold'
                      : 'bg-[#1E1411] hover:bg-[#3A2A22] border-[#B08D4A]/60 text-[#EADFC4]'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isSelectedDocCited ? 'Cited in Decision Slip' : 'Cite in Decision Slip'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            /* Default Empty State + Revealed Station Reference Directory */
            <div className="flex-1 flex flex-col justify-between min-h-0">
              <div className="flex flex-col items-center text-center px-2 pt-2">
                <div className="w-8 h-8 rounded-full bg-[#1E1411] border border-[#B08D4A]/60 flex items-center justify-center mb-2">
                  <Network className="w-4 h-4 text-[#D9B45F]" />
                </div>
                <p className="font-serif-cinzel text-xs font-bold text-[#F3EEE2] tracking-wide">
                  Select a connection to inspect it
                </p>
                <p className="text-[11px] text-[#EADFC4]/75 mt-1 leading-relaxed">
                  Click any brass signboard plate or railway track to inspect its source record and station codes.
                </p>
              </div>

              {/* Revealed Station Reference Codes (Moved from Node Tags into the Inspector) */}
              <div className="mt-3 p-2 rounded bg-[#1E1411]/85 border border-[#B08D4A]/35 overflow-y-auto max-h-[240px]">
                <div className="font-serif-cinzel text-[10px] uppercase tracking-wider text-[#D9B45F] font-bold pb-1 mb-1.5 border-b border-[#B08D4A]/25">
                  Revealed Station Codes
                </div>
                <div className="space-y-1">
                  {borrower.mapNodes
                    .filter((n) => revealedSet.has(n.id))
                    .map((n) => (
                      <div
                        key={n.id}
                        className="flex items-center justify-between gap-1.5 text-[11px]"
                      >
                        <span className="text-[#EADFC4] truncate">{n.name}</span>
                        <span className="font-mono-tabular text-[#D9B45F] font-semibold shrink-0">
                          {n.shortId}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Link to Decision Slip (Visible in BOTH empty and selected state) */}
          <div className="pt-2.5 mt-2 border-t border-[#B08D4A]/40 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (soundEnabled) playDocumentMove();
                onOpenDecisionSlip();
              }}
              className="w-full btn-gold-primary py-2 px-2.5 rounded font-serif-cinzel text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Proceed to Decision Slip</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
