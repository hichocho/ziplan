import { useRef, useEffect, useCallback, useState } from "react";
import { useFloorPlanStore, Wall, Furniture } from "../store/floorPlanStore";
import {
  snapToPoints,
  snapAngle,
  distance,
  isNearWall,
  isNearFurniture,
} from "../lib/snapUtils";
import ContextMenu from "./ContextMenu";
import { nanoid } from "../lib/nanoid";

export default function FloorPlanCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const store = useFloorPlanStore();
  const {
    walls,
    furniture,
    activeTool,
    gridEnabled,
    gridSize,
    backgroundImage,
    backgroundOpacity,
    scale,
    selectedObjectId,
    addWall,
    updateWall,
    updateFurniture,
    setSelectedObjectId,
    removeWall,
    removeFurniture,
  } = store;

  const [drawingWall, setDrawingWall] = useState<{
    x1: number;
    y1: number;
  } | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [panStartOffset, setPanStartOffset] = useState({ x: 0, y: 0 });
  const [shiftHeld, setShiftHeld] = useState(false);
  const [dragTarget, setDragTarget] = useState<{
    type: "wall-endpoint";
    wallId: string;
    endpoint: "start" | "end";
  } | null>(null);
  const [resizingFurniture, setResizingFurniture] = useState<{
    id: string;
    handle: "se";
    origW: number;
    origH: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    type: "wall" | "furniture";
    id: string;
  } | null>(null);

  const [wallLengthEdit, setWallLengthEdit] = useState<{
    wallId: string;
    screenX: number;
    screenY: number;
    currentLength: string;
  } | null>(null);
  const wallLengthInputRef = useRef<HTMLInputElement>(null);

  const bgImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (backgroundImage) {
      const img = new Image();
      img.onload = () => {
        bgImageRef.current = img;
        draw();
      };
      img.src = backgroundImage;
    } else {
      bgImageRef.current = null;
      draw();
    }
  }, [backgroundImage]);

  const toCanvas = useCallback(
    (worldX: number, worldY: number) => ({
      x: worldX * zoom + panOffset.x,
      y: worldY * zoom + panOffset.y,
    }),
    [zoom, panOffset]
  );

  const toWorld = useCallback(
    (cx: number, cy: number) => ({
      x: (cx - panOffset.x) / zoom,
      y: (cy - panOffset.y) / zoom,
    }),
    [zoom, panOffset]
  );

  const getCanvasPos = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement> | MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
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
      for (let x = startX; x < w; x += gs) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = startY; y < h; y += gs) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    },
    [gridEnabled, gridSize, zoom, panOffset]
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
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
      let drawW = w * zoom;
      let drawH = h * zoom;
      if (imgAspect > canvasAspect) {
        drawH = drawW / imgAspect;
      } else {
        drawW = drawH * imgAspect;
      }
      ctx.drawImage(img, panOffset.x, panOffset.y, drawW, drawH);
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    ctx.save();
    ctx.translate(panOffset.x, panOffset.y);
    ctx.scale(zoom, zoom);

    for (const wall of walls) {
      const isSelected = selectedObjectId === wall.id;
      ctx.save();
      ctx.strokeStyle = isSelected ? "#3b82f6" : "#1e293b";
      ctx.lineWidth = (wall.thickness || 8) / zoom;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1);
      ctx.lineTo(wall.x2, wall.y2);
      ctx.stroke();

      if (isSelected) {
        const pts = [
          { x: wall.x1, y: wall.y1 },
          { x: wall.x2, y: wall.y2 },
        ];
        for (const pt of pts) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 6 / zoom, 0, Math.PI * 2);
          ctx.fillStyle = "#3b82f6";
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 2 / zoom;
          ctx.stroke();
        }
      }

      const len = distance(wall.x1, wall.y1, wall.x2, wall.y2) * scale;
      const mx = (wall.x1 + wall.x2) / 2;
      const my = (wall.y1 + wall.y2) / 2;
      const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.fillStyle = isSelected ? "#3b82f6" : "#64748b";
      ctx.font = `${11 / zoom}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(`${len.toFixed(2)}m`, 0, -6 / zoom);
      ctx.restore();
      ctx.restore();
    }

    for (const f of furniture) {
      const isSelected = selectedObjectId === f.id;
      ctx.save();
      ctx.translate(f.x + f.width / 2, f.y + f.height / 2);
      ctx.rotate((f.rotation * Math.PI) / 180);
      ctx.translate(-f.width / 2, -f.height / 2);
      ctx.fillStyle = isSelected
        ? "rgba(59,130,246,0.18)"
        : "rgba(100,116,139,0.12)";
      ctx.strokeStyle = isSelected ? "#3b82f6" : "#475569";
      ctx.lineWidth = (isSelected ? 2 : 1.5) / zoom;
      ctx.fillRect(0, 0, f.width, f.height);
      ctx.strokeRect(0, 0, f.width, f.height);

      ctx.fillStyle = isSelected ? "#3b82f6" : "#334155";
      ctx.font = `${11 / zoom}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(f.label || "Furniture", f.width / 2, f.height / 2);

      if (isSelected) {
        const hs = 8 / zoom;
        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(f.width - hs / 2, f.height - hs / 2, hs, hs);
      }
      ctx.restore();
    }

    if (drawingWall) {
      let ex = mousePos.x;
      let ey = mousePos.y;
      if (shiftHeld) {
        const dx = ex - drawingWall.x1;
        const dy = ey - drawingWall.y1;
        const snapped = snapAngle(dx, dy);
        ex = drawingWall.x1 + snapped.dx;
        ey = drawingWall.y1 + snapped.dy;
      }
      const { x: sx, y: sy } = snapToPoints(
        ex,
        ey,
        walls,
        gridSize,
        gridEnabled
      );
      ctx.save();
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 8 / zoom;
      ctx.lineCap = "round";
      ctx.setLineDash([8 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(drawingWall.x1, drawingWall.y1);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(sx, sy, 6 / zoom, 0, Math.PI * 2);
      ctx.fillStyle = "#3b82f6";
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }, [
    walls,
    furniture,
    drawingWall,
    mousePos,
    shiftHeld,
    panOffset,
    zoom,
    gridEnabled,
    gridSize,
    backgroundOpacity,
    selectedObjectId,
    scale,
    drawGrid,
  ]);

  useEffect(() => {
    draw();
  }, [draw]);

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
        setSelectedObjectId(null);
        setWallLengthEdit(null);
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedObjectId &&
        document.activeElement === document.body
      ) {
        const wall = walls.find((w) => w.id === selectedObjectId);
        if (wall) {
          removeWall(selectedObjectId);
          setSelectedObjectId(null);
        } else {
          removeFurniture(selectedObjectId);
          setSelectedObjectId(null);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") setShiftHeld(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [selectedObjectId, walls, removeWall, removeFurniture, setSelectedObjectId]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button === 1) {
        setIsPanning(true);
        setPanStart({ x: e.clientX, y: e.clientY });
        setPanStartOffset({ ...panOffset });
        return;
      }
      if (e.button === 2) return;

      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);

      setContextMenu(null);
      setWallLengthEdit(null);

      if (activeTool === "wall") {
        if (!drawingWall) {
          const { x, y } = snapToPoints(
            wp.x,
            wp.y,
            walls,
            gridSize,
            gridEnabled
          );
          setDrawingWall({ x1: x, y1: y });
        } else {
          let ex = wp.x;
          let ey = wp.y;
          if (shiftHeld) {
            const dx = ex - drawingWall.x1;
            const dy = ey - drawingWall.y1;
            const snapped = snapAngle(dx, dy);
            ex = drawingWall.x1 + snapped.dx;
            ey = drawingWall.y1 + snapped.dy;
          }
          const { x: sx, y: sy } = snapToPoints(
            ex,
            ey,
            walls,
            gridSize,
            gridEnabled
          );
          addWall({
            id: nanoid(),
            x1: drawingWall.x1,
            y1: drawingWall.y1,
            x2: sx,
            y2: sy,
            thickness: 8,
          });
          setDrawingWall({ x1: sx, y1: sy });
        }
        return;
      }

      if (activeTool === "select") {
        for (const f of [...furniture].reverse()) {
          if (isNearFurniture(wp.x, wp.y, f)) {
            setSelectedObjectId(f.id);
            setIsDragging(true);
            setDragStart({ x: wp.x, y: wp.y });
            setDragOffset({ x: wp.x - f.x, y: wp.y - f.y });

            const hs = 8 / zoom;
            const rw = f.width;
            const rh = f.height;
            const cos = Math.cos((f.rotation * Math.PI) / 180);
            const sin = Math.sin((f.rotation * Math.PI) / 180);
            const cx = f.x + f.width / 2;
            const cy = f.y + f.height / 2;
            const seWorldX = cx + (rw / 2) * cos - (rh / 2) * sin;
            const seWorldY = cy + (rw / 2) * sin + (rh / 2) * cos;
            if (Math.abs(wp.x - seWorldX) < hs * 2 && Math.abs(wp.y - seWorldY) < hs * 2) {
              setResizingFurniture({
                id: f.id,
                handle: "se",
                origW: f.width,
                origH: f.height,
                origX: f.x,
                origY: f.y,
              });
              setIsDragging(false);
            }
            return;
          }
        }

        for (const wall of [...walls].reverse()) {
          const eps = 6 / zoom;
          if (distance(wp.x, wp.y, wall.x1, wall.y1) < eps) {
            setSelectedObjectId(wall.id);
            setDragTarget({ type: "wall-endpoint", wallId: wall.id, endpoint: "start" });
            return;
          }
          if (distance(wp.x, wp.y, wall.x2, wall.y2) < eps) {
            setSelectedObjectId(wall.id);
            setDragTarget({ type: "wall-endpoint", wallId: wall.id, endpoint: "end" });
            return;
          }
          if (isNearWall(wp.x, wp.y, wall, 8 / zoom)) {
            setSelectedObjectId(wall.id);
            setIsDragging(true);
            setDragStart({ x: wp.x, y: wp.y });
            return;
          }
        }

        setSelectedObjectId(null);
      }
    },
    [
      activeTool,
      drawingWall,
      walls,
      furniture,
      gridSize,
      gridEnabled,
      shiftHeld,
      panOffset,
      zoom,
      addWall,
      setSelectedObjectId,
      getCanvasPos,
      toWorld,
    ]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);
      setMousePos(wp);

      if (isPanning) {
        const dx = e.clientX - panStart.x;
        const dy = e.clientY - panStart.y;
        setPanOffset({ x: panStartOffset.x + dx, y: panStartOffset.y + dy });
        return;
      }

      if (resizingFurniture) {
        const f = furniture.find((fi) => fi.id === resizingFurniture.id);
        if (!f) return;
        const newW = Math.max(20, wp.x - resizingFurniture.origX);
        const newH = Math.max(20, wp.y - resizingFurniture.origY);
        updateFurniture(resizingFurniture.id, { width: newW, height: newH });
        return;
      }

      if (isDragging && selectedObjectId) {
        const f = furniture.find((fi) => fi.id === selectedObjectId);
        if (f) {
          const { x, y } = snapToPoints(wp.x, wp.y, walls, gridSize, gridEnabled);
          updateFurniture(f.id, { x: x - dragOffset.x, y: y - dragOffset.y });
          return;
        }
        const wall = walls.find((w) => w.id === selectedObjectId);
        if (wall) {
          const dx = wp.x - dragStart.x;
          const dy = wp.y - dragStart.y;
          setDragStart({ x: wp.x, y: wp.y });
          updateWall(wall.id, {
            x1: wall.x1 + dx,
            y1: wall.y1 + dy,
            x2: wall.x2 + dx,
            y2: wall.y2 + dy,
          });
          return;
        }
      }

      if (dragTarget) {
        const wall = walls.find((w) => w.id === dragTarget.wallId);
        if (!wall) return;
        const { x, y } = snapToPoints(wp.x, wp.y, walls, gridSize, gridEnabled, [wall.id]);
        if (dragTarget.endpoint === "start") {
          updateWall(wall.id, { x1: x, y1: y });
        } else {
          updateWall(wall.id, { x2: x, y2: y });
        }
      }
    },
    [
      isPanning,
      panStart,
      panStartOffset,
      isDragging,
      selectedObjectId,
      furniture,
      walls,
      dragOffset,
      dragStart,
      dragTarget,
      resizingFurniture,
      gridSize,
      gridEnabled,
      updateFurniture,
      updateWall,
      getCanvasPos,
      toWorld,
    ]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setDragTarget(null);
    setIsPanning(false);
    setResizingFurniture(null);
  }, []);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);

      for (const f of [...furniture].reverse()) {
        if (isNearFurniture(wp.x, wp.y, f)) {
          setContextMenu({ x: cp.x, y: cp.y, type: "furniture", id: f.id });
          setSelectedObjectId(f.id);
          return;
        }
      }
      for (const wall of [...walls].reverse()) {
        if (isNearWall(wp.x, wp.y, wall, 8 / zoom)) {
          setContextMenu({ x: cp.x, y: cp.y, type: "wall", id: wall.id });
          setSelectedObjectId(wall.id);
          return;
        }
      }
      setContextMenu(null);
    },
    [furniture, walls, zoom, getCanvasPos, toWorld, setSelectedObjectId]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const cp = getCanvasPos(e);
      const wp = toWorld(cp.x, cp.y);

      for (const wall of [...walls].reverse()) {
        if (isNearWall(wp.x, wp.y, wall, 10 / zoom)) {
          const currentLen = (distance(wall.x1, wall.y1, wall.x2, wall.y2) * scale).toFixed(3);
          const midWorldX = (wall.x1 + wall.x2) / 2;
          const midWorldY = (wall.y1 + wall.y2) / 2;
          const midScreen = {
            x: midWorldX * zoom + panOffset.x,
            y: midWorldY * zoom + panOffset.y,
          };
          setSelectedObjectId(wall.id);
          setWallLengthEdit({
            wallId: wall.id,
            screenX: midScreen.x,
            screenY: midScreen.y,
            currentLength: currentLen,
          });
          setTimeout(() => wallLengthInputRef.current?.select(), 30);
          return;
        }
      }
    },
    [walls, zoom, panOffset, scale, getCanvasPos, toWorld, setSelectedObjectId]
  );

  const applyWallLengthEdit = useCallback(() => {
    if (!wallLengthEdit) return;
    const wall = walls.find((w) => w.id === wallLengthEdit.wallId);
    if (!wall) { setWallLengthEdit(null); return; }
    const newLenM = parseFloat(wallLengthEdit.currentLength);
    if (isNaN(newLenM) || newLenM <= 0) { setWallLengthEdit(null); return; }
    const newPx = newLenM / scale;
    const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
    updateWall(wall.id, {
      x2: wall.x1 + Math.cos(angle) * newPx,
      y2: wall.y1 + Math.sin(angle) * newPx,
    });
    setWallLengthEdit(null);
  }, [wallLengthEdit, walls, scale, updateWall]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const cp = getCanvasPos(e);
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const newZoom = Math.min(Math.max(zoom * factor, 0.1), 10);
      const wx = (cp.x - panOffset.x) / zoom;
      const wy = (cp.y - panOffset.y) / zoom;
      setPanOffset({
        x: cp.x - wx * newZoom,
        y: cp.y - wy * newZoom,
      });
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
          cursor:
            activeTool === "wall"
              ? "crosshair"
              : isPanning
              ? "grabbing"
              : "default",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onWheel={handleWheel}
      />

      {wallLengthEdit && (
        <div
          className="absolute z-50"
          style={{
            left: wallLengthEdit.screenX,
            top: wallLengthEdit.screenY,
            transform: "translate(-50%, -140%)",
          }}
        >
          <div className="bg-white border border-blue-400 rounded-lg shadow-xl px-2 py-1.5 flex items-center gap-2 min-w-[180px]">
            <div className="flex flex-col flex-1">
              <span className="text-[10px] text-gray-400 font-medium mb-0.5 leading-none">벽 길이 (m)</span>
              <input
                ref={wallLengthInputRef}
                autoFocus
                type="number"
                step="0.01"
                min="0.01"
                className="w-full text-sm font-semibold text-blue-700 outline-none bg-transparent border-b border-blue-300 pb-0.5"
                value={wallLengthEdit.currentLength}
                onChange={(e) =>
                  setWallLengthEdit((prev) =>
                    prev ? { ...prev, currentLength: e.target.value } : null
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyWallLengthEdit();
                  if (e.key === "Escape") setWallLengthEdit(null);
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <button
                className="text-[10px] bg-blue-500 text-white rounded px-2 py-0.5 font-medium hover:bg-blue-600"
                onClick={applyWallLengthEdit}
              >
                적용
              </button>
              <button
                className="text-[10px] bg-gray-100 text-gray-500 rounded px-2 py-0.5 font-medium hover:bg-gray-200"
                onClick={() => setWallLengthEdit(null)}
              >
                취소
              </button>
            </div>
          </div>
          <div
            className="w-2 h-2 bg-white border-b border-r border-blue-400 rotate-45 mx-auto -mt-1"
          />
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
