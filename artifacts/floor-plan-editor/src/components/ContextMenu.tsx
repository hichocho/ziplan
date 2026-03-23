import { useEffect, useRef, useState } from "react";
import { useFloorPlanStore } from "../store/floorPlanStore";
import { distance } from "../lib/snapUtils";

interface Props {
  x: number;
  y: number;
  type: "wall" | "furniture" | "canvas";
  id: string;
  onClose: () => void;
}

export default function ContextMenu({ x, y, type, id, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { walls, furniture, updateWall, updateFurniture, removeWall, removeFurniture, setSelectedObjectId, setBackgroundImage, scale } =
    useFloorPlanStore();
  const [editMode, setEditMode] = useState<null | "wall-length" | "furniture-size" | "furniture-rotate">(null);
  const [inputVal, setInputVal] = useState("");
  const [inputH, setInputH] = useState("");

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const wall = walls.find((w) => w.id === id);
  const furn = furniture.find((f) => f.id === id);

  const handleDelete = () => {
    if (type === "wall") removeWall(id);
    else removeFurniture(id);
    setSelectedObjectId(null);
    onClose();
  };

  const handleEditLength = () => {
    if (!wall) return;
    const len = distance(wall.x1, wall.y1, wall.x2, wall.y2) * scale;
    setInputVal(len.toFixed(2));
    setEditMode("wall-length");
  };

  const handleApplyLength = () => {
    if (!wall) return;
    const newLen = parseFloat(inputVal);
    if (isNaN(newLen) || newLen <= 0) return;
    const newPx = newLen / scale;
    const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
    updateWall(id, {
      x2: wall.x1 + Math.cos(angle) * newPx,
      y2: wall.y1 + Math.sin(angle) * newPx,
    });
    onClose();
  };

  const handleEditSize = () => {
    if (!furn) return;
    setInputVal((furn.width * scale).toFixed(2));
    setInputH((furn.height * scale).toFixed(2));
    setEditMode("furniture-size");
  };

  const handleApplySize = () => {
    if (!furn) return;
    const newW = parseFloat(inputVal) / scale;
    const newH = parseFloat(inputH) / scale;
    if (isNaN(newW) || newW <= 0 || isNaN(newH) || newH <= 0) return;
    updateFurniture(id, { width: newW, height: newH });
    onClose();
  };

  const handleRotate = () => {
    if (!furn) return;
    setInputVal(String(furn.rotation));
    setEditMode("furniture-rotate");
  };

  const handleApplyRotate = () => {
    if (!furn) return;
    const r = parseFloat(inputVal);
    if (isNaN(r)) return;
    updateFurniture(id, { rotation: r });
    onClose();
  };

  return (
    <div
      ref={ref}
      className="absolute z-50 bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[160px]"
      style={{ left: x, top: y }}
    >
      {editMode === null && type === "canvas" && (
        <button
          className="w-full text-left px-4 py-2 text-sm hover:bg-red-50 text-red-600"
          onClick={() => { setBackgroundImage(null); onClose(); }}
        >
          배경 이미지 제거
        </button>
      )}

      {editMode === null && type !== "canvas" && (
        <>
          {type === "wall" && (
            <button
              className="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 text-gray-700"
              onClick={handleEditLength}
            >
              길이 수정
            </button>
          )}
          {type === "furniture" && (
            <>
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 text-gray-700"
                onClick={handleEditSize}
              >
                크기 수정
              </button>
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 text-gray-700"
                onClick={handleRotate}
              >
                회전
              </button>
            </>
          )}
          <div className="border-t border-gray-100 my-1" />
          <button
            className="w-full text-left px-4 py-2 text-sm hover:bg-red-50 text-red-600"
            onClick={handleDelete}
          >
            삭제
          </button>
        </>
      )}

      {editMode === "wall-length" && (
        <div className="px-3 py-2">
          <p className="text-xs text-gray-500 mb-1">길이 (미터)</p>
          <input
            autoFocus
            type="number"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleApplyLength()}
          />
          <div className="flex gap-2 mt-2">
            <button
              className="flex-1 bg-blue-500 text-white rounded px-2 py-1 text-xs"
              onClick={handleApplyLength}
            >
              적용
            </button>
            <button
              className="flex-1 bg-gray-100 text-gray-600 rounded px-2 py-1 text-xs"
              onClick={onClose}
            >
              취소
            </button>
          </div>
        </div>
      )}

      {editMode === "furniture-size" && (
        <div className="px-3 py-2">
          <p className="text-xs text-gray-500 mb-1">가로 (m)</p>
          <input
            autoFocus
            type="number"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm mb-1"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
          />
          <p className="text-xs text-gray-500 mb-1">세로 (m)</p>
          <input
            type="number"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
            value={inputH}
            onChange={(e) => setInputH(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleApplySize()}
          />
          <div className="flex gap-2 mt-2">
            <button
              className="flex-1 bg-blue-500 text-white rounded px-2 py-1 text-xs"
              onClick={handleApplySize}
            >
              적용
            </button>
            <button
              className="flex-1 bg-gray-100 text-gray-600 rounded px-2 py-1 text-xs"
              onClick={onClose}
            >
              취소
            </button>
          </div>
        </div>
      )}

      {editMode === "furniture-rotate" && (
        <div className="px-3 py-2">
          <p className="text-xs text-gray-500 mb-1">회전 각도 (°)</p>
          <input
            autoFocus
            type="number"
            className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleApplyRotate()}
          />
          <div className="flex gap-2 mt-2">
            <button
              className="flex-1 bg-blue-500 text-white rounded px-2 py-1 text-xs"
              onClick={handleApplyRotate}
            >
              적용
            </button>
            <button
              className="flex-1 bg-gray-100 text-gray-600 rounded px-2 py-1 text-xs"
              onClick={onClose}
            >
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
