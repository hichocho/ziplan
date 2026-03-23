import { Wall, Furniture } from "../store/floorPlanStore";

const SNAP_THRESHOLD = 10;

export interface SnapPoint {
  x: number;
  y: number;
  type: "endpoint" | "midpoint" | "grid";
}

export function distance(x1: number, y1: number, x2: number, y2: number) {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

export function getSnapPoints(walls: Wall[]): SnapPoint[] {
  const points: SnapPoint[] = [];
  for (const wall of walls) {
    points.push({ x: wall.x1, y: wall.y1, type: "endpoint" });
    points.push({ x: wall.x2, y: wall.y2, type: "endpoint" });
    points.push({
      x: (wall.x1 + wall.x2) / 2,
      y: (wall.y1 + wall.y2) / 2,
      type: "midpoint",
    });
  }
  return points;
}

export function snapToPoints(
  mx: number,
  my: number,
  walls: Wall[],
  gridSize: number,
  gridEnabled: boolean,
  excludeIds?: string[]
): { x: number; y: number; snapped: boolean } {
  const filteredWalls = excludeIds
    ? walls.filter((w) => !excludeIds.includes(w.id))
    : walls;
  const snapPoints = getSnapPoints(filteredWalls);

  for (const sp of snapPoints) {
    if (distance(mx, my, sp.x, sp.y) < SNAP_THRESHOLD) {
      return { x: sp.x, y: sp.y, snapped: true };
    }
  }

  if (gridEnabled) {
    const snappedX = Math.round(mx / gridSize) * gridSize;
    const snappedY = Math.round(my / gridSize) * gridSize;
    return { x: snappedX, y: snappedY, snapped: false };
  }

  return { x: mx, y: my, snapped: false };
}

export function snapAngle(dx: number, dy: number): { dx: number; dy: number } {
  const angle = Math.atan2(dy, dx);
  const snappedAngle = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  const len = Math.sqrt(dx * dx + dy * dy);
  return {
    dx: Math.cos(snappedAngle) * len,
    dy: Math.sin(snappedAngle) * len,
  };
}

export function getWallLength(wall: Wall, scale: number): number {
  const px = distance(wall.x1, wall.y1, wall.x2, wall.y2);
  return px * scale;
}

export function isNearWall(
  mx: number,
  my: number,
  wall: Wall,
  threshold = 8
): boolean {
  const { x1, y1, x2, y2 } = wall;
  const len = distance(x1, y1, x2, y2);
  if (len === 0) return false;
  const t = ((mx - x1) * (x2 - x1) + (my - y1) * (y2 - y1)) / (len * len);
  const tClamped = Math.max(0, Math.min(1, t));
  const px = x1 + tClamped * (x2 - x1);
  const py = y1 + tClamped * (y2 - y1);
  return distance(mx, my, px, py) < threshold;
}

export function isNearFurniture(
  mx: number,
  my: number,
  f: Furniture
): boolean {
  return (
    mx >= f.x && mx <= f.x + f.width && my >= f.y && my <= f.y + f.height
  );
}
