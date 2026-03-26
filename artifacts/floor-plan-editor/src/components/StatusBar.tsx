import { useFloorPlanStore, unitFactor } from "../store/floorPlanStore";
import { distance } from "../lib/snapUtils";

export default function StatusBar() {
  const { walls, furniture, scale, scaleUnit, activeTool, selectedObjectIds } =
    useFloorPlanStore();

  const factor = unitFactor(scaleUnit);
  const u = scaleUnit;

  const toolLabels: Record<string, string> = {
    select: "선택 모드 — 드래그로 영역 선택 | Shift+클릭 = 추가 선택",
    wall: "벽 그리기 모드 (클릭으로 시작, Shift=직선, ESC=취소)",
    furniture: "가구 배치 모드",
  };

  const selectedWalls = walls.filter((w) => selectedObjectIds.includes(w.id));
  const selectedFurnitures = furniture.filter((f) => selectedObjectIds.includes(f.id));
  const total = selectedObjectIds.length;

  return (
    <div className="flex items-center gap-4 px-4 py-1.5 bg-gray-800 text-gray-300 text-xs border-t border-gray-700 overflow-hidden">
      <span className="text-blue-400 font-medium shrink-0">{toolLabels[activeTool]}</span>
      <span className="text-gray-500">|</span>
      <span className="shrink-0">벽: {walls.length}개</span>
      <span className="shrink-0">가구: {furniture.length}개</span>
      <span className="text-gray-500">|</span>
      <span className="shrink-0">1px = {(scale * factor).toFixed(u === "m" ? 4 : 2)}{u}</span>

      {total === 1 && selectedWalls.length === 1 && (() => {
        const w = selectedWalls[0];
        const len = distance(w.x1, w.y1, w.x2, w.y2) * scale * factor;
        return (
          <>
            <span className="text-gray-500">|</span>
            <span className="text-yellow-400 shrink-0">벽 선택됨 — {len.toFixed(2)}{u} (더블클릭으로 길이 수정)</span>
          </>
        );
      })()}
      {total === 1 && selectedFurnitures.length === 1 && (() => {
        const f = selectedFurnitures[0];
        return (
          <>
            <span className="text-gray-500">|</span>
            <span className="text-yellow-400 shrink-0">
              {f.label} — {(f.width * scale * factor).toFixed(2)}{u} × {(f.height * scale * factor).toFixed(2)}{u}
            </span>
          </>
        );
      })()}
      {total > 1 && (
        <>
          <span className="text-gray-500">|</span>
          <span className="text-yellow-400 shrink-0">
            {total}개 선택 (벽 {selectedWalls.length}개, 가구 {selectedFurnitures.length}개)
          </span>
        </>
      )}

      <span className="ml-auto text-gray-500 shrink-0">
        휠=확대/축소 | 휠클릭=패닝 | Del=삭제 | Ctrl+C/V=복사/붙여넣기 | Ctrl+G=그룹 | Ctrl+Shift+G=그룹해제 | 더블클릭=길이편집
      </span>
    </div>
  );
}
