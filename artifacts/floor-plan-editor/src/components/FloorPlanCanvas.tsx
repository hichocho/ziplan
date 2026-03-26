import { useRef, useEffect, useCallback, useState } from "react";
import { useFloorPlanStore, Wall, Furniture, Label, unitFactor } from "../store/floorPlanStore";
import {
  snapToPoints,
  snapAngle,
  distance,
  isNearWall,
  isNearFurniture,
} from "../lib/snapUtils";
import ContextMenu from "./ContextMenu";
import { nanoid } from "../lib/nanoid";

interface Rect { x: number; y: number; w: number; h: number }

// ── Group magnetic snap helpers ────────────────────────────────────────────
const GROUP_SNAP_THRESHOLD = 20; // world-space pixels

type InitPos =
  | { kind: "f"; x: number; y: number; w: number; h: number }
  | { kind: "w"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "l"; x: number; y: number; text: string; fontSize: number };

interface GroupDragData {
  memberIds: string[];
  initPositions: Record<string, InitPos>;
  otherBBoxes: Array<{ minX: number; minY: number; maxX: number; maxY: number }>;
  originX: number;
  originY: number;
}

interface SnapResult {
  corrX: number; corrY: number;
  guideX?: number; guideY?: number;
}

function computeGroupBBoxFromInits(
  memberIds: string[],
  inits: Record<string, InitPos>,
  dx: number, dy: number
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const mid of memberIds) {
    const ip = inits[mid];
    if (!ip) continue;
    if (ip.kind === "f") {
      minX = Math.min(minX, ip.x + dx);
      minY = Math.min(minY, ip.y + dy);
      maxX = Math.max(maxX, ip.x + dx + ip.w);
      maxY = Math.max(maxY, ip.y + dy + ip.h);
    } else if (ip.kind === "w") {
      minX = Math.min(minX, ip.x1 + dx, ip.x2 + dx);
      minY = Math.min(minY, ip.y1 + dy, ip.y2 + dy);
      maxX = Math.max(maxX, ip.x1 + dx, ip.x2 + dx);
      maxY = Math.max(maxY, ip.y1 + dy, ip.y2 + dy);
    } else {
      const hw = (ip.text.length * ip.fontSize * 0.55) / 2 + 8;
      const hh = ip.fontSize / 2 + 6;
      minX = Math.min(minX, ip.x + dx - hw);
      minY = Math.min(minY, ip.y + dy - hh);
      maxX = Math.max(maxX, ip.x + dx + hw);
      maxY = Math.max(maxY, ip.y + dy + hh);
    }
  }
  return { minX, minY, maxX, maxY };
}

function findGroupSnap(
  dbb: { minX: number; minY: number; maxX: number; maxY: number },
  targets: Array<{ minX: number; minY: number; maxX: number; maxY: number }>,
  threshold: number
): SnapResult {
  let corrX = 0, corrY = 0;
  let guideX: number | undefined, guideY: number | undefined;
  let minDX = threshold + 1, minDY = threshold + 1;

  for (const t of targets) {
    const xCandidates = [
      { diff: t.minX - dbb.maxX, pos: t.minX },  // attach right→left
      { diff: t.maxX - dbb.minX, pos: t.maxX },  // attach left→right
      { diff: t.minX - dbb.minX, pos: t.minX },  // align left edges
      { diff: t.maxX - dbb.maxX, pos: t.maxX },  // align right edges
    ];
    for (const { diff, pos } of xCandidates) {
      if (Math.abs(diff) < minDX) { minDX = Math.abs(diff); corrX = diff; guideX = pos; }
    }
    const yCandidates = [
      { diff: t.minY - dbb.maxY, pos: t.minY },  // attach bottom→top
      { diff: t.maxY - dbb.minY, pos: t.maxY },  // attach top→bottom
      { diff: t.minY - dbb.minY, pos: t.minY },  // align top edges
      { diff: t.maxY - dbb.maxY, pos: t.maxY },  // align bottom edges
    ];
    for (const { diff, pos } of yCandidates) {
      if (Math.abs(diff) < minDY) { minDY = Math.abs(diff); corrY = diff; guideY = pos; }
    }
  }
  return {
    corrX: minDX <= threshold ? corrX : 0,
    corrY: minDY <= threshold ? corrY : 0,
    guideX: minDX <= threshold ? guideX : undefined,
    guideY: minDY <= threshold ? guideY : undefined,
  };
}
// ── End group snap helpers ─────────────────────────────────────────────────

function normalizeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

function wallInRect(wall: Wall, rect: Rect): boolean {
  const minX = rect.x, maxX = rect.x + rect.w;
  const minY = rect.y, maxY = rect.y + rect.h;
  return (
    Math.min(wall.x1, wall.x2) >= minX &&
    Math.max(wall.x1, wall.x2) <= maxX &&
    Math.min(wall.y1, wall.y2) >= minY &&
    Math.max(wall.y1, wall.y2) <= maxY
  );
}

function furnitureInRect(f: Furniture, rect: Rect): boolean {
  const minX = rect.x, maxX = rect.x + rect.w;
  const minY = rect.y, maxY = rect.y + rect.h;
  return f.x >= minX && f.x + f.width <= maxX && f.y >= minY && f.y + f.height <= maxY;
}

function getLabelBounds(l: { x: number; y: number; text: string; fontSize: number }, zoom: number) {
  const charW = l.fontSize * 0.6;
  const w = l.text.length * charW + 16 / zoom;
  const h = l.fontSize + 10 / zoom;
  return { x: l.x - w / 2, y: l.y - h / 2, w, h };
}

function isNearLabel(wx: number, wy: number, l: { x: number; y: number; text: string; fontSize: number }, zoom: number): boolean {
  const b = getLabelBounds(l, zoom);
  return wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h;
}

function labelInRect(l: { x: number; y: number; text: string; fontSize: number }, rect: Rect, zoom: number): boolean {
  const b = getLabelBounds(l, zoom);
  return b.x >= rect.x && b.x + b.w <= rect.x + rect.w && b.y >= rect.y && b.y + b.h <= rect.y + rect.h;
}

interface CanvasProps {
  fitToViewRef?: React.MutableRefObject<(() => void) | null>;
}

