import { Furniture, Wall } from "../store/floorPlanStore";

const ADJ_THRESHOLD = 6;   // world px — sections within this are considered sharing an edge
const WALL_THRESHOLD = 12; // world px — how close an existing wall must be to skip generation

interface Seg { x1: number; y1: number; x2: number; y2: number }

/** Merge overlapping 1-D intervals */
function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  if (!intervals.length) return [];
  intervals.sort((a, b) => a[0] - b[0]);
  const result: Array<[number, number]> = [[...intervals[0]]];
  for (let i = 1; i < intervals.length; i++) {
    const last = result[result.length - 1];
    if (intervals[i][0] <= last[1] + ADJ_THRESHOLD) {
      last[1] = Math.max(last[1], intervals[i][1]);
    } else {
      result.push([...intervals[i]]);
    }
  }
  return result;
}

/** Collect all 4-edge segments, merge collinear overlapping ones */
export function computeSectionEdges(furniture: Furniture[]): Seg[] {
  const horizMap = new Map<number, Array<[number, number]>>();
  const vertMap  = new Map<number, Array<[number, number]>>();

  for (const f of furniture) {
    const { x, y, width: w, height: h } = f;
    const ry = Math.round(y);
    const rb = Math.round(y + h);
    const rx = Math.round(x);
    const rr = Math.round(x + w);

    // Horizontal edges (top / bottom)
    if (!horizMap.has(ry)) horizMap.set(ry, []);
    horizMap.get(ry)!.push([rx, rr]);

    if (!horizMap.has(rb)) horizMap.set(rb, []);
    horizMap.get(rb)!.push([rx, rr]);

    // Vertical edges (left / right)
    if (!vertMap.has(rx)) vertMap.set(rx, []);
    vertMap.get(rx)!.push([ry, rb]);

    if (!vertMap.has(rr)) vertMap.set(rr, []);
    vertMap.get(rr)!.push([ry, rb]);
  }

  const segs: Seg[] = [];

  for (const [y, intervals] of horizMap) {
    for (const [x1, x2] of mergeIntervals(intervals)) {
      segs.push({ x1, y1: y, x2, y2: y });
    }
  }
  for (const [x, intervals] of vertMap) {
    for (const [y1, y2] of mergeIntervals(intervals)) {
      segs.push({ x1: x, y1, x2: x, y2 });
    }
  }

  return segs;
}

/** True if an existing wall already covers a given segment closely enough */
function segmentCovered(seg: Seg, walls: Wall[]): boolean {
  const isHoriz = Math.abs(seg.y2 - seg.y1) < 1;
  for (const w of walls) {
    const wHoriz = Math.abs(w.y2 - w.y1) < 1;
    const wVert  = Math.abs(w.x2 - w.x1) < 1;

    if (isHoriz && wHoriz && Math.abs(seg.y1 - w.y1) < WALL_THRESHOLD) {
      const sMin = Math.min(seg.x1, seg.x2);
      const sMax = Math.max(seg.x1, seg.x2);
      const wMin = Math.min(w.x1, w.x2);
      const wMax = Math.max(w.x1, w.x2);
      const overlapLen = Math.min(sMax, wMax) - Math.max(sMin, wMin);
      if (overlapLen >= (sMax - sMin) * 0.5) return true;
    }
    if (!isHoriz && wVert && Math.abs(seg.x1 - w.x1) < WALL_THRESHOLD) {
      const sMin = Math.min(seg.y1, seg.y2);
      const sMax = Math.max(seg.y1, seg.y2);
      const wMin = Math.min(w.y1, w.y2);
      const wMax = Math.max(w.y1, w.y2);
      const overlapLen = Math.min(sMax, wMax) - Math.max(sMin, wMin);
      if (overlapLen >= (sMax - sMin) * 0.5) return true;
    }
  }
  return false;
}

/** Return new wall segments that don't have existing walls */
export function missingWalls(furniture: Furniture[], walls: Wall[]): Seg[] {
  if (furniture.length === 0) return [];
  const edges = computeSectionEdges(furniture);
  return edges.filter((seg) => !segmentCovered(seg, walls));
}
