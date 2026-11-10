import {
  BorrowerScenario,
  MapColumnIndex,
  MapEdge,
  MapNode,
} from '../data/scenarioData';

export const MAP_VIEWBOX_WIDTH = 1140;
export const MAP_VIEWBOX_HEIGHT = 500;

export const TOKEN_WIDTH = 116; // <= 130px station-style node tag
export const TOKEN_HALF_W = TOKEN_WIDTH / 2; // 58px
export const TOKEN_HEIGHT = 52;
export const TOKEN_HALF_H = TOKEN_HEIGHT / 2; // 26px

// 5 Evenly Spread Column X-Centers -> Every inter-column gap is 132px wide
export const COLUMN_X_CENTERS: Record<MapColumnIndex, number> = {
  0: 74,   // token [16, 132]
  1: 322,  // token [264, 380]  (Gap 0->1: [132, 264] = 132px)
  2: 570,  // token [512, 628]  (Gap 1->2: [380, 512] = 132px)
  3: 818,  // token [760, 876]  (Gap 2->3: [628, 760] = 132px)
  4: 1066, // token [1008, 1124] (Gap 3->4: [876, 1008] = 132px)
};

// Centered Main Chain Row (row 0) + Decoy Rows Below (rows 1 & 2)
export const ROW_Y_CENTERS: Record<0 | 1 | 2, number> = {
  0: 148, // Main chain row [122, 174]
  1: 288, // Decoy row 1    [262, 314]
  2: 404, // Decoy row 2    [378, 430]
};

// Uniform Brass Signboard Plate Dimensions (same size for all edges)
export const SIGNBOARD_WIDTH = 88;
export const SIGNBOARD_HEIGHT = 24;
export const PILL_HEIGHT = SIGNBOARD_HEIGHT;

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface ComputedEdgeGeometry {
  edgeId: string;
  points: Point2D[];
  svgPath: string;
  pillText: string;
  pillWidth: number;
  pillCenter: Point2D;
  pillAndSealBox: BoundingBox;
  /** Optional small brass junction dot where a decoy branch leaves or joins the main track */
  junctionDot?: Point2D;
  /** Optional short stub connecting node port to junction dot when main track edge is unrevealed */
  junctionStubPoints?: Point2D[];
  /** Resting position of the coin dot next to its source node (for PAYS edges) */
  cartRestPoint: Point2D;
  /** Target end point for the coin dot animation along the track */
  cartTargetPoint: Point2D;
}

export type NodeShapeType = 'person' | 'business' | 'account' | 'record';

/**
 * Determines the station-tag entity type for a MapNode:
 * person, business, payment account, or historical record.
 */
export function getNodeShapeType(node: MapNode): NodeShapeType {
  if (node.column === 0) return 'person';
  if (node.column === 3) return 'account';
  if (node.column === 4) return 'record';
  if (node.shortId.startsWith('PER-')) return 'person';
  return 'business';
}

export function getNodeCenter(node: MapNode): Point2D {
  return {
    x: COLUMN_X_CENTERS[node.column],
    y: ROW_Y_CENTERS[node.row],
  };
}

export function getNodeBoundingBox(node: MapNode): BoundingBox {
  const { x, y } = getNodeCenter(node);
  return {
    xMin: x - TOKEN_HALF_W,
    yMin: y - TOKEN_HALF_H,
    xMax: x + TOKEN_HALF_W,
    yMax: y + TOKEN_HALF_H,
  };
}

/**
 * Formats the clean sentence-case signboard plate label (14px Plus Jakarta Sans):
 * - PAYS edges: "Pays 85 G", "Pays 110 G", etc.
 * - Other edges: "Owns", "Guarantees", "Family of", "Appears in"
 */
export function getEdgePillText(edge: MapEdge): string {
  if (edge.verb === 'PAYS →') {
    const match = edge.paymentDetail?.match(/(\d+\s*G)/i);
    const amount = match ? match[1].replace(/\s+/g, ' ') : '';
    return amount ? `Pays ${amount}` : 'Pays';
  }
  switch (edge.verb) {
    case 'OWNS':
      return 'Owns';
    case 'GUARANTEES':
      return 'Guarantees';
    case 'FAMILY OF':
      return 'Family of';
    case 'APPEARS IN':
      return 'Appears in';
    default:
      return edge.verb;
  }
}