export default function FloorPlanCanvas({ fitToViewRef }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    walls,
    furniture,
    labels,
    groups,
    activeTool,
    gridEnabled,
    gridSize,
    backgroundImage,
    backgroundOpacity,
    backgroundFlipped,
    backgroundOffsetX,
    backgroundOffsetY,
    setBackgroundOffset,
    scale,
    selectedObjectIds,
    addWall,
    addFurniture,
    addLabel,
    updateWall,
    updateFurniture,
    updateLabel,
    setSelectedObjectId,
    setSelectedObjectIds,
    toggleSelectedObjectId,
    removeWall,
    removeFurniture,
    removeLabel,
    deleteSelected,
    undo,
    redo,
    groupSelected,
    ungroupSelected,
    scaleUnit,
    setActiveTool,
    setScale,
  } = useFloorPlanStore();

  const uFactor = unitFactor(scaleUnit);

  const isSelected = useCallback((id: string) => selectedObjectIds.includes(id), [selectedObjectIds]);

  const [drawingWall, setDrawingWall] = useState<{ x1: number; y1: number } | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  // Marquee (drag-to-select) state
  const [marquee, setMarquee] = useState<{ startX: number; startY: number; endX: number; endY: number } | null>(null);
  const isMarqueeRef = useRef(false);

  // Dragging objects
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // Panning
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [panStartOffset, setPanStartOffset] = useState({ x: 0, y: 0 });

  const [shiftHeld, setShiftHeld] = useState(false);

  // Wall endpoint drag
  const [dragTarget, setDragTarget] = useState<{
    type: "wall-endpoint";
    wallId: string;
    endpoint: "start" | "end";
  } | null>(null);

  // Furniture resize
  const [resizingFurniture, setResizingFurniture] = useState<{
    id: string;
    origW: number;
    origH: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Context menu
  const [contextMenu, setContextMenu] = useState<{
    x: number; y: number; type: "wall" | "furniture" | "canvas"; id: string;
  } | null>(null);

  // Right-click drag to move wall(s)
  const [rightDragWallId, setRightDragWallId] = useState<string | null>(null);
  const [rightDragStart, setRightDragStart] = useState({ x: 0, y: 0 });
  const rightDidDragRef = useRef(false); // true if mouse moved enough to count as drag

  // Background image drag state
  const [isDraggingBg, setIsDraggingBg] = useState(false);
  const [bgDragStart, setBgDragStart] = useState({ wx: 0, wy: 0, ox: 0, oy: 0 });

  // Group magnetic snap
  const groupDragRef = useRef<GroupDragData | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number } | null>(null);

  // Copy/paste clipboard (in-memory only)
  const clipboardRef = useRef<{ walls: Wall[]; furniture: Furniture[]; labels: Label[] } | null>(null);

  // Text tool: pending placement popup
  const [textPlacement, setTextPlacement] = useState<{ wx: number; wy: number; screenX: number; screenY: number } | null>(null);
  const [textPlacementValue, setTextPlacementValue] = useState("");
  const textPlacementInputRef = useRef<HTMLInputElement>(null);

  // Label inline edit (double-click)
  const [labelEdit, setLabelEdit] = useState<{ id: string; screenX: number; screenY: number; value: string } | null>(null);
  const labelEditInputRef = useRef<HTMLInputElement>(null);

  // Inline wall length edit
  const [wallLengthEdit, setWallLengthEdit] = useState<{
    wallId: string; screenX: number; screenY: number; currentLength: string; scaleMode: boolean;
  } | null>(null);
  const wallLengthInputRef = useRef<HTMLInputElement>(null);

  const bgImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (backgroundImage) {
      const img = new Image();
      img.onload = () => { bgImageRef.current = img; draw(); };
      img.src = backgroundImage;
    } else {
      bgImageRef.current = null;
      draw();
    }
  }, [backgroundImage]);

  const toWorld = useCallback(
    (cx: number, cy: number) => ({ x: (cx - panOffset.x) / zoom, y: (cy - panOffset.y) / zoom }),
    [zoom, panOffset]
  );

  const getCanvasPos = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement> | MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    },
    []
  );

  const drawGrid = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (!gridEnabled) return;
      ctx.save();
      ctx.strokeStyle = "rgba(180,180,200,0.35)";
      ctx.lineWidth = 0.5;
      const gs = gridSize * zoom;
      const startX = panOffset.x % gs;
      const startY = panOffset.y % gs;
      for (let x = startX; x < w; x += gs) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = startY; y < h; y += gs) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.restore();
    },
    [gridEnabled, gridSize, zoom, panOffset]
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f8f9fa";
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h);

    if (bgImageRef.current) {
      ctx.save();
      ctx.globalAlpha = backgroundOpacity;
      const img = bgImageRef.current;
      const imgAspect = img.width / img.height;
      const canvasAspect = w / h;
      // Base size fits the canvas at zoom=1, then scale with zoom
      let baseW = w, baseH = h;
      if (imgAspect > canvasAspect) baseH = baseW / imgAspect;
      else baseW = baseH * imgAspect;
      const drawW = baseW * zoom;
      const drawH = baseH * zoom;
      const bx = panOffset.x + backgroundOffsetX * zoom;
      const by = panOffset.y + backgroundOffsetY * zoom;
      if (backgroundFlipped) {
        ctx.translate(bx + drawW, by);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, drawW, drawH);
      } else {
        ctx.drawImage(img, bx, by, drawW, drawH);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    ctx.save();
    ctx.translate(panOffset.x, panOffset.y);
    ctx.scale(zoom, zoom);

    // Draw walls
    for (const wall of walls) {
      const sel = isSelected(wall.id);
      ctx.save();
      ctx.strokeStyle = sel ? "#3b82f6" : "#1e293b";
      ctx.lineWidth = (wall.thickness || 8) / zoom;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1);
      ctx.lineTo(wall.x2, wall.y2);
      ctx.stroke();

      if (sel) {
        for (const pt of [{ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }]) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 6 / zoom, 0, Math.PI * 2);
          ctx.fillStyle = "#3b82f6";
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 2 / zoom;
          ctx.stroke();
        }
      }

      const len = distance(wall.x1, wall.y1, wall.x2, wall.y2) * scale * uFactor;
      const mx = (wall.x1 + wall.x2) / 2;
      const my = (wall.y1 + wall.y2) / 2;
      const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.fillStyle = sel ? "#3b82f6" : "#64748b";
      ctx.font = `${11 / zoom}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(`${len.toFixed(2)}${scaleUnit}`, 0, -6 / zoom);
      ctx.restore();
      ctx.restore();
    }

    // Draw furniture
    for (const f of furniture) {
      const sel = isSelected(f.id);
      ctx.save();
      ctx.translate(f.x + f.width / 2, f.y + f.height / 2);
      ctx.rotate((f.rotation * Math.PI) / 180);
      ctx.translate(-f.width / 2, -f.height / 2);
      ctx.fillStyle = sel ? "rgba(59,130,246,0.18)" : "rgba(100,116,139,0.12)";
      ctx.strokeStyle = sel ? "#3b82f6" : "#475569";
      ctx.lineWidth = (sel ? 2 : 1.5) / zoom;
      ctx.fillRect(0, 0, f.width, f.height);
      ctx.strokeRect(0, 0, f.width, f.height);
      ctx.fillStyle = sel ? "#3b82f6" : "#334155";
      ctx.font = `${11 / zoom}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(f.label || "Furniture", f.width / 2, f.height / 2);
      if (sel) {
        const hs = 8 / zoom;
        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(f.width - hs / 2, f.height - hs / 2, hs, hs);
      }
      ctx.restore();
    }

    // Draw text labels
    for (const lbl of labels) {
      const sel = isSelected(lbl.id);
      const bounds = getLabelBounds(lbl, zoom);
      ctx.save();
      // Background pill
      ctx.fillStyle = sel ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.85)";
      ctx.strokeStyle = sel ? "#6366f1" : "rgba(100,116,139,0.4)";
      ctx.lineWidth = (sel ? 2 : 1) / zoom;
      const r = 4 / zoom;
      ctx.beginPath();
      ctx.moveTo(bounds.x + r, bounds.y);
      ctx.lineTo(bounds.x + bounds.w - r, bounds.y);
      ctx.arcTo(bounds.x + bounds.w, bounds.y, bounds.x + bounds.w, bounds.y + r, r);
      ctx.lineTo(bounds.x + bounds.w, bounds.y + bounds.h - r);
      ctx.arcTo(bounds.x + bounds.w, bounds.y + bounds.h, bounds.x + bounds.w - r, bounds.y + bounds.h, r);
      ctx.lineTo(bounds.x + r, bounds.y + bounds.h);
      ctx.arcTo(bounds.x, bounds.y + bounds.h, bounds.x, bounds.y + bounds.h - r, r);
      ctx.lineTo(bounds.x, bounds.y + r);
      ctx.arcTo(bounds.x, bounds.y, bounds.x + r, bounds.y, r);
      ctx.closePath();
      ctx.fill();
      if (sel) ctx.setLineDash([3 / zoom, 2 / zoom]);
      ctx.stroke();
      ctx.setLineDash([]);
      // Text
      ctx.fillStyle = lbl.color || "#1e293b";
      ctx.font = `bold ${lbl.fontSize / zoom}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl.text, lbl.x, lbl.y);
      ctx.restore();
    }

    // Draw wall preview while drawing
    if (drawingWall) {
      let ex = mousePos.x, ey = mousePos.y;
      if (shiftHeld) {
        const { dx, dy } = snapAngle(ex - drawingWall.x1, ey - drawingWall.y1);
        ex = drawingWall.x1 + dx;
        ey = drawingWall.y1 + dy;
      }
      const snapRes = snapToPoints(ex, ey, walls, gridSize, gridEnabled, undefined, furniture);
      const { x: sx, y: sy, snapType, axisGuideX, axisGuideY } = snapRes;
      const isFurnSnap = snapType === "furniture-corner" || snapType === "furniture-edge";

      ctx.save();

      // Axis guide lines — world coords (canvas is already in zoom/pan transform)
      if (axisGuideX !== undefined) {
        const worldTop = -panOffset.y / zoom;
        const worldBottom = (canvas.height - panOffset.y) / zoom;
        ctx.strokeStyle = "rgba(34,197,94,0.6)";
        ctx.lineWidth = 1 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(axisGuideX, worldTop);
        ctx.lineTo(axisGuideX, worldBottom);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (axisGuideY !== undefined) {
        const worldLeft = -panOffset.x / zoom;
        const worldRight = (canvas.width - panOffset.x) / zoom;
        ctx.strokeStyle = "rgba(34,197,94,0.6)";
        ctx.lineWidth = 1 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(worldLeft, axisGuideY);
        ctx.lineTo(worldRight, axisGuideY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Wall preview line
      ctx.strokeStyle = isFurnSnap ? "#16a34a" : "#3b82f6";
      ctx.lineWidth = 8 / zoom;
      ctx.lineCap = "round";
      ctx.setLineDash([8 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(drawingWall.x1, drawingWall.y1);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Endpoint indicator
      if (snapType === "furniture-corner") {
        // Green diamond for corner snap
        const r = 7 / zoom;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#16a34a";
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5 / zoom;
        ctx.fillRect(-r / 1.41, -r / 1.41, r * 1.41, r * 1.41);
        ctx.strokeRect(-r / 1.41, -r / 1.41, r * 1.41, r * 1.41);
        ctx.restore();
      } else if (snapType === "furniture-edge") {
        // Green circle with crosshair for edge midpoint snap
        const r = 6 / zoom;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#16a34a";
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5 / zoom;
        ctx.stroke();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5 / zoom;
        ctx.beginPath();
        ctx.moveTo(sx - r, sy); ctx.lineTo(sx + r, sy);
        ctx.moveTo(sx, sy - r); ctx.lineTo(sx, sy + r);
        ctx.stroke();
      } else if (axisGuideX !== undefined || axisGuideY !== undefined) {
        // Green circle for axis-aligned snap
        const r = 5 / zoom;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#22c55e";
        ctx.fill();
      } else {
        // Default blue circle
        ctx.beginPath();
        ctx.arc(sx, sy, 6 / zoom, 0, Math.PI * 2);
        ctx.fillStyle = "#3b82f6";
        ctx.fill();
      }

      ctx.restore();
    }

    // Draw group bounding boxes (world space) — purple dashed rect around grouped items
    for (const group of groups) {
      const hasSelectedMember = group.memberIds.some((mid) => selectedObjectIds.includes(mid));
      if (!hasSelectedMember) continue;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const mid of group.memberIds) {
        const f = furniture.find((f) => f.id === mid);
        if (f) { minX = Math.min(minX, f.x); minY = Math.min(minY, f.y); maxX = Math.max(maxX, f.x + f.width); maxY = Math.max(maxY, f.y + f.height); }
        const w = walls.find((w) => w.id === mid);
        if (w) { minX = Math.min(minX, w.x1, w.x2); minY = Math.min(minY, w.y1, w.y2); maxX = Math.max(maxX, w.x1, w.x2); maxY = Math.max(maxY, w.y1, w.y2); }
        const l = labels.find((l) => l.id === mid);
        if (l) { const b = getLabelBounds(l, zoom); minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h); }
      }
      if (!isFinite(minX)) continue;
      const PAD = 10 / zoom;
      ctx.save();
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([7 / zoom, 3 / zoom]);
      ctx.strokeRect(minX - PAD, minY - PAD, maxX - minX + PAD * 2, maxY - minY + PAD * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(124,58,237,0.06)";
      ctx.fillRect(minX - PAD, minY - PAD, maxX - minX + PAD * 2, maxY - minY + PAD * 2);
      ctx.fillStyle = "#7c3aed";
      ctx.font = `bold ${10 / zoom}px Inter, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("그룹", minX - PAD + 2 / zoom, minY - PAD - 2 / zoom);
      ctx.restore();
    }

    ctx.restore();

    // Draw magnetic snap guide lines (screen space)
    if (snapGuides) {
      ctx.save();
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      if (snapGuides.x !== undefined) {
        const sx = snapGuides.x * zoom + panOffset.x;
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, canvas.height); ctx.stroke();
      }
      if (snapGuides.y !== undefined) {
        const sy = snapGuides.y * zoom + panOffset.y;
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(canvas.width, sy); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Draw marquee selection rectangle (in screen space)
    if (marquee) {
      const rect = normalizeRect(
        marquee.startX * zoom + panOffset.x,
        marquee.startY * zoom + panOffset.y,
        marquee.endX * zoom + panOffset.x,
        marquee.endY * zoom + panOffset.y
      );
      ctx.save();
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.fillStyle = "rgba(59,130,246,0.08)";
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.setLineDash([]);
      ctx.restore();
    }
  }, [
    walls, furniture, labels, groups, drawingWall, mousePos, shiftHeld, panOffset, zoom,
    gridEnabled, gridSize, backgroundOpacity, backgroundFlipped, backgroundOffsetX, backgroundOffsetY, selectedObjectIds, scale,
    drawGrid, marquee, isSelected, snapGuides,
  ]);

  useEffect(() => { draw(); }, [draw]);

  // Expose fitToView via ref
  useEffect(() => {
    if (!fitToViewRef) return;
    fitToViewRef.current = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      const PADDING = 60;

      // Collect all points from walls and furniture
      const points: { x: number; y: number }[] = [];
      for (const w of walls) {
        points.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
      }
      for (const f of furniture) {
        points.push({ x: f.x, y: f.y }, { x: f.x + f.width, y: f.y + f.height });
      }
      for (const l of labels) {
        points.push({ x: l.x, y: l.y });
      }

      if (points.length === 0) {
        // Nothing to fit — reset to origin
        setPanOffset({ x: cw / 2, y: ch / 2 });
        setZoom(1);
        return;
      }

      const minX = Math.min(...points.map((p) => p.x));
      const maxX = Math.max(...points.map((p) => p.x));
      const minY = Math.min(...points.map((p) => p.y));
      const maxY = Math.max(...points.map((p) => p.y));
      const bw = maxX - minX || 1;
      const bh = maxY - minY || 1;

      const newZoom = Math.min(
        (cw - PADDING * 2) / bw,
        (ch - PADDING * 2) / bh,
        5
      );
      const newPanX = (cw - bw * newZoom) / 2 - minX * newZoom;
      const newPanY = (ch - bh * newZoom) / 2 - minY * newZoom;
      setZoom(newZoom);
      setPanOffset({ x: newPanX, y: newPanY });
    };
  }, [fitToViewRef, walls, furniture]);

  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      draw();
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [draw]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Shift") setShiftHeld(true);
      if (e.key === "Escape") {
        setDrawingWall(null);
        setSelectedObjectIds([]);
        setWallLengthEdit(null);
        setMarquee(null);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && document.activeElement === document.body) {
        deleteSelected();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
      if (e.key === "h" || e.key === "H") {
        if (document.activeElement === document.body || (document.activeElement as HTMLElement)?.tagName === "CANVAS") {
          fitToViewRef?.current?.();
        }
      }
      // Ctrl+G: group / Ctrl+Shift+G: ungroup
      if ((e.ctrlKey || e.metaKey) && e.key === "g") {
        e.preventDefault();
        const activeTag = (document.activeElement as HTMLElement)?.tagName;
        if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
        if (e.shiftKey) {
          useFloorPlanStore.getState().ungroupSelected();
        } else {
          useFloorPlanStore.getState().groupSelected();
        }
        return;
      }
      // Copy: Ctrl+C
      if ((e.ctrlKey || e.metaKey) && e.key === "c") {
        const activeTag = (document.activeElement as HTMLElement)?.tagName;
        if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
        const ids = useFloorPlanStore.getState().selectedObjectIds;
        const state = useFloorPlanStore.getState();
        clipboardRef.current = {
          walls: state.walls.filter((w) => ids.includes(w.id)).map((w) => ({ ...w })),
          furniture: state.furniture.filter((f) => ids.includes(f.id)).map((f) => ({ ...f })),
          labels: state.labels.filter((l) => ids.includes(l.id)).map((l) => ({ ...l })),
        };
      }
      // Paste: Ctrl+V
      if ((e.ctrlKey || e.metaKey) && e.key === "v") {
        const activeTag = (document.activeElement as HTMLElement)?.tagName;
        if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
        const cb = clipboardRef.current;
        if (!cb || (cb.walls.length === 0 && cb.furniture.length === 0)) return;
        e.preventDefault();
        const offset = 30; // world-unit offset for paste
        const newIds: string[] = [];
        const { addWall: aw, addFurniture: af } = useFloorPlanStore.getState();
        for (const w of cb.walls) {
          const id = nanoid();
          newIds.push(id);
          aw({ ...w, id, x1: w.x1 + offset, y1: w.y1 + offset, x2: w.x2 + offset, y2: w.y2 + offset });
        }
        for (const f of cb.furniture) {
          const id = nanoid();
          newIds.push(id);
          af({ ...f, id, x: f.x + offset, y: f.y + offset });
        }
        const { addLabel: albl } = useFloorPlanStore.getState();
        for (const l of (cb.labels || [])) {
          const id = nanoid();
          newIds.push(id);
          albl({ ...l, id, x: l.x + offset, y: l.y + offset });
        }
        useFloorPlanStore.getState().setSelectedObjectIds(newIds);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => { if (e.key === "Shift") setShiftHeld(false); };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => { window.removeEventListener("keydown", handleKeyDown); window.removeEventListener("keyup", handleKeyUp); };
  }, [deleteSelected, setSelectedObjectIds, undo, redo, fitToViewRef]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button === 1) {
        setIsPanning(true);
        setPanStart({ x: e.clientX, y: e.clientY });
        setPanStartOffset({ ...panOffset });
        return;
      }
      if (e.button === 2) {
        // Right-click: check if over a wall to start right-drag-move
        const cp2 = getCanvasPos(e);
        const wp2 = toWorld(cp2.x, cp2.y);
        for (const wall of [...walls].reverse()) {
          if (isNearWall(wp2.x, wp2.y, wall, 10 / zoom)) {
            // Select the wall if not already selected
            if (!selectedObjectIds.includes(wall.id)) setSelectedObjectId(wall.id);
            setRightDragWallId(wall.id);
            setRightDragStart({ x: wp2.x, y: wp2.y });
            rightDidDragRef.current = false;
            return;
          }
        }
        return;
      }

      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);

      setContextMenu(null);
      setWallLengthEdit(null);
      setLabelEdit(null);

      if (activeTool === "text") {
        // Place a text label: show input popup at click position
        const screenPos = getCanvasPos(e);
        setTextPlacement({ wx: wp.x, wy: wp.y, screenX: screenPos.x, screenY: screenPos.y });
        setTextPlacementValue("");
        setTimeout(() => textPlacementInputRef.current?.focus(), 30);
        return;
      }

      if (activeTool === "wall") {
        if (!drawingWall) {
          const { x, y } = snapToPoints(wp.x, wp.y, walls, gridSize, gridEnabled, undefined, furniture);
          setDrawingWall({ x1: x, y1: y });
        } else {
          let ex = wp.x, ey = wp.y;
          if (shiftHeld) {
            const { dx, dy } = snapAngle(ex - drawingWall.x1, ey - drawingWall.y1);
            ex = drawingWall.x1 + dx;
            ey = drawingWall.y1 + dy;
          }
          const { x: sx, y: sy } = snapToPoints(ex, ey, walls, gridSize, gridEnabled, undefined, furniture);
          addWall({ id: nanoid(), x1: drawingWall.x1, y1: drawingWall.y1, x2: sx, y2: sy, thickness: 8 });
          setDrawingWall({ x1: sx, y1: sy });
        }
        return;
      }

      if (activeTool === "select") {
        // Helper: snapshot dragged items for magnetic snapping
        const captureGroupDrag = (memberId: string, ox: number, oy: number) => {
          const grp = groups.find((g) => g.memberIds.includes(memberId));

          // IDs that will move together
          const dragIds: string[] = grp
            ? grp.memberIds
            : selectedObjectIds.includes(memberId)
            ? [...selectedObjectIds]
            : [memberId];

          // Record initial positions for absolute positioning
          const inits: Record<string, InitPos> = {};
          for (const mid of dragIds) {
            const mf = furniture.find((x) => x.id === mid);
            if (mf) { inits[mid] = { kind: "f", x: mf.x, y: mf.y, w: mf.width, h: mf.height }; continue; }
            const mw = walls.find((x) => x.id === mid);
            if (mw) { inits[mid] = { kind: "w", x1: mw.x1, y1: mw.y1, x2: mw.x2, y2: mw.y2 }; continue; }
            const ml = labels.find((x) => x.id === mid);
            if (ml) { inits[mid] = { kind: "l", x: ml.x, y: ml.y, text: ml.text, fontSize: ml.fontSize }; }
          }

          // Snap targets: other groups OR other furniture sections
          let otherBBoxes: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];
          if (grp) {
            // Group drag: snap against other groups' bboxes
            otherBBoxes = groups
              .filter((g) => g.id !== grp.id)
              .map((g) => {
                let mnX = Infinity, mnY = Infinity, mxX = -Infinity, mxY = -Infinity;
                for (const mid of g.memberIds) {
                  const f2 = furniture.find((x) => x.id === mid);
                  if (f2) { mnX = Math.min(mnX, f2.x); mnY = Math.min(mnY, f2.y); mxX = Math.max(mxX, f2.x + f2.width); mxY = Math.max(mxY, f2.y + f2.height); }
                  const w2 = walls.find((x) => x.id === mid);
                  if (w2) { mnX = Math.min(mnX, w2.x1, w2.x2); mnY = Math.min(mnY, w2.y1, w2.y2); mxX = Math.max(mxX, w2.x1, w2.x2); mxY = Math.max(mxY, w2.y1, w2.y2); }
                  const l2 = labels.find((x) => x.id === mid);
                  if (l2) { const hw = (l2.text.length * l2.fontSize * 0.55) / 2 + 8; const hh = l2.fontSize / 2 + 6; mnX = Math.min(mnX, l2.x - hw); mnY = Math.min(mnY, l2.y - hh); mxX = Math.max(mxX, l2.x + hw); mxY = Math.max(mxY, l2.y + hh); }
                }
                return { minX: mnX, minY: mnY, maxX: mxX, maxY: mxY };
              })
              .filter((bb) => isFinite(bb.minX));
          } else {
            // Individual section drag: snap against every other furniture section
            otherBBoxes = furniture
              .filter((f) => !dragIds.includes(f.id))
              .map((f) => ({ minX: f.x, minY: f.y, maxX: f.x + f.width, maxY: f.y + f.height }));
          }

          groupDragRef.current = { memberIds: dragIds, initPositions: inits, otherBBoxes, originX: ox, originY: oy };
        };

        // Check labels first
        for (const lbl of [...labels].reverse()) {
          if (isNearLabel(wp.x, wp.y, lbl, zoom)) {
            if (e.shiftKey) {
              toggleSelectedObjectId(lbl.id);
              groupDragRef.current = null;
            } else {
              if (!isSelected(lbl.id)) {
                const grp = groups.find((g) => g.memberIds.includes(lbl.id));
                if (grp) setSelectedObjectIds(grp.memberIds);
                else setSelectedObjectId(lbl.id);
              }
              captureGroupDrag(lbl.id, wp.x, wp.y);
            }
            setIsDragging(true);
            setDragStart({ x: wp.x, y: wp.y });
            setDragOffset({ x: wp.x - lbl.x, y: wp.y - lbl.y });
            return;
          }
        }

        // Check furniture first (reverse order for z-order)
        for (const f of [...furniture].reverse()) {
          if (isNearFurniture(wp.x, wp.y, f)) {
            if (e.shiftKey) {
              toggleSelectedObjectId(f.id);
              groupDragRef.current = null;
            } else {
              if (!isSelected(f.id)) {
                const grp = groups.find((g) => g.memberIds.includes(f.id));
                if (grp) setSelectedObjectIds(grp.memberIds);
                else setSelectedObjectId(f.id);
              }
              captureGroupDrag(f.id, wp.x, wp.y);
            }

            // Check resize handle
            const hs = 8 / zoom;
            const cos = Math.cos((f.rotation * Math.PI) / 180);
            const sin = Math.sin((f.rotation * Math.PI) / 180);
            const cx = f.x + f.width / 2, cy = f.y + f.height / 2;
            const seWorldX = cx + (f.width / 2) * cos - (f.height / 2) * sin;
            const seWorldY = cy + (f.width / 2) * sin + (f.height / 2) * cos;
            if (Math.abs(wp.x - seWorldX) < hs * 2 && Math.abs(wp.y - seWorldY) < hs * 2) {
              setResizingFurniture({ id: f.id, origW: f.width, origH: f.height, origX: f.x, origY: f.y });
              groupDragRef.current = null;
              return;
            }

            setIsDragging(true);
            setDragStart({ x: wp.x, y: wp.y });
            setDragOffset({ x: wp.x - f.x, y: wp.y - f.y });
            return;
          }
        }

        // Check walls
        for (const wall of [...walls].reverse()) {
          const eps = 6 / zoom;
          if (distance(wp.x, wp.y, wall.x1, wall.y1) < eps) {
            if (!e.shiftKey) {
              const grp = groups.find((g) => g.memberIds.includes(wall.id));
              if (grp) setSelectedObjectIds(grp.memberIds);
              else setSelectedObjectId(wall.id);
            } else toggleSelectedObjectId(wall.id);
            groupDragRef.current = null;
            setDragTarget({ type: "wall-endpoint", wallId: wall.id, endpoint: "start" });
            return;
          }
          if (distance(wp.x, wp.y, wall.x2, wall.y2) < eps) {
            if (!e.shiftKey) {
              const grp = groups.find((g) => g.memberIds.includes(wall.id));
              if (grp) setSelectedObjectIds(grp.memberIds);
              else setSelectedObjectId(wall.id);
            } else toggleSelectedObjectId(wall.id);
            groupDragRef.current = null;
            setDragTarget({ type: "wall-endpoint", wallId: wall.id, endpoint: "end" });
            return;
          }
          if (isNearWall(wp.x, wp.y, wall, 8 / zoom)) {
            if (e.shiftKey) {
              toggleSelectedObjectId(wall.id);
              groupDragRef.current = null;
            } else {
              if (!isSelected(wall.id)) {
                const grp = groups.find((g) => g.memberIds.includes(wall.id));
                if (grp) setSelectedObjectIds(grp.memberIds);
                else setSelectedObjectId(wall.id);
              }
              captureGroupDrag(wall.id, wp.x, wp.y);
            }
            setIsDragging(true);
            setDragStart({ x: wp.x, y: wp.y });
            return;
          }
        }

        // Clicked on empty space — drag background if present, else marquee
        if (backgroundImage && !e.shiftKey) {
          setIsDraggingBg(true);
          setBgDragStart({ wx: wp.x, wy: wp.y, ox: backgroundOffsetX, oy: backgroundOffsetY });
          setSelectedObjectIds([]);
          return;
        }
        if (!e.shiftKey) setSelectedObjectIds([]);
        isMarqueeRef.current = true;
        setMarquee({ startX: wp.x, startY: wp.y, endX: wp.x, endY: wp.y });
      }
    },
    [
      activeTool, drawingWall, walls, furniture, labels, groups, gridSize, gridEnabled, shiftHeld,
      panOffset, zoom, addWall, setSelectedObjectId, setSelectedObjectIds,
      toggleSelectedObjectId, isSelected, selectedObjectIds, getCanvasPos, toWorld,
      backgroundImage, backgroundOffsetX, backgroundOffsetY,
      addLabel,
    ]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);
      setMousePos(wp);

      if (isPanning) {
        setPanOffset({ x: panStartOffset.x + (e.clientX - panStart.x), y: panStartOffset.y + (e.clientY - panStart.y) });
        return;
      }

      // Background image drag
      if (isDraggingBg) {
        const dx = wp.x - bgDragStart.wx;
        const dy = wp.y - bgDragStart.wy;
        setBackgroundOffset(bgDragStart.ox + dx, bgDragStart.oy + dy);
        return;
      }

      // Right-click drag: move wall(s)
      if (rightDragWallId) {
        const dx = wp.x - rightDragStart.x;
        const dy = wp.y - rightDragStart.y;
        if (!rightDidDragRef.current && (Math.abs(dx) > 3 / zoom || Math.abs(dy) > 3 / zoom)) {
          rightDidDragRef.current = true;
        }
        if (rightDidDragRef.current) {
          setRightDragStart({ x: wp.x, y: wp.y });
          // Move this wall + all other selected walls together
          const idsToMove = selectedObjectIds.includes(rightDragWallId)
            ? selectedObjectIds
            : [rightDragWallId];
          for (const id of idsToMove) {
            const wall = walls.find((w) => w.id === id);
            if (wall) updateWall(wall.id, { x1: wall.x1 + dx, y1: wall.y1 + dy, x2: wall.x2 + dx, y2: wall.y2 + dy });
          }
        }
        return;
      }

      if (isMarqueeRef.current && marquee) {
        setMarquee((prev) => prev ? { ...prev, endX: wp.x, endY: wp.y } : null);
        return;
      }

      if (resizingFurniture) {
        const newW = Math.max(20, wp.x - resizingFurniture.origX);
        const newH = Math.max(20, wp.y - resizingFurniture.origY);
        updateFurniture(resizingFurniture.id, { width: newW, height: newH });
        return;
      }

      if (isDragging && selectedObjectIds.length > 0) {
        const gd = groupDragRef.current;
        if (gd && gd.otherBBoxes.length > 0) {
          // ── Absolute group drag with magnetic snap ──────────────────────
          const rawDx = wp.x - gd.originX;
          const rawDy = wp.y - gd.originY;
          const projBB = computeGroupBBoxFromInits(gd.memberIds, gd.initPositions, rawDx, rawDy);
          const { corrX, corrY, guideX, guideY } = findGroupSnap(projBB, gd.otherBBoxes, GROUP_SNAP_THRESHOLD);
          const finalDx = rawDx + corrX;
          const finalDy = rawDy + corrY;

          for (const mid of gd.memberIds) {
            const ip = gd.initPositions[mid];
            if (!ip) continue;
            if (ip.kind === "f") {
              updateFurniture(mid, { x: ip.x + finalDx, y: ip.y + finalDy });
            } else if (ip.kind === "w") {
              updateWall(mid, { x1: ip.x1 + finalDx, y1: ip.y1 + finalDy, x2: ip.x2 + finalDx, y2: ip.y2 + finalDy });
            } else {
              updateLabel(mid, { x: ip.x + finalDx, y: ip.y + finalDy });
            }
          }
          setSnapGuides(guideX !== undefined || guideY !== undefined ? { x: guideX, y: guideY } : null);
          return;
        }

        // ── Regular drag (no group snap) ────────────────────────────────
        const dx = wp.x - dragStart.x;
        const dy = wp.y - dragStart.y;
        setDragStart({ x: wp.x, y: wp.y });

        for (const id of selectedObjectIds) {
          const f = furniture.find((fi) => fi.id === id);
          if (f) { updateFurniture(f.id, { x: f.x + dx, y: f.y + dy }); }
          const wall = walls.find((w) => w.id === id);
          if (wall) { updateWall(wall.id, { x1: wall.x1 + dx, y1: wall.y1 + dy, x2: wall.x2 + dx, y2: wall.y2 + dy }); }
          const lbl = labels.find((l) => l.id === id);
          if (lbl) { updateLabel(lbl.id, { x: lbl.x + dx, y: lbl.y + dy }); }
        }
        return;
      }

      if (dragTarget) {
        const wall = walls.find((w) => w.id === dragTarget.wallId);
        if (!wall) return;
        const { x, y } = snapToPoints(wp.x, wp.y, walls, gridSize, gridEnabled, [wall.id], furniture);
        if (dragTarget.endpoint === "start") updateWall(wall.id, { x1: x, y1: y });
        else updateWall(wall.id, { x2: x, y2: y });
      }
    },
    [
      isPanning, panStart, panStartOffset, isDragging, selectedObjectIds,
      furniture, walls, labels, dragStart, dragOffset, dragTarget, resizingFurniture,
      marquee, gridSize, gridEnabled, updateFurniture, updateWall, updateLabel, getCanvasPos, toWorld,
      rightDragWallId, rightDragStart, zoom,
      isDraggingBg, bgDragStart, setBackgroundOffset,
    ]
  );

  const handleMouseUp = useCallback(() => {
    if (isMarqueeRef.current && marquee) {
      const rect = normalizeRect(marquee.startX, marquee.startY, marquee.endX, marquee.endY);
      const newIds: string[] = [];
      if (rect.w > 3 || rect.h > 3) {
        for (const wall of walls) { if (wallInRect(wall, rect)) newIds.push(wall.id); }
        for (const f of furniture) { if (furnitureInRect(f, rect)) newIds.push(f.id); }
        for (const l of labels) { if (labelInRect(l, rect, zoom)) newIds.push(l.id); }
        if (shiftHeld) {
          setSelectedObjectIds([...new Set([...selectedObjectIds, ...newIds])]);
        } else {
          setSelectedObjectIds(newIds);
        }
      }
    }
    setIsDragging(false);
    setDragTarget(null);
    setIsPanning(false);
    setResizingFurniture(null);
    isMarqueeRef.current = false;
    setMarquee(null);
    setRightDragWallId(null);
    setIsDraggingBg(false);
    groupDragRef.current = null;
    setSnapGuides(null);
  }, [marquee, walls, furniture, labels, zoom, shiftHeld, selectedObjectIds, setSelectedObjectIds]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();

      // If we dragged with right-click, suppress and don't switch tool
      if (rightDidDragRef.current) {
        rightDidDragRef.current = false;
        setRightDragWallId(null);
        return;
      }

      // Plain right-click → switch to select (move) tool
      setContextMenu(null);
      setActiveTool("select");
    },
    [setActiveTool]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);

      // Double-click on label: edit text
      for (const lbl of [...labels].reverse()) {
        if (isNearLabel(wp.x, wp.y, lbl, zoom)) {
          setSelectedObjectId(lbl.id);
          const screenX = lbl.x * zoom + panOffset.x;
          const screenY = lbl.y * zoom + panOffset.y;
          setLabelEdit({ id: lbl.id, screenX, screenY, value: lbl.text });
          setTimeout(() => { labelEditInputRef.current?.select(); }, 30);
          return;
        }
      }

      for (const wall of [...walls].reverse()) {
        if (isNearWall(wp.x, wp.y, wall, 10 / zoom)) {
          const decimals = scaleUnit === "mm" ? 0 : scaleUnit === "cm" ? 1 : 3;
          const currentLen = (distance(wall.x1, wall.y1, wall.x2, wall.y2) * scale * uFactor).toFixed(decimals);
          const midScreen = {
            x: ((wall.x1 + wall.x2) / 2) * zoom + panOffset.x,
            y: ((wall.y1 + wall.y2) / 2) * zoom + panOffset.y,
          };
          setSelectedObjectId(wall.id);
          // Default to scale-calibration mode when a background floor plan image is loaded
          const defaultScaleMode = backgroundImage != null;
          setWallLengthEdit({ wallId: wall.id, screenX: midScreen.x, screenY: midScreen.y, currentLength: currentLen, scaleMode: defaultScaleMode });
          setTimeout(() => wallLengthInputRef.current?.select(), 30);
          return;
        }
      }

      // Double-click on empty space: snap background image to nearest grid point
      if (backgroundImage && gridEnabled && gridSize > 0) {
        const snappedX = Math.round(backgroundOffsetX / gridSize) * gridSize;
        const snappedY = Math.round(backgroundOffsetY / gridSize) * gridSize;
        setBackgroundOffset(snappedX, snappedY);
      }
    },
    [walls, labels, zoom, panOffset, scale, uFactor, scaleUnit, getCanvasPos, toWorld, setSelectedObjectId,
     backgroundImage, backgroundOffsetX, backgroundOffsetY, gridEnabled, gridSize, setBackgroundOffset]
  );

  const applyWallLengthEdit = useCallback(() => {
    if (!wallLengthEdit) return;
    const wall = walls.find((w) => w.id === wallLengthEdit.wallId);
    if (!wall) { setWallLengthEdit(null); return; }
    const newLenInUnit = parseFloat(wallLengthEdit.currentLength);
    if (isNaN(newLenInUnit) || newLenInUnit <= 0) { setWallLengthEdit(null); return; }

    if (wallLengthEdit.scaleMode) {
      // Calibrate global scale: this wall's pixel length → desired real-world length
      const pixelLen = distance(wall.x1, wall.y1, wall.x2, wall.y2);
      if (pixelLen > 0) {
        const newLenM = newLenInUnit / uFactor;
        const newScale = newLenM / pixelLen;
        setScale(newScale);
      }
    } else {
      // Only resize this wall
      const newLenM = newLenInUnit / uFactor;
      const newPx = newLenM / scale;
      const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
      updateWall(wall.id, { x2: wall.x1 + Math.cos(angle) * newPx, y2: wall.y1 + Math.sin(angle) * newPx });
    }
    setWallLengthEdit(null);
  }, [wallLengthEdit, walls, scale, uFactor, updateWall, setScale]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const cp = getCanvasPos(e);
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const newZoom = Math.min(Math.max(zoom * factor, 0.1), 10);
      const wx = (cp.x - panOffset.x) / zoom;
      const wy = (cp.y - panOffset.y) / zoom;
      setPanOffset({ x: cp.x - wx * newZoom, y: cp.y - wy * newZoom });
      setZoom(newZoom);
    },
    [zoom, panOffset, getCanvasPos]
  );

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-gray-50">
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        style={{
          cursor: activeTool === "wall" || activeTool === "text" ? "crosshair" : isPanning || isDraggingBg ? "grabbing" : isMarqueeRef.current ? "crosshair" : activeTool === "select" && backgroundImage ? "grab" : "default",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onWheel={handleWheel}
      />

      {/* Wall length editor — fixed top-right panel, never overlaps canvas */}
      {wallLengthEdit && (
        <div className="absolute top-3 right-3 z-50">
          <div className={`bg-white rounded-lg shadow-lg border px-3 py-2 w-[200px] ${wallLengthEdit.scaleMode ? "border-violet-300" : "border-blue-300"}`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] text-gray-500 font-medium">벽 길이 ({scaleUnit})</span>
              <div className="flex rounded overflow-hidden border border-gray-200 text-[9px] font-semibold">
                <button
                  className={`px-1.5 py-0.5 transition-colors ${!wallLengthEdit.scaleMode ? "bg-blue-500 text-white" : "text-gray-400 hover:bg-gray-50"}`}
                  onClick={() => setWallLengthEdit((p) => p ? { ...p, scaleMode: false } : null)}
                  title="벽 크기를 입력 길이로 직접 변경"
                >크기변경</button>
                <button
                  className={`px-1.5 py-0.5 transition-colors border-l border-gray-200 ${wallLengthEdit.scaleMode ? "bg-violet-500 text-white" : "text-gray-400 hover:bg-gray-50"}`}
                  onClick={() => setWallLengthEdit((p) => p ? { ...p, scaleMode: true } : null)}
                  title="벽 크기는 그대로, 스케일(비율)만 보정"
                >스케일보정</button>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={wallLengthInputRef}
                autoFocus
                type="number"
                step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                min={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                className={`flex-1 min-w-0 text-sm font-semibold outline-none border-b pb-0.5 bg-transparent ${wallLengthEdit.scaleMode ? "text-violet-700 border-violet-300" : "text-blue-700 border-blue-300"}`}
                value={wallLengthEdit.currentLength}
                onChange={(e) => setWallLengthEdit((prev) => prev ? { ...prev, currentLength: e.target.value } : null)}
                onKeyDown={(e) => { if (e.key === "Enter") applyWallLengthEdit(); if (e.key === "Escape") setWallLengthEdit(null); }}
              />
              <button
                className={`shrink-0 text-[10px] font-semibold text-white px-2 py-1 rounded transition-colors ${wallLengthEdit.scaleMode ? "bg-violet-500 hover:bg-violet-600" : "bg-blue-500 hover:bg-blue-600"}`}
                onClick={applyWallLengthEdit}
              >적용</button>
              <button
                className="shrink-0 text-[10px] text-gray-400 hover:text-gray-600 px-1 py-1"
                onClick={() => setWallLengthEdit(null)}
              >✕</button>
            </div>
            <p className={`text-[9px] mt-1 ${wallLengthEdit.scaleMode ? "text-violet-400" : "text-blue-400"}`}>
              {wallLengthEdit.scaleMode
                ? "벽 크기 고정 → 스케일(1px=?m)만 보정"
                : "스케일 고정 → 벽 크기를 직접 변경"}
            </p>
          </div>
        </div>
      )}

      {/* Multi-select count badge */}
      {selectedObjectIds.length > 1 && !wallLengthEdit && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-blue-500 text-white text-xs font-medium px-3 py-1 rounded-full shadow-md pointer-events-none">
          {selectedObjectIds.length}개 선택됨 · Del로 삭제
        </div>
      )}

      {/* Text placement popup (text tool click) */}
      {textPlacement && (
        <div
          className="absolute z-50 pointer-events-auto"
          style={{ left: Math.min(textPlacement.screenX, (canvasRef.current?.clientWidth ?? 800) - 220), top: Math.min(textPlacement.screenY - 20, (canvasRef.current?.clientHeight ?? 600) - 80) }}
        >
          <div className="bg-white rounded-lg shadow-lg border border-indigo-300 px-3 py-2 w-52">
            <p className="text-[10px] text-gray-400 font-medium mb-1">텍스트 입력 후 Enter</p>
            <div className="flex items-center gap-1.5">
              <input
                ref={textPlacementInputRef}
                className="flex-1 min-w-0 text-sm text-indigo-700 border-b border-indigo-300 outline-none bg-transparent pb-0.5"
                type="text"
                placeholder="예: 방1, 아이방..."
                value={textPlacementValue}
                onChange={(e) => setTextPlacementValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && textPlacementValue.trim()) {
                    addLabel({ id: nanoid(), x: textPlacement.wx, y: textPlacement.wy, text: textPlacementValue.trim(), fontSize: 14, color: "#1e293b" });
                    setTextPlacement(null);
                    setTextPlacementValue("");
                  }
                  if (e.key === "Escape") { setTextPlacement(null); setTextPlacementValue(""); }
                }}
              />
              <button
                className="shrink-0 text-[10px] font-semibold text-white bg-indigo-500 hover:bg-indigo-600 px-2 py-1 rounded transition-colors"
                onClick={() => {
                  if (textPlacementValue.trim()) {
                    addLabel({ id: nanoid(), x: textPlacement.wx, y: textPlacement.wy, text: textPlacementValue.trim(), fontSize: 14, color: "#1e293b" });
                  }
                  setTextPlacement(null);
                  setTextPlacementValue("");
                }}
              >추가</button>
              <button className="shrink-0 text-[10px] text-gray-400 hover:text-gray-600 px-1 py-1" onClick={() => { setTextPlacement(null); setTextPlacementValue(""); }}>✕</button>
            </div>
          </div>
        </div>
      )}

      {/* Label text edit popup (double-click on label) */}
      {labelEdit && (
        <div
          className="absolute z-50 pointer-events-auto"
          style={{ left: Math.min(labelEdit.screenX - 90, (canvasRef.current?.clientWidth ?? 800) - 220), top: Math.min(labelEdit.screenY - 40, (canvasRef.current?.clientHeight ?? 600) - 80) }}
        >
          <div className="bg-white rounded-lg shadow-lg border border-indigo-300 px-3 py-2 w-52">
            <p className="text-[10px] text-gray-400 font-medium mb-1">텍스트 수정</p>
            <div className="flex items-center gap-1.5">
              <input
                ref={labelEditInputRef}
                className="flex-1 min-w-0 text-sm text-indigo-700 border-b border-indigo-300 outline-none bg-transparent pb-0.5"
                type="text"
                value={labelEdit.value}
                onChange={(e) => setLabelEdit((p) => p ? { ...p, value: e.target.value } : null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (labelEdit.value.trim()) updateLabel(labelEdit.id, { text: labelEdit.value.trim() });
                    setLabelEdit(null);
                  }
                  if (e.key === "Escape") setLabelEdit(null);
                }}
              />
              <button
                className="shrink-0 text-[10px] font-semibold text-white bg-indigo-500 hover:bg-indigo-600 px-2 py-1 rounded transition-colors"
                onClick={() => {
                  if (labelEdit.value.trim()) updateLabel(labelEdit.id, { text: labelEdit.value.trim() });
                  setLabelEdit(null);
                }}
              >확인</button>
              <button className="shrink-0 text-[10px] text-gray-400 hover:text-gray-600 px-1 py-1" onClick={() => setLabelEdit(null)}>✕</button>
            </div>
          </div>
        </div>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          type={contextMenu.type}
          id={contextMenu.id}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
