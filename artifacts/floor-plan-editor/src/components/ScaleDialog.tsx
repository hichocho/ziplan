import { useState } from "react";
import { useFloorPlanStore, ScaleUnit, unitFactor } from "../store/floorPlanStore";

interface Props {
  open: boolean;
  onClose: () => void;
}

const UNIT_LABELS: Record<ScaleUnit, string> = { m: "미터 (m)", cm: "센티미터 (cm)", mm: "밀리미터 (mm)" };
const UNIT_PLACEHOLDER: Record<ScaleUnit, string> = { m: "예: 3", cm: "예: 300", mm: "예: 3000" };

export default function ScaleDialog({ open, onClose }: Props) {
  const { scale, scaleUnit, setScale, setScaleUnit } = useFloorPlanStore();
  const [pixelLen, setPixelLen] = useState("100");
  const [realLen, setRealLen] = useState("1");
  const [unit, setUnit] = useState<ScaleUnit>(scaleUnit);

  if (!open) return null;

  const factor = unitFactor(unit);
  const currentInUnit = scale * factor;

  const handleApply = () => {
    const px = parseFloat(pixelLen);
    const real = parseFloat(realLen);
    if (isNaN(px) || isNaN(real) || px <= 0 || real <= 0) return;
    const realInMeters = real / factor;
    setScale(realInMeters / px);
    setScaleUnit(unit);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white rounded-xl shadow-xl p-6 w-96">
        <h2 className="text-lg font-semibold text-gray-800 mb-1">스케일 설정</h2>
        <p className="text-sm text-gray-500 mb-4">
          기준 선의 픽셀 길이와 실제 길이를 입력해 스케일을 보정합니다.
        </p>

        <div className="bg-blue-50 rounded-lg p-3 mb-4 text-xs text-blue-700">
          현재: 1px = {currentInUnit.toFixed(4)}{unit} &nbsp;|&nbsp;
          1{unit} = {(1 / currentInUnit).toFixed(1)}px
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">단위</label>
            <div className="flex gap-2">
              {(["m", "cm", "mm"] as ScaleUnit[]).map((u) => (
                <button
                  key={u}
                  onClick={() => setUnit(u)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-all ${
                    unit === u
                      ? "bg-blue-500 text-white border-blue-500"
                      : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              기준 선 픽셀 길이
            </label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              value={pixelLen}
              onChange={(e) => setPixelLen(e.target.value)}
              placeholder="예: 100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              실제 길이 ({UNIT_LABELS[unit]})
            </label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              value={realLen}
              onChange={(e) => setRealLen(e.target.value)}
              placeholder={UNIT_PLACEHOLDER[unit]}
            />
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button
            className="flex-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            onClick={handleApply}
          >
            적용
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
