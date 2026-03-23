import { useFloorPlanStore } from "../store/floorPlanStore";

export default function StatusBar() {
  const { walls, furniture, scale, activeTool, selectedObjectId } =
    useFloorPlanStore();

  const toolLabels: Record<string, string> = {
    select: "선택 모드",
    wall: "벽 그리기 모드 (클릭으로 시작, Shift=직선, ESC=취소)",
    furniture: "가구 배치 모드",
  };

  const selectedWall = walls.find((w) => w.id === selectedObjectId);
  const selectedFurn = furniture.find((f) => f.id === selectedObjectId);

  return (
    <div className="flex items-center gap-4 px-4 py-1.5 bg-gray-800 text-gray-300 text-xs border-t border-gray-700">
      <span className="text-blue-400 font-medium">{toolLabels[activeTool]}</span>
      <span className="text-gray-500">|</span>
      <span>벽: {walls.length}개</span>
      <span>가구: {furniture.length}개</span>
      <span className="text-gray-500">|</span>
      <span>1px = {scale.toFixed(4)}m</span>
      {selectedWall && (
        <>
          <span className="text-gray-500">|</span>
          <span className="text-yellow-400">
            선택된 벽 ID: {selectedWall.id.slice(0, 6)}...
          </span>
        </>
      )}
      {selectedFurn && (
        <>
          <span className="text-gray-500">|</span>
          <span className="text-yellow-400">
            선택된 가구: {selectedFurn.label} ({(selectedFurn.width * scale).toFixed(2)}m × {(selectedFurn.height * scale).toFixed(2)}m)
          </span>
        </>
      )}
      <span className="ml-auto text-gray-500">
        휠=확대/축소 | 마우스 휠 클릭=패닝 | Del=삭제 | 우클릭=수정
      </span>
    </div>
  );
}