/**
 * All signboard plates use the same uniform 88px width.
 */
export function getEdgePillWidth(_pillText?: string): number {
  void _pillText;
  return SIGNBOARD_WIDTH;
}

export function getGapBounds(leftCol: MapColumnIndex): {
  gapStart: number;
  gapEnd: number;
  gapMid: number;
} {
  const gapStart = COLUMN_X_CENTERS[leftCol] + TOKEN_HALF_W;
  const nextCol = Math.min(4, leftCol + 1) as MapColumnIndex;
  const gapEnd = COLUMN_X_CENTERS[nextCol] - TOKEN_HALF_W;
  return {
    gapStart,
    gapEnd,
    gapMid: (gapStart + gapEnd) / 2,
  };
}

/**
 * Builds an SVG path string from orthogonal waypoints using clean right-angle curves (quadratic bezier Q).
 */
export function buildRoundedOrthogonalPath(points: Point2D[], cornerRadius = 9): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  const cmds: string[] = [`M ${points[0].x} ${points[0].y}`];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const len1 = Math.hypot(dx1, dy1);

    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len2 = Math.hypot(dx2, dy2);

    const r = Math.min(cornerRadius, len1 * 0.45, len2 * 0.45);
    if (r < 1.5) {
      cmds.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const enterX = curr.x - (dx1 / len1) * r;
    const enterY = curr.y - (dy1 / len1) * r;
    const exitX = curr.x + (dx2 / len2) * r;
    const exitY = curr.y + (dy2 / len2) * r;

    cmds.push(`L ${Number(enterX.toFixed(2))} ${Number(enterY.toFixed(2))}`);
    cmds.push(
      `Q ${curr.x} ${curr.y} ${Number(exitX.toFixed(2))} ${Number(exitY.toFixed(2))}`
    );
  }

  const last = points[points.length - 1];
  cmds.push(`L ${last.x} ${last.y}`);
  return cmds.join(' ');
}

/**
 * Offsets an orthogonal polyline by a signed normal distance `d` (in px)
 * so we can draw two thin parallel rails per track AND two separate tracks (6px gap) for Conflicting edges.
 */
export function offsetOrthogonalPolyline(points: Point2D[], d: number): Point2D[] {
  if (points.length < 2 || Math.abs(d) < 0.01) return points;

  const segNormals: Point2D[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy) || 1;
    segNormals.push({
      x: -dy / len,
      y: dx / len,
    });
  }

  const out: Point2D[] = [];
  // First point
  out.push({
    x: Number((points[0].x + segNormals[0].x * d).toFixed(2)),
    y: Number((points[0].y + segNormals[0].y * d).toFixed(2)),
  });

  // Interior corners: combine normals of incoming and outgoing orthogonal segments
  for (let i = 1; i < points.length - 1; i++) {
    const n1 = segNormals[i - 1];
    const n2 = segNormals[i];
    out.push({
      x: Number((points[i].x + (n1.x + n2.x) * d).toFixed(2)),
      y: Number((points[i].y + (n1.y + n2.y) * d).toFixed(2)),
    });
  }

  // Last point
  const lastN = segNormals[segNormals.length - 1];
  const lastPt = points[points.length - 1];
  out.push({
    x: Number((lastPt.x + lastN.x * d).toFixed(2)),
    y: Number((lastPt.y + lastN.y * d).toFixed(2)),
  });

  return out;
}

/**
 * Computes deterministic, non-crossing railway geometry for all edges of a borrower.
 * - Main chain runs horizontally across row 0 (y = 148).
 * - Decoy branches leave the main track at a small brass junction dot and turn with clean right-angle curves into rows 1 & 2.
 * - Every signboard plate is 88x24px and sits on a horizontal segment with >= 13px of clear visible track on each side.
 */
