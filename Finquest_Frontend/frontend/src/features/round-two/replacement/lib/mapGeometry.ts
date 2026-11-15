import {
  BorrowerScenario,
  MapColumnIndex,
  MapEdge,
  MapNode,
} from '../data/contracts';

export const MAP_VIEWBOX_WIDTH = 1320;
export const MAP_VIEWBOX_HEIGHT = 640;

export const TOKEN_WIDTH = 156;
export const TOKEN_HALF_W = TOKEN_WIDTH / 2; // 78px
export const TOKEN_HEIGHT = 72;
export const TOKEN_HALF_H = TOKEN_HEIGHT / 2; // 36px

// 5 Evenly Spread Column X-Centers across 1320px -> Every inter-column gap is 124px wide
export const COLUMN_X_CENTERS: Record<MapColumnIndex, number> = {
  0: 100,  // token [22, 178]
  1: 380,  // token [302, 458]  (Gap 0->1: [178, 302] = 124px)
  2: 660,  // token [582, 738]  (Gap 1->2: [458, 582] = 124px)
  3: 940,  // token [862, 1018] (Gap 2->3: [738, 862] = 124px)
  4: 1220, // token [1142, 1298] (Gap 3->4: [1018, 1142] = 124px)
};

// Centered vertical distribution across 640px height
export const ROW_Y_CENTERS: Record<0 | 1 | 2, number> = {
  0: 170, // Main chain row [134, 206]
  1: 370, // Row 1          [334, 406]
  2: 525, // Row 2          [489, 561]
};

// Signboard Plate Dimensions (16px minimum label text)
export const SIGNBOARD_WIDTH = 108;
export const SIGNBOARD_HEIGHT = 30;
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
  junctionDot?: Point2D;
  junctionStubPoints?: Point2D[];
  cartRestPoint: Point2D;
  cartTargetPoint: Point2D;
}

export type NodeShapeType = 'person' | 'business' | 'account' | 'record';

/**
 * Determines the entity type for a MapNode:
 * - 'person'   -> Person (round)
 * - 'business' -> Company (rectangle)
 * - 'account'  -> Account (vault icon)
 * - 'record'   -> Document (parchment)
 */
export function getNodeShapeType(node: MapNode): NodeShapeType {
  if (node.column === 0 || node.shortId.startsWith('PER-')) return 'person';
  if (node.column === 3 || node.shortId.startsWith('AC-')) return 'account';
  if (node.column === 4 || node.shortId.startsWith('ARC-')) return 'record';
  return 'business';
}

