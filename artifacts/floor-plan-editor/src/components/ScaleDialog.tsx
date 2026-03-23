import { useState } from "react";
import { useFloorPlanStore } from "../store/floorPlanStore";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ScaleDialog({ open, onClose }: Props) {
  const { scale, setScale } = useFloorPlanStore();
  const [pixelLen, setPixelLen] = useState("100");
  const [meterLen, setMeterLen] = useState("1");

  if (!open) return null;

  const handleApply = () => {
    const px = parseFloat(pixelLen);
    const m = parseFloat(meterLen);
    if (isNaN(px) || isNaN(m) || px <= 0 || m <= 0) return;
    setScale(m / px);
    onClose();
  };

  const currentMeterPerPixel = scale;
  const currentPixelPerMeter = 1 / scale;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white rounded-xl shadow-xl p-6 w-96">
        <h2 className="text-lg font-semibold text-gray-800 mb-1">스케일 설정</h2>
        <p className="text-sm text-gray-500 mb-4">
          도면의 기준 선 길이를 입력하여 픽셀 → 실제 길이를 보정합니다.
        </p>

        <div className="bg-blue-50 rounded-lg p-3 mb-4 text-xs text-blue-700">
          현재 스케일: 1px = {currentMeterPerPixel.toFixed(4)}m &nbsp;|&nbsp;
          1m = {currentPixelPerMeter.toFixed(1)}px
        </div>

        <div className="space-y-3">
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
              실제 길이 (미터)
            </label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              value={meterLen}
              onChange={(e) => setMeterLen(e.target.value)}
              placeholder="예: 3"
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
