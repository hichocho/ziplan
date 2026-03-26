import { useState, useEffect } from "react";
import { useFloorPlanStore, unitFactor } from "../store/floorPlanStore";
import type { Wall, Furniture, Label, Group } from "../store/floorPlanStore";
import {
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyEnd,
  ArrowRight,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignStartVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignEndHorizontal,
} from "lucide-react";

interface BBox {
  minX: number; minY: number; maxX: number; maxY: number;
  centerX: number; centerY: number;
}

function getGroupBBox(
  group: Group,
  furniture: Furniture[],
  walls: Wall[],
  labels: Label[]
): BBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const mid of group.memberIds) {
    const f = furniture.find((x) => x.id === mid);
    if (f) {
      minX = Math.min(minX, f.x);
      minY = Math.min(minY, f.y);
      maxX = Math.max(maxX, f.x + f.width);
      maxY = Math.max(maxY, f.y + f.height);
    }
    const w = walls.find((x) => x.id === mid);
    if (w) {
      minX = Math.min(minX, w.x1, w.x2);
      minY = Math.min(minY, w.y1, w.y2);
      maxX = Math.max(maxX, w.x1, w.x2);
      maxY = Math.max(maxY, w.y1, w.y2);
    }
    const l = labels.find((x) => x.id === mid);
    if (l) {
      const hw = (l.text.length * l.fontSize * 0.55) / 2 + 8;
      const hh = l.fontSize / 2 + 6;
      minX = Math.min(minX, l.x - hw);
      minY = Math.min(minY, l.y - hh);
      maxX = Math.max(maxX, l.x + hw);
      maxY = Math.max(maxY, l.y + hh);
    }
  }
  return {
    minX, minY, maxX, maxY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

function distance(x1: number, y1: number, x2: number, y2: number) {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

function toDeg(rad: number) {
  return (rad * 180) / Math.PI;
}
function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

function fmt(n: number, decimals: number) {
  return parseFloat(n.toFixed(decimals));
}

export default function PropertiesPanel() {
  const {
    walls,
    furniture,
    labels,
    groups,
    selectedObjectIds,
    scale,
    scaleUnit,
    updateWall,
    updateFurniture,
    updateLabel,
    removeWall,
    removeFurniture,
    removeLabel,
    groupSelected,
    ungroupSelected,
    moveGroupMembers,
  } = useFloorPlanStore();

  const uFactor = unitFactor(scaleUnit);
  const decimals = scaleUnit === "mm" ? 0 : scaleUnit === "cm" ? 1 : 3;

  const selectedWalls = walls.filter((w) => selectedObjectIds.includes(w.id));
  const selectedFurniture = furniture.filter((f) => selectedObjectIds.includes(f.id));
  const selectedLabels = labels.filter((l) => selectedObjectIds.includes(l.id));
  const total = selectedWalls.length + selectedFurniture.length + selectedLabels.length;

  // Single object edit state
  const singleWall = selectedWalls.length === 1 && selectedFurniture.length === 0 && selectedLabels.length === 0 ? selectedWalls[0] : null;
  const singleFurniture = selectedFurniture.length === 1 && selectedWalls.length === 0 && selectedLabels.length === 0 ? selectedFurniture[0] : null;
  const singleLabel = selectedLabels.length === 1 && selectedWalls.length === 0 && selectedFurniture.length === 0 ? selectedLabels[0] : null;

  // Wall local edit state
  const [wallFields, setWallFields] = useState({ length: "", angle: "", thickness: "", x1: "", y1: "", x2: "", y2: "" });
  const [furnitureFields, setFurnitureFields] = useState({ label: "", width: "", height: "", rotation: "", x: "", y: "" });
  const [labelFields, setLabelFields] = useState({ text: "", fontSize: "", color: "" });

  // Sync wall fields when selection changes
  useEffect(() => {
    if (!singleWall) return;
    const w = singleWall;
    const rawAngleDeg = toDeg(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    const len = fmt(distance(w.x1, w.y1, w.x2, w.y2) * scale * uFactor, decimals);
    setWallFields({
      length: String(len),
      angle: String(fmt(rawAngleDeg, 1)),
      thickness: String(w.thickness),
      x1: String(fmt(w.x1 * scale * uFactor, decimals)),
      y1: String(fmt(w.y1 * scale * uFactor, decimals)),
      x2: String(fmt(w.x2 * scale * uFactor, decimals)),
      y2: String(fmt(w.y2 * scale * uFactor, decimals)),
    });
  }, [singleWall?.id, singleWall?.x1, singleWall?.y1, singleWall?.x2, singleWall?.y2, singleWall?.thickness, scale, uFactor, decimals]);

  // Sync furniture fields when selection changes
  useEffect(() => {
    if (!singleFurniture) return;
    const f = singleFurniture;
    setFurnitureFields({
      label: f.label,
      width: String(fmt(f.width * scale * uFactor, decimals)),
      height: String(fmt(f.height * scale * uFactor, decimals)),
      rotation: String(fmt(f.rotation, 1)),
      x: String(fmt(f.x * scale * uFactor, decimals)),
      y: String(fmt(f.y * scale * uFactor, decimals)),
    });
  }, [singleFurniture?.id, singleFurniture?.x, singleFurniture?.y, singleFurniture?.width, singleFurniture?.height, singleFurniture?.rotation, singleFurniture?.label, scale, uFactor, decimals]);

  // Sync label fields when selection changes
  useEffect(() => {
    if (!singleLabel) return;
    setLabelFields({ text: singleLabel.text, fontSize: String(singleLabel.fontSize), color: singleLabel.color });
  }, [singleLabel?.id, singleLabel?.text, singleLabel?.fontSize, singleLabel?.color]);

  if (total === 0) return null;

  // Apply wall edits
  function applyWall() {
    if (!singleWall) return;
    const w = singleWall;
    const lenVal = parseFloat(wallFields.length);
    const angVal = parseFloat(wallFields.angle);
    const thickVal = parseFloat(wallFields.thickness);
    const updates: Partial<typeof w> = {};

    if (!isNaN(thickVal) && thickVal > 0) updates.thickness = thickVal;

    // Recompute end point from length + angle if changed
    const currentLen = distance(w.x1, w.y1, w.x2, w.y2) * scale * uFactor;
    const currentAngle = toDeg(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    const newLen = !isNaN(lenVal) && lenVal > 0 ? lenVal : currentLen;
    const newAngle = !isNaN(angVal) ? angVal : currentAngle;
    const newLenPx = newLen / uFactor / scale;
    updates.x2 = w.x1 + Math.cos(toRad(newAngle)) * newLenPx;
    updates.y2 = w.y1 + Math.sin(toRad(newAngle)) * newLenPx;

    updateWall(w.id, updates);
  }

  // Apply furniture edits
  function applyFurniture() {
    if (!singleFurniture) return;
    const f = singleFurniture;
    const wVal = parseFloat(furnitureFields.width);
    const hVal = parseFloat(furnitureFields.height);
    const rotVal = parseFloat(furnitureFields.rotation);
    const xVal = parseFloat(furnitureFields.x);
    const yVal = parseFloat(furnitureFields.y);
    const updates: Partial<typeof f> = { label: furnitureFields.label };
    if (!isNaN(wVal) && wVal > 0) updates.width = wVal / uFactor / scale;
    if (!isNaN(hVal) && hVal > 0) updates.height = hVal / uFactor / scale;
    if (!isNaN(rotVal)) updates.rotation = rotVal;
    if (!isNaN(xVal)) updates.x = xVal / uFactor / scale;
    if (!isNaN(yVal)) updates.y = yVal / uFactor / scale;
    updateFurniture(f.id, updates);
  }

  const inputClass = "w-full bg-gray-50 border border-gray-200 rounded px-2 py-1 text-xs text-gray-800 focus:outline-none focus:border-blue-400 focus:bg-white transition-colors";
  const labelClass = "text-[10px] text-gray-400 font-medium uppercase tracking-wide mb-0.5";

  return (
    <aside className="w-52 bg-white border-l border-gray-200 flex flex-col overflow-y-auto shrink-0">
      <div className="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-gray-600 uppercase tracking-wide">속성</span>
        {total > 1 && (
          <span className="text-[10px] text-gray-400">{total}개 선택</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">

        {/* ── Single Wall ── */}
        {singleWall && (
          <>
            <div className="flex items-center gap-1.5 mb-1">
              <div className="w-3 h-0.5 bg-blue-500 rounded" />
              <span className="text-[11px] font-semibold text-gray-700">벽 (선)</span>
            </div>

            <div className="space-y-2.5">
              <div>
                <p className={labelClass}>길이 ({scaleUnit})</p>
                <input
                  className={inputClass}
                  type="number"
                  value={wallFields.length}
                  step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                  onChange={(e) => setWallFields((p) => ({ ...p, length: e.target.value }))}
                  onBlur={applyWall}
                  onKeyDown={(e) => e.key === "Enter" && applyWall()}
                />
              </div>

              <div>
                <p className={labelClass}>각도 (°)</p>
                <input
                  className={inputClass}
                  type="number"
                  value={wallFields.angle}
                  step="0.5"
                  onChange={(e) => setWallFields((p) => ({ ...p, angle: e.target.value }))}
                  onBlur={applyWall}
                  onKeyDown={(e) => e.key === "Enter" && applyWall()}
                />
              </div>

              <div>
                <p className={labelClass}>두께 (px)</p>
                <input
                  className={inputClass}
                  type="number"
                  value={wallFields.thickness}
                  step="1"
                  min="1"
                  onChange={(e) => setWallFields((p) => ({ ...p, thickness: e.target.value }))}
                  onBlur={applyWall}
                  onKeyDown={(e) => e.key === "Enter" && applyWall()}
                />
              </div>

              <div className="border-t border-gray-100 pt-2">
                <p className={labelClass}>시작점 ({scaleUnit})</p>
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <p className="text-[9px] text-gray-400 mb-0.5">X</p>
                    <input
                      className={inputClass}
                      type="number"
                      value={wallFields.x1}
                      step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                      onChange={(e) => setWallFields((p) => ({ ...p, x1: e.target.value }))}
                      onBlur={() => {
                        const v = parseFloat(wallFields.x1);
                        if (!isNaN(v)) updateWall(singleWall.id, { x1: v / uFactor / scale });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const v = parseFloat(wallFields.x1);
                          if (!isNaN(v)) updateWall(singleWall.id, { x1: v / uFactor / scale });
                        }
                      }}
                    />
                  </div>
                  <div className="flex-1">
                    <p className="text-[9px] text-gray-400 mb-0.5">Y</p>
                    <input
                      className={inputClass}
                      type="number"
                      value={wallFields.y1}
                      step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                      onChange={(e) => setWallFields((p) => ({ ...p, y1: e.target.value }))}
                      onBlur={() => {
                        const v = parseFloat(wallFields.y1);
                        if (!isNaN(v)) updateWall(singleWall.id, { y1: v / uFactor / scale });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const v = parseFloat(wallFields.y1);
                          if (!isNaN(v)) updateWall(singleWall.id, { y1: v / uFactor / scale });
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className={labelClass}>끝점 ({scaleUnit})</p>
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <p className="text-[9px] text-gray-400 mb-0.5">X</p>
                    <input
                      className={inputClass}
                      type="number"
                      value={wallFields.x2}
                      step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                      onChange={(e) => setWallFields((p) => ({ ...p, x2: e.target.value }))}
                      onBlur={() => {
                        const v = parseFloat(wallFields.x2);
                        if (!isNaN(v)) updateWall(singleWall.id, { x2: v / uFactor / scale });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const v = parseFloat(wallFields.x2);
                          if (!isNaN(v)) updateWall(singleWall.id, { x2: v / uFactor / scale });
                        }
                      }}
                    />
                  </div>
                  <div className="flex-1">
                    <p className="text-[9px] text-gray-400 mb-0.5">Y</p>
                    <input
                      className={inputClass}
                      type="number"
                      value={wallFields.y2}
                      step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                      onChange={(e) => setWallFields((p) => ({ ...p, y2: e.target.value }))}
                      onBlur={() => {
                        const v = parseFloat(wallFields.y2);
                        if (!isNaN(v)) updateWall(singleWall.id, { y2: v / uFactor / scale });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const v = parseFloat(wallFields.y2);
                          if (!isNaN(v)) updateWall(singleWall.id, { y2: v / uFactor / scale });
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={() => removeWall(singleWall.id)}
                className="w-full text-[11px] font-medium text-red-500 hover:text-red-600 hover:bg-red-50 border border-red-200 hover:border-red-300 rounded py-1.5 transition-colors"
              >
                삭제
              </button>
            </div>
          </>
        )}

        {/* ── Single Furniture ── */}
        {singleFurniture && (
          <>
            <div className="flex items-center gap-1.5 mb-1">
              <div className="w-3 h-3 border border-blue-500 rounded-sm" />
              <span className="text-[11px] font-semibold text-gray-700">가구</span>
            </div>

            <div className="space-y-2.5">
              <div>
                <p className={labelClass}>이름</p>
                <input
                  className={inputClass}
                  type="text"
                  value={furnitureFields.label}
                  onChange={(e) => setFurnitureFields((p) => ({ ...p, label: e.target.value }))}
                  onBlur={applyFurniture}
                  onKeyDown={(e) => e.key === "Enter" && applyFurniture()}
                />
              </div>

              <div className="flex gap-1.5">
                <div className="flex-1">
                  <p className={labelClass}>너비 ({scaleUnit})</p>
                  <input
                    className={inputClass}
                    type="number"
                    value={furnitureFields.width}
                    step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                    min="1"
                    onChange={(e) => setFurnitureFields((p) => ({ ...p, width: e.target.value }))}
                    onBlur={applyFurniture}
                    onKeyDown={(e) => e.key === "Enter" && applyFurniture()}
                  />
                </div>
                <div className="flex-1">
                  <p className={labelClass}>높이 ({scaleUnit})</p>
                  <input
                    className={inputClass}
                    type="number"
                    value={furnitureFields.height}
                    step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                    min="1"
                    onChange={(e) => setFurnitureFields((p) => ({ ...p, height: e.target.value }))}
                    onBlur={applyFurniture}
                    onKeyDown={(e) => e.key === "Enter" && applyFurniture()}
                  />
                </div>
              </div>

              <div>
                <p className={labelClass}>회전 (°)</p>
                <input
                  className={inputClass}
                  type="number"
                  value={furnitureFields.rotation}
                  step="1"
                  onChange={(e) => setFurnitureFields((p) => ({ ...p, rotation: e.target.value }))}
                  onBlur={applyFurniture}
                  onKeyDown={(e) => e.key === "Enter" && applyFurniture()}
                />
              </div>

              <div className="border-t border-gray-100 pt-2">
                <p className={labelClass}>위치 ({scaleUnit})</p>
                <div className="flex gap-1.5">
                  <div className="flex-1">
                    <p className="text-[9px] text-gray-400 mb-0.5">X</p>
                    <input
                      className={inputClass}
                      type="number"
                      value={furnitureFields.x}
                      step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                      onChange={(e) => setFurnitureFields((p) => ({ ...p, x: e.target.value }))}
                      onBlur={applyFurniture}
                      onKeyDown={(e) => e.key === "Enter" && applyFurniture()}
                    />
                  </div>
                  <div className="flex-1">
                    <p className="text-[9px] text-gray-400 mb-0.5">Y</p>
                    <input
                      className={inputClass}
                      type="number"
                      value={furnitureFields.y}
                      step={scaleUnit === "mm" ? "1" : scaleUnit === "cm" ? "0.1" : "0.001"}
                      onChange={(e) => setFurnitureFields((p) => ({ ...p, y: e.target.value }))}
                      onBlur={applyFurniture}
                      onKeyDown={(e) => e.key === "Enter" && applyFurniture()}
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={() => removeFurniture(singleFurniture.id)}
                className="w-full text-[11px] font-medium text-red-500 hover:text-red-600 hover:bg-red-50 border border-red-200 hover:border-red-300 rounded py-1.5 transition-colors"
              >
                삭제
              </button>
            </div>
          </>
        )}

        {/* ── Single Label ── */}
        {singleLabel && (
          <>
            <div className="flex items-center gap-1.5 mb-1">
              <div className="w-3 h-3 bg-indigo-100 border border-indigo-400 rounded-full flex items-center justify-center">
                <span className="text-[7px] text-indigo-600 font-bold leading-none">T</span>
              </div>
              <span className="text-[11px] font-semibold text-gray-700">텍스트 레이블</span>
            </div>
            <div className="space-y-2.5">
              <div>
                <p className={labelClass}>텍스트</p>
                <input
                  className={inputClass}
                  type="text"
                  value={labelFields.text}
                  onChange={(e) => setLabelFields((p) => ({ ...p, text: e.target.value }))}
                  onBlur={() => { if (labelFields.text.trim()) updateLabel(singleLabel.id, { text: labelFields.text.trim() }); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && labelFields.text.trim()) updateLabel(singleLabel.id, { text: labelFields.text.trim() }); }}
                />
              </div>
              <div>
                <p className={labelClass}>폰트 크기 (px)</p>
                <input
                  className={inputClass}
                  type="number"
                  value={labelFields.fontSize}
                  min="8"
                  max="72"
                  step="1"
                  onChange={(e) => setLabelFields((p) => ({ ...p, fontSize: e.target.value }))}
                  onBlur={() => { const v = parseInt(labelFields.fontSize); if (!isNaN(v) && v >= 8) updateLabel(singleLabel.id, { fontSize: v }); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { const v = parseInt(labelFields.fontSize); if (!isNaN(v) && v >= 8) updateLabel(singleLabel.id, { fontSize: v }); } }}
                />
              </div>
              <div>
                <p className={labelClass}>색상</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={labelFields.color}
                    className="w-8 h-7 rounded border border-gray-200 cursor-pointer p-0.5"
                    onChange={(e) => { setLabelFields((p) => ({ ...p, color: e.target.value })); updateLabel(singleLabel.id, { color: e.target.value }); }}
                  />
                  <input
                    className={inputClass}
                    type="text"
                    value={labelFields.color}
                    onChange={(e) => setLabelFields((p) => ({ ...p, color: e.target.value }))}
                    onBlur={() => updateLabel(singleLabel.id, { color: labelFields.color })}
                    onKeyDown={(e) => { if (e.key === "Enter") updateLabel(singleLabel.id, { color: labelFields.color }); }}
                  />
                </div>
              </div>
              <button
                onClick={() => removeLabel(singleLabel.id)}
                className="w-full text-[11px] font-medium text-red-500 hover:text-red-600 hover:bg-red-50 border border-red-200 hover:border-red-300 rounded py-1.5 transition-colors"
              >
                삭제
              </button>
            </div>
          </>
        )}

        {/* ── Multi-select summary ── */}
        {total > 1 && (
          <div className="space-y-2.5">
            {selectedWalls.length > 0 && (
              <div className="bg-blue-50 rounded p-2">
                <p className="text-[11px] font-medium text-blue-700">{selectedWalls.length}개 벽 선택됨</p>
                <p className="text-[10px] text-blue-500 mt-0.5">
                  총 길이: {fmt(
                    selectedWalls.reduce((acc, w) => acc + distance(w.x1, w.y1, w.x2, w.y2) * scale * uFactor, 0),
                    decimals
                  )} {scaleUnit}
                </p>
              </div>
            )}
            {selectedFurniture.length > 0 && (
              <div className="bg-purple-50 rounded p-2">
                <p className="text-[11px] font-medium text-purple-700">{selectedFurniture.length}개 섹션 선택됨</p>
              </div>
            )}
            {selectedLabels.length > 0 && (
              <div className="bg-indigo-50 rounded p-2">
                <p className="text-[11px] font-medium text-indigo-700">{selectedLabels.length}개 레이블 선택됨</p>
              </div>
            )}

            {/* ── Alignment (2+ furniture selected) ── */}
            {selectedFurniture.length >= 2 && (
              <div className="border border-gray-100 rounded-lg p-2 space-y-2">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">정렬</p>

                {/* Horizontal align row */}
                <div>
                  <p className="text-[9px] text-gray-400 mb-1">가로 정렬</p>
                  <div className="flex gap-1">
                    <button
                      title="왼쪽 정렬 — 왼쪽 가장자리 맞추기"
                      onClick={() => {
                        const minX = Math.min(...selectedFurniture.map((f) => f.x));
                        selectedFurniture.forEach((f) => updateFurniture(f.id, { x: minX }));
                      }}
                      className="flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded border border-gray-200 hover:bg-purple-50 hover:border-purple-300 transition-colors text-gray-600 hover:text-purple-600"
                    >
                      <AlignHorizontalJustifyStart size={14} />
                      <span className="text-[9px]">왼쪽</span>
                    </button>
                    <button
                      title="오른쪽 정렬 — 오른쪽 가장자리 맞추기"
                      onClick={() => {
                        const maxRight = Math.max(...selectedFurniture.map((f) => f.x + f.width));
                        selectedFurniture.forEach((f) => updateFurniture(f.id, { x: maxRight - f.width }));
                      }}
                      className="flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded border border-gray-200 hover:bg-purple-50 hover:border-purple-300 transition-colors text-gray-600 hover:text-purple-600"
                    >
                      <AlignHorizontalJustifyEnd size={14} />
                      <span className="text-[9px]">오른쪽</span>
                    </button>
                  </div>
                </div>

                {/* Vertical stack row */}
                <div>
                  <p className="text-[9px] text-gray-400 mb-1">세로 붙이기</p>
                  <div className="flex gap-1">
                    <button
                      title="바로 위에 붙이기 — 가장 아래 항목 기준, 위쪽으로 차례로 붙임"
                      onClick={() => {
                        const sorted = [...selectedFurniture].sort(
                          (a, b) => b.y + b.height - (a.y + a.height)
                        );
                        let bottom = sorted[0].y + sorted[0].height;
                        sorted.forEach((f) => {
                          updateFurniture(f.id, { y: bottom - f.height });
                          bottom -= f.height;
                        });
                      }}
                      className="flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded border border-gray-200 hover:bg-purple-50 hover:border-purple-300 transition-colors text-gray-600 hover:text-purple-600"
                    >
                      <AlignVerticalJustifyEnd size={14} />
                      <span className="text-[9px]">바로 위</span>
                    </button>
                    <button
                      title="바로 아래에 붙이기 — 가장 위 항목 기준, 아래쪽으로 차례로 붙임"
                      onClick={() => {
                        const sorted = [...selectedFurniture].sort((a, b) => a.y - b.y);
                        let top = sorted[0].y;
                        sorted.forEach((f) => {
                          updateFurniture(f.id, { y: top });
                          top += f.height;
                        });
                      }}
                      className="flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded border border-gray-200 hover:bg-purple-50 hover:border-purple-300 transition-colors text-gray-600 hover:text-purple-600"
                    >
                      <AlignVerticalJustifyStart size={14} />
                      <span className="text-[9px]">바로 아래</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── Group-to-Group Snap Alignment ── */}
            {(() => {
              const twoGroups = groups.filter((g) =>
                g.memberIds.some((mid) => selectedObjectIds.includes(mid))
              );
              if (twoGroups.length !== 2) return null;

              const [g0, g1] = twoGroups;
              const bb0 = getGroupBBox(g0, furniture, walls, labels);
              const bb1 = getGroupBBox(g1, furniture, walls, labels);

              // A = left group (anchor), B = right group (moves) for horizontal ops
              // A = top group (anchor),  B = bottom group (moves) for vertical ops
              const hB = bb0.centerX <= bb1.centerX ? g1 : g0;
              const bbA_h = bb0.centerX <= bb1.centerX ? bb0 : bb1;
              const bbB_h = bb0.centerX <= bb1.centerX ? bb1 : bb0;

              const vB = bb0.centerY <= bb1.centerY ? g1 : g0;
              const bbA_v = bb0.centerY <= bb1.centerY ? bb0 : bb1;
              const bbB_v = bb0.centerY <= bb1.centerY ? bb1 : bb0;

              const btnCls = "flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded border border-gray-200 hover:bg-orange-50 hover:border-orange-300 transition-colors text-gray-600 hover:text-orange-600 text-[9px]";
              const alignBtnCls = "flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded border border-gray-200 hover:bg-sky-50 hover:border-sky-300 transition-colors text-gray-600 hover:text-sky-600 text-[9px]";

              return (
                <div className="border border-orange-100 bg-orange-50/40 rounded-lg p-2 space-y-2">
                  <p className="text-[10px] font-semibold text-orange-700 uppercase tracking-wide">그룹 붙이기 / 정렬</p>

                  {/* Snap Attach */}
                  <div>
                    <p className="text-[9px] text-gray-400 mb-1">붙이기 (간격 0)</p>
                    <div className="flex gap-1 mb-1">
                      <button
                        title="오른쪽으로 붙이기 — 오른쪽 그룹을 왼쪽 그룹 옆에 딱 붙임"
                        onClick={() => moveGroupMembers(hB.id, bbA_h.maxX - bbB_h.minX, 0)}
                        className={btnCls}
                      >
                        <ArrowRight size={13} />
                        <span>오른쪽</span>
                      </button>
                      <button
                        title="왼쪽으로 붙이기 — 오른쪽 그룹을 왼쪽 그룹 왼편에 붙임"
                        onClick={() => moveGroupMembers(hB.id, bbA_h.minX - bbB_h.maxX, 0)}
                        className={btnCls}
                      >
                        <ArrowLeft size={13} />
                        <span>왼쪽</span>
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <button
                        title="아래에 붙이기 — 아래 그룹을 위 그룹 바로 아래에 붙임"
                        onClick={() => moveGroupMembers(vB.id, 0, bbA_v.maxY - bbB_v.minY)}
                        className={btnCls}
                      >
                        <ArrowDown size={13} />
                        <span>아래</span>
                      </button>
                      <button
                        title="위로 붙이기 — 아래 그룹을 위 그룹 바로 위에 붙임"
                        onClick={() => moveGroupMembers(vB.id, 0, bbA_v.minY - bbB_v.maxY)}
                        className={btnCls}
                      >
                        <ArrowUp size={13} />
                        <span>위</span>
                      </button>
                    </div>
                  </div>

                  {/* Edge Alignment */}
                  <div>
                    <p className="text-[9px] text-gray-400 mb-1">가장자리 정렬 (오른쪽 그룹이 이동)</p>
                    <div className="flex gap-1 mb-1">
                      <button
                        title="왼쪽 가장자리 맞추기"
                        onClick={() => moveGroupMembers(hB.id, bbA_h.minX - bbB_h.minX, 0)}
                        className={alignBtnCls}
                      >
                        <AlignStartVertical size={13} />
                        <span>왼쪽 끝</span>
                      </button>
                      <button
                        title="오른쪽 가장자리 맞추기"
                        onClick={() => moveGroupMembers(hB.id, bbA_h.maxX - bbB_h.maxX, 0)}
                        className={alignBtnCls}
                      >
                        <AlignEndVertical size={13} />
                        <span>오른쪽 끝</span>
                      </button>
                      <button
                        title="가로 중앙 맞추기"
                        onClick={() => moveGroupMembers(hB.id, bbA_h.centerX - bbB_h.centerX, 0)}
                        className={alignBtnCls}
                      >
                        <AlignCenterVertical size={13} />
                        <span>가로 중앙</span>
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <button
                        title="위쪽 가장자리 맞추기"
                        onClick={() => moveGroupMembers(vB.id, 0, bbA_v.minY - bbB_v.minY)}
                        className={alignBtnCls}
                      >
                        <AlignStartHorizontal size={13} />
                        <span>위쪽 끝</span>
                      </button>
                      <button
                        title="아래쪽 가장자리 맞추기"
                        onClick={() => moveGroupMembers(vB.id, 0, bbA_v.maxY - bbB_v.maxY)}
                        className={alignBtnCls}
                      >
                        <AlignEndHorizontal size={13} />
                        <span>아래쪽 끝</span>
                      </button>
                      <button
                        title="세로 중앙 맞추기"
                        onClick={() => moveGroupMembers(vB.id, 0, bbA_v.centerY - bbB_v.centerY)}
                        className={alignBtnCls}
                      >
                        <AlignCenterHorizontal size={13} />
                        <span>세로 중앙</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ── Group / Ungroup ── */}
            {(() => {
              if (total < 2) return null;
              const commonGroup = groups.find(
                (g) =>
                  selectedObjectIds.length >= 2 &&
                  selectedObjectIds.every((id) => g.memberIds.includes(id))
              );
              if (commonGroup) {
                return (
                  <button
                    onClick={() => ungroupSelected()}
                    className="w-full py-1.5 rounded border border-violet-300 bg-violet-50 text-violet-700 text-[11px] font-medium hover:bg-violet-100 transition-colors"
                  >
                    그룹 해제
                  </button>
                );
              }
              return (
                <button
                  onClick={() => groupSelected()}
                  className="w-full py-1.5 rounded border border-violet-300 bg-violet-50 text-violet-700 text-[11px] font-medium hover:bg-violet-100 transition-colors"
                >
                  그룹으로 묶기
                </button>
              );
            })()}

            <p className="text-[10px] text-gray-400">Del 키로 선택 항목 삭제</p>
          </div>
        )}

      </div>
    </aside>
  );
}