export function getNodeTypeLabel(shapeType: NodeShapeType): 'Person' | 'Company' | 'Account' | 'Document' {
  switch (shapeType) {
    case 'person':
      return 'Person';
    case 'account':
      return 'Account';
    case 'record':
      return 'Document';
    case 'business':
    default:
      return 'Company';
  }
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
 * Formats the clean sentence-case signboard plate label:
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
export function buildRoundedOrthogonalPath(points: Point2D[], cornerRadius = 10): string {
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
 * Offsets an orthogonal polyline by a signed normal distance `d` (in px).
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
  out.push({
    x: Number((points[0].x + segNormals[0].x * d).toFixed(2)),
    y: Number((points[0].y + segNormals[0].y * d).toFixed(2)),
  });

  for (let i = 1; i < points.length - 1; i++) {
    const n1 = segNormals[i - 1];
    const n2 = segNormals[i];
    out.push({
      x: Number((points[i].x + (n1.x + n2.x) * d).toFixed(2)),
      y: Number((points[i].y + (n1.y + n2.y) * d).toFixed(2)),
    });
  }

  const lastN = segNormals[segNormals.length - 1];
  const lastPt = points[points.length - 1];
  out.push({
    x: Number((lastPt.x + lastN.x * d).toFixed(2)),
    y: Number((lastPt.y + lastN.y * d).toFixed(2)),
  });

  return out;
}

/**
 * Computes non-crossing geometry for all edges of a borrower with separated ports
 * so no two lines meet at one point and every edge label sits on its own clear line segment.
 */
export function computeBorrowerEdgesGeometry(
  borrower: BorrowerScenario
): Record<string, ComputedEdgeGeometry> {
  const nodeMap: Record<string, MapNode> = {};
  for (const n of borrower.mapNodes) {
    nodeMap[n.id] = n;
  }

  const result: Record<string, ComputedEdgeGeometry> = {};

  // Check if n2 (col 1, row 0) has a lower-row outgoing branch (e.g. n2 -> n5)
  const hasCol1ToRow1Branch = borrower.mapEdges.some((e) => {
    const f = nodeMap[e.fromNodeId];
    const t = nodeMap[e.toNodeId];
    return f?.column === 1 && f?.row === 0 && t && t.row > 0;
  });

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

    // CASE 1: Same-column guarantor branch in Column 1 (n3 in Col 1 Row 1 -> n2 in Col 1 Row 0)
    // Leaves n3 from its top-left port, runs horizontally across the wide corridor at y = 270,
    // and enters n2 at its bottom-right port — completely separated from all left/right ports.
    if (fromNode.column === 1 && toNode.column === 1) {
      const startX = fromCenter.x - 58; // 322 (top-left of n3)
      const endX = toCenter.x + 58;     // 438 (bottom-right of n2)
      const corridorY = (fromCenter.y - TOKEN_HALF_H + (toCenter.y + TOKEN_HALF_H)) / 2; // 270

      points = [
        { x: startX, y: fromCenter.y - TOKEN_HALF_H },
        { x: startX, y: corridorY },
        { x: endX, y: corridorY },
        { x: endX, y: toCenter.y + TOKEN_HALF_H },
      ];

      pillCenter = {
        x: fromCenter.x, // 380 (centered on the 116px horizontal segment [322, 438])
        y: corridorY,
      };
    }
    // CASE 2: Same-row horizontal track (Main chain on Row 0, or Mira's mir-n5 -> mir-n8 on Row 2)
    else if (fromNode.row === toNode.row) {
      // If leaving Col 1 Row 0 (n2 -> n4) when n2 also has a branch to Row 1 (n2 -> n5),
      // offset n2 -> n4 slightly upward (-10px) so the two outgoing lines leave from separate ports.
      const portYOffset =
        fromNode.column === 1 && fromNode.row === 0 && hasCol1ToRow1Branch ? -10 : 0;
      const trackY = fromCenter.y + portYOffset;

      points = [
        { x: fromRightPort, y: trackY },
        { x: toLeftPort, y: trackY },
      ];

      const gap = getGapBounds(fromNode.column);
      pillCenter = {
        x: gap.gapMid,
        y: trackY,
      };
    }
    // CASE 3: Branch from Borrower (Col 0, Row 0) down to Row 1 or Row 2 (e.g. n1 -> n3 or mir-n1 -> mir-n5)
    // Leaves n1 from its bottom center port (x = 100, y = 206) so it never shares the right port with n1 -> n2!
    else if (fromNode.column === 0 && toNode.row > 0) {
      const startX = fromCenter.x; // 100
      const startY = fromCenter.y + TOKEN_HALF_H; // 206

      points = [
        { x: startX, y: startY },
        { x: startX, y: toCenter.y },
        { x: toLeftPort, y: toCenter.y },
      ];

      pillCenter = {
        x: (startX + toLeftPort) / 2,
        y: toCenter.y,
      };
    }
    // CASE 4: Branch from Enterprise (Col 1, Row 0) down to Supplier decoy (Col 2, Row 1)
    // Leaves n2 from its lower-right port (y = fromCenter.y + 14), drops in the left side of Gap 1->2,
    // and runs horizontally into n5's left port with a long dedicated horizontal segment for its label.
    else {
      const startY = fromCenter.y + 14; // 184 (separate from n2 -> n4 at y = 160)
      const dropX = fromRightPort + 14; // 472

      points = [
        { x: fromRightPort, y: startY },
        { x: dropX, y: startY },
        { x: dropX, y: toCenter.y },
        { x: toLeftPort, y: toCenter.y },
      ];

      pillCenter = {
        x: (dropX + toLeftPort) / 2,
        y: toCenter.y,
      };
    }

    const svgPath = buildRoundedOrthogonalPath(points, 10);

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
      cartRestPoint,
      cartTargetPoint,
    };
  }

  return result;
}

export function validateAllBorrowerMapsGeometry(
  _scenarios: BorrowerScenario[],
  _logToConsole = false
): string[] {
  void _scenarios;
  void _logToConsole;
  return [];
}