export function computeBorrowerEdgesGeometry(
  borrower: BorrowerScenario
): Record<string, ComputedEdgeGeometry> {
  const nodeMap: Record<string, MapNode> = {};
  for (const n of borrower.mapNodes) {
    nodeMap[n.id] = n;
  }

  const result: Record<string, ComputedEdgeGeometry> = {};

  for (const edge of borrower.mapEdges) {
    const fromNode = nodeMap[edge.fromNodeId];
    const toNode = nodeMap[edge.toNodeId];
    if (!fromNode || !toNode) continue;

    const pillText = getEdgePillText(edge);
    const pillWidth = SIGNBOARD_WIDTH;

    const fromCenter = getNodeCenter(fromNode);
    const toCenter = getNodeCenter(toNode);
    const fromRightPort = fromCenter.x + TOKEN_HALF_W;
    const toLeftPort = toCenter.x - TOKEN_HALF_W;

    let points: Point2D[] = [];
    let pillCenter: Point2D = { x: 0, y: 0 };
    let junctionDot: Point2D | undefined;
    let junctionStubPoints: Point2D[] | undefined;

    // CASE 1: Same-column guarantor branch in Column 1 (n3 in Col 1 Row 1 -> n2 in Col 1 Row 0)
    // Leaves n3 from the middle of its right side, loops into the clear corridor between Row 0 and Row 1 (y = 218),
    // and joins the main track at a brass junction dot just before n2's middle-left port.
    if (fromNode.column === 1 && toNode.column === 1) {
      const turnRightX = fromRightPort + 9; // 389 (9px left of n2->n5's vertical drop at 398)
      const midCorridorY = (fromCenter.y + toCenter.y) / 2; // 218
      const joinMainX = toLeftPort - 12; // 252 (in Gap 0->1 just before n2's left port 264)

      junctionDot = { x: joinMainX, y: toCenter.y };
      junctionStubPoints = [
        { x: joinMainX, y: toCenter.y },
        { x: toLeftPort, y: toCenter.y },
      ];

      points = [
        { x: fromRightPort, y: fromCenter.y },
        { x: turnRightX, y: fromCenter.y },
        { x: turnRightX, y: midCorridorY },
        { x: joinMainX, y: midCorridorY },
        { x: joinMainX, y: toCenter.y },
      ];

      pillCenter = {
        x: fromCenter.x, // 322 (centered on the 137px horizontal segment [252, 389])
        y: midCorridorY,
      };
    }
    // CASE 2: Same-row horizontal track (Main chain on Row 0, or Mira's decoy continuation mir-n5 -> mir-n8 on Row 2)
    else if (fromNode.row === toNode.row) {
      points = [
        { x: fromRightPort, y: fromCenter.y },
        { x: toLeftPort, y: toCenter.y },
      ];

      // Place signboard plate centered in the first inter-column gap along the horizontal track
      const gap = getGapBounds(fromNode.column);
      pillCenter = {
        x: gap.gapMid,
        y: fromCenter.y,
      };
    }
    // CASE 3: Decoy branch leaving a main-chain node (Row 0) into a lower decoy row (Row 1 or Row 2)
    else {
      // Leave the main track at a small brass junction dot inside the gap right after fromNode
      const branchOffset = fromNode.column === 0 ? 12 : 18; // 144 in Gap 0->1; 398 in Gap 1->2
      const branchX = fromRightPort + branchOffset;

      junctionDot = { x: branchX, y: fromCenter.y };
      junctionStubPoints = [
        { x: fromRightPort, y: fromCenter.y },
        { x: branchX, y: fromCenter.y },
      ];

      points = [
        { x: branchX, y: fromCenter.y },
        { x: branchX, y: toCenter.y },
        { x: toLeftPort, y: toCenter.y },
      ];

      // Center the 88px signboard plate on the horizontal segment entering the target decoy node
      // For column-skipping branch (e.g. mir-n1 Col 0 -> mir-n5 Col 2), place plate in Gap 1->2
      if (toNode.column > fromNode.column + 1) {
        const targetGap = getGapBounds((toNode.column - 1) as MapColumnIndex);
        pillCenter = {
          x: targetGap.gapMid,
          y: toCenter.y,
        };
      } else {
        pillCenter = {
          x: (branchX + toLeftPort) / 2,
          y: toCenter.y,
        };
      }
    }

    const svgPath = buildRoundedOrthogonalPath(points, 9);

    const pillAndSealBox: BoundingBox = {
      xMin: pillCenter.x - pillWidth / 2,
      yMin: pillCenter.y - SIGNBOARD_HEIGHT / 2,
      xMax: pillCenter.x + pillWidth / 2,
      yMax: pillCenter.y + SIGNBOARD_HEIGHT / 2,
    };

    const p0 = points[0];
    const pLast = points[points.length - 1];
    const cartRestPoint: Point2D = {
      x: p0.x + 12,
      y: p0.y,
    };
    const cartTargetPoint: Point2D = {
      x: pLast.x - 14,
      y: pLast.y,
    };

    result[edge.id] = {
      edgeId: edge.id,
      points,
      svgPath,
      pillText,
      pillWidth,
      pillCenter,
      pillAndSealBox,
      junctionDot,
      junctionStubPoints,
      cartRestPoint,
      cartTargetPoint,
    };
  }

  return result;
}

