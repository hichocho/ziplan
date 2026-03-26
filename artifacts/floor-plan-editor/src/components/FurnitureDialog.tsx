import { useState } from "react";
import { useFloorPlanStore } from "../store/floorPlanStore";
import { nanoid } from "../lib/nanoid";

interface Props {
  open: boolean;
  onClose: () => void;
}

const PRESETS = [
  { label: "안방", w: 3.6, h: 3.6 },
  { label: "거실", w: 3.6, h: 3.6 },
  { label: "소파", w: 2.0, h: 0.9 },
  { label: "침대", w: 1.6, h: 2.0 },
  { label: "책상", w: 1.2, h: 0.6 },
  { label: "테이블", w: 1.2, h: 0.8 },
  { label: "의자", w: 0.5, h: 0.5 },
  { label: "욕조", w: 1.7, h: 0.8 },
  { label: "화장실", w: 0.6, h: 0.6 },
  { label: "냉장고", w: 0.7, h: 0.7 },
];

export default function FurnitureDialog({ open, onClose }: Props) {
  const { addFurniture, scale } = useFloorPlanStore();
  const [label, setLabel] = useState("섹션");
  const [width, setWidth] = useState("1.0");
  const [height, setHeight] = useState("1.0");

  if (!open) return null;

  const handleAdd = () => {
    const w = parseFloat(width);
    const h = parseFloat(height);
    if (isNaN(w) || isNaN(h) || w <= 0 || h <= 0) return;
    addFurniture({
      id: nanoid(),
      x: 100,
      y: 100,
      width: w / scale,
      height: h / scale,
      rotation: 0,
      label,
    });
    onClose();
  };

  const applyPreset = (preset: (typeof PRESETS)[0]) => {
    setLabel(preset.label);
    setWidth(String(preset.w));
    setHeight(String(preset.h));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white rounded-xl shadow-xl p-6 w-96">
        <h2 className="text-lg font-semibold text-gray-800 mb-1">섹션 추가</h2>
        <p className="text-sm text-gray-500 mb-4">
          방이나 가구 크기를 미터 단위로 입력하세요.
        </p>

        <div className="mb-3">
          <p className="text-xs font-medium text-gray-600 mb-2">프리셋</p>
          <div className="grid grid-cols-4 gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                className="text-xs py-1 px-2 rounded-lg bg-gray-100 hover:bg-blue-50 hover:text-blue-600 text-gray-600 transition-colors"
                onClick={() => applyPreset(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">이름</label>
            <input
              type="text"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">가로 (m)</label>
              <input
                type="number"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">세로 (m)</label>
              <input
                type="number"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button
            className="flex-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            onClick={handleAdd}
          >
            추가
          </button>
          <button
            className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            onClick={onClose}
          >
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