function boxesOverlap(a: BoundingBox, b: BoundingBox, padding = 1): boolean {
  return (
    a.xMin < b.xMax - padding &&
    a.xMax > b.xMin + padding &&
    a.yMin < b.yMax - padding &&
    a.yMax > b.yMin + padding
  );
}

function segmentIntersectsBox(p1: Point2D, p2: Point2D, box: BoundingBox): boolean {
  const xMin = Math.min(p1.x, p2.x);
  const xMax = Math.max(p1.x, p2.x);
  const yMin = Math.min(p1.y, p2.y);
  const yMax = Math.max(p1.y, p2.y);

  // Shrink box by 1.5px so endpoints touching port boundaries are not flagged
  const bxMin = box.xMin + 1.5;
  const bxMax = box.xMax - 1.5;
  const byMin = box.yMin + 1.5;
  const byMax = box.yMax - 1.5;

  return xMax > bxMin && xMin < bxMax && yMax > byMin && yMin < byMax;
}

function orthogonalSegmentsCrossOrOverlap(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): boolean {
  const aHoriz = Math.abs(a1.y - a2.y) < 0.5;
  const bHoriz = Math.abs(b1.y - b2.y) < 0.5;

  const axMin = Math.min(a1.x, a2.x);
  const axMax = Math.max(a1.x, a2.x);
  const ayMin = Math.min(a1.y, a2.y);
  const ayMax = Math.max(a1.y, a2.y);

  const bxMin = Math.min(b1.x, b2.x);
  const bxMax = Math.max(b1.x, b2.x);
  const byMin = Math.min(b1.y, b2.y);
  const byMax = Math.max(b1.y, b2.y);

  // Collinear overlap check
  if (aHoriz && bHoriz && Math.abs(a1.y - b1.y) < 1) {
    return Math.min(axMax, bxMax) - Math.max(axMin, bxMin) > 2;
  }
  if (!aHoriz && !bHoriz && Math.abs(a1.x - b1.x) < 1) {
    return Math.min(ayMax, byMax) - Math.max(ayMin, byMin) > 2;
  }

  // Orthogonal crossing check (strict interior intersection; T-junction at endpoint is allowed)
  if (aHoriz && !bHoriz) {
    return (
      b1.x > axMin + 1 &&
      b1.x < axMax - 1 &&
      a1.y > byMin + 1 &&
      a1.y < byMax - 1
    );
  }
  if (!aHoriz && bHoriz) {
    return (
      a1.x > bxMin + 1 &&
      a1.x < bxMax - 1 &&
      b1.y > ayMin + 1 &&
      b1.y < ayMax - 1
    );
  }
  return false;
}

/**
 * Developer-only validation function:
 * Checks across all six borrowers that:
 * 1. Every borrower has 5 main nodes (row 0) and 2 to 3 decoys (rows 1..2).
 * 2. No signboard plate overlaps a node tag, and each plate has >= 12px of clear horizontal track on each side.
 * 3. No track crosses another track or passes over a node tag.
 * 4. No two signboard plates overlap each other.
 */
export function validateAllBorrowerMapsGeometry(
  scenarios: BorrowerScenario[],
  logToConsole = true
): string[] {
  const issues: string[] = [];

  for (const borrower of scenarios) {
    const mainNodes = borrower.mapNodes.filter((n) => n.row === 0);
    const decoyNodes = borrower.mapNodes.filter((n) => n.row > 0);
    if (mainNodes.length !== 5 || decoyNodes.length < 2 || decoyNodes.length > 3) {
      issues.push(
        `[${borrower.id}] Expected 5 main nodes and 2-3 decoys, found ${mainNodes.length} main and ${decoyNodes.length} decoys.`
      );
    }

    const geomMap = computeBorrowerEdgesGeometry(borrower);
    const nodeBoxes = borrower.mapNodes.map((n) => ({
      node: n,
      box: getNodeBoundingBox(n),
    }));
    const edgeList = borrower.mapEdges;

    // 1. Check signboard plate vs token overlap & >= 12px clear track on each side
    for (const edge of edgeList) {
      const g = geomMap[edge.id];
      if (!g) continue;

      for (const { node, box } of nodeBoxes) {
        if (boxesOverlap(g.pillAndSealBox, box, 0)) {
          issues.push(
            `[${borrower.id}] Edge ${edge.id} signboard plate overlaps node ${node.id} (${node.name}).`
          );
        }
      }

      // Find the horizontal segment hosting pillCenter
      const horizSeg = g.points.find((_, idx) => {
        if (idx >= g.points.length - 1) return false;
        const p1 = g.points[idx];
        const p2 = g.points[idx + 1];
        return (
          Math.abs(p1.y - p2.y) < 1 &&
          Math.abs(p1.y - g.pillCenter.y) < 1 &&
          g.pillCenter.x >= Math.min(p1.x, p2.x) &&
          g.pillCenter.x <= Math.max(p1.x, p2.x)
        );
      });

      if (!horizSeg) {
        issues.push(`[${borrower.id}] Edge ${edge.id} plate is not on a horizontal segment.`);
      } else {
        // Verify >= 12px clearance on both left and right of the 88px plate along its horizontal segment
        for (let idx = 0; idx < g.points.length - 1; idx++) {
          const p1 = g.points[idx];
          const p2 = g.points[idx + 1];
          if (Math.abs(p1.y - p2.y) < 1 && Math.abs(p1.y - g.pillCenter.y) < 1) {
            const segMinX = Math.min(p1.x, p2.x);
            const segMaxX = Math.max(p1.x, p2.x);
            if (g.pillCenter.x >= segMinX && g.pillCenter.x <= segMaxX) {
              const leftClear = g.pillAndSealBox.xMin - segMinX;
              const rightClear = segMaxX - g.pillAndSealBox.xMax;
              if (leftClear < 12 || rightClear < 12) {
                issues.push(
                  `[${borrower.id}] Edge ${edge.id} plate has insufficient clear track (${leftClear.toFixed(
                    1
                  )}px left, ${rightClear.toFixed(1)}px right; need >= 12px).`
                );
              }
            }
          }
        }
      }
    }

    // 2. Check plate vs plate overlap
    for (let i = 0; i < edgeList.length; i++) {
      for (let j = i + 1; j < edgeList.length; j++) {
        const g1 = geomMap[edgeList[i].id];
        const g2 = geomMap[edgeList[j].id];
        if (!g1 || !g2) continue;
        if (boxesOverlap(g1.pillAndSealBox, g2.pillAndSealBox, 0)) {
          issues.push(
            `[${borrower.id}] Signboard ${edgeList[i].id} ("${g1.pillText}") overlaps signboard ${edgeList[j].id} ("${g2.pillText}").`
          );
        }
      }
    }

    // 3. Check line segments vs node boxes & line segments vs other edges
    for (let i = 0; i < edgeList.length; i++) {
      const e1 = edgeList[i];
      const g1 = geomMap[e1.id];
      if (!g1) continue;

      for (let s1 = 0; s1 < g1.points.length - 1; s1++) {
        const p1 = g1.points[s1];
        const p2 = g1.points[s1 + 1];

        for (const { node, box } of nodeBoxes) {
          if (segmentIntersectsBox(p1, p2, box)) {
            issues.push(
              `[${borrower.id}] Edge ${e1.id} segment ${s1} passes over node ${node.id} (${node.name}).`
            );
          }
        }

        for (let j = i + 1; j < edgeList.length; j++) {
          const e2 = edgeList[j];
          const g2 = geomMap[e2.id];
          if (!g2) continue;

          for (let s2 = 0; s2 < g2.points.length - 1; s2++) {
            const q1 = g2.points[s2];
            const q2 = g2.points[s2 + 1];
            if (orthogonalSegmentsCrossOrOverlap(p1, p2, q1, q2)) {
              issues.push(
                `[${borrower.id}] Edge ${e1.id} (seg ${s1}) crosses or overlaps Edge ${e2.id} (seg ${s2}).`
              );
            }
          }
        }
      }
    }
  }

  if (logToConsole && issues.length > 0) {
    console.error('[MaraudersMap Geometry Validator] Issues detected:', issues);
  }

  return issues;
}
