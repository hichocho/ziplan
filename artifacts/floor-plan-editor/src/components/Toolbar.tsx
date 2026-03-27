import { useRef } from "react";
import { useFloorPlanStore, Tool } from "../store/floorPlanStore";
import {
  MousePointer2,
  Pencil,
  Square,
  Grid,
  Upload,
  Save,
  FolderOpen,
  Trash2,
  SlidersHorizontal,
  Undo2,
  Redo2,
  Maximize2,
  Type,
  Wand2,
} from "lucide-react";

interface Props {
  onAddFurniture: () => void;
  onSetScale: () => void;
  onOpenFile: () => void;
  onFitToView: () => void;
  onSave: () => void;
}

const tools: { id: Tool; label: string; icon: React.ReactNode }[] = [
  { id: "select", label: "선택", icon: <MousePointer2 size={18} /> },
  { id: "wall", label: "벽 그리기", icon: <Pencil size={18} /> },
  { id: "text", label: "텍스트", icon: <Type size={18} /> },
];

export default function Toolbar({ onAddFurniture, onSetScale, onOpenFile, onFitToView, onSave }: Props) {
  const {
    activeTool,
    setActiveTool,
    gridEnabled,
    setGridEnabled,
    backgroundImage,
    backgroundOpacity,
    setBackgroundImage,
    setBackgroundOpacity,
    clearAll,
    undo,
    redo,
    canUndo,
    canRedo,
    autoFillWalls,
    furniture,
  } = useFloorPlanStore();

  const bgInputRef = useRef<HTMLInputElement>(null);

  const handleBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setBackgroundImage(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="flex flex-col gap-1 p-2 bg-white border-r border-gray-200 shadow-sm select-none">
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide px-2 pt-1 pb-0.5">
        도구
      </div>

      {tools.map((t) => (
        <button
          key={t.id}
          title={t.label}
          onClick={() => setActiveTool(t.id)}
          className={`flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs transition-all ${
            activeTool === t.id
              ? "bg-blue-500 text-white shadow-sm"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          {t.icon}
          <span className="text-[10px]">{t.label}</span>
        </button>
      ))}

      <button
        title="섹션 추가"
        onClick={onAddFurniture}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-all"
      >
        <Square size={18} />
        <span className="text-[10px]">섹션</span>
      </button>

      <div className="border-t border-gray-100 my-1" />
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide px-2 pb-0.5">
        편집
      </div>

      <button
        title="되돌리기 (Ctrl+Z)"
        onClick={undo}
        disabled={!canUndo}
        className={`flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs transition-all ${
          canUndo
            ? "text-gray-600 hover:bg-gray-100"
            : "text-gray-300 cursor-not-allowed"
        }`}
      >
        <Undo2 size={18} />
        <span className="text-[10px]">되돌리기</span>
      </button>

      <button
        title="앞으로가기 (Ctrl+Y)"
        onClick={redo}
        disabled={!canRedo}
        className={`flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs transition-all ${
          canRedo
            ? "text-gray-600 hover:bg-gray-100"
            : "text-gray-300 cursor-not-allowed"
        }`}
      >
        <Redo2 size={18} />
        <span className="text-[10px]">앞으로</span>
      </button>

      <button
        title="전체 도면 화면에 맞추기 (H)"
        onClick={onFitToView}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-all"
      >
        <Maximize2 size={18} />
        <span className="text-[10px]">전체보기</span>
      </button>

      <button
        title="섹션 테두리를 따라 빠진 벽 자동 생성"
        onClick={() => {
          if (furniture.length === 0) { alert("먼저 섹션을 추가하세요."); return; }
          autoFillWalls();
        }}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-violet-600 hover:bg-violet-50 transition-all"
      >
        <Wand2 size={18} />
        <span className="text-[10px]">벽채우기</span>
      </button>

      <div className="border-t border-gray-100 my-1" />
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide px-2 pb-0.5">
        설정
      </div>

      <button
        title="스케일 설정"
        onClick={onSetScale}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-all"
      >
        <SlidersHorizontal size={18} />
        <span className="text-[10px]">스케일</span>
      </button>

      <button
        title={gridEnabled ? "그리드 끄기" : "그리드 켜기"}
        onClick={() => setGridEnabled(!gridEnabled)}
        className={`flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs transition-all ${
          gridEnabled
            ? "bg-emerald-50 text-emerald-600"
            : "text-gray-400 hover:bg-gray-100"
        }`}
      >
        <Grid size={18} />
        <span className="text-[10px]">그리드</span>
      </button>

      <button
        title="배경 이미지 업로드"
        onClick={() => bgInputRef.current?.click()}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-all"
      >
        <Upload size={18} />
        <span className="text-[10px]">배경</span>
      </button>
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleBgUpload}
      />

      {backgroundImage && (
        <div className="px-1">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={backgroundOpacity}
            onChange={(e) => setBackgroundOpacity(parseFloat(e.target.value))}
            className="w-full h-1 accent-blue-500"
            title="배경 투명도"
          />
          <div className="text-[9px] text-gray-400 text-center">
            투명도 {Math.round(backgroundOpacity * 100)}%
          </div>
        </div>
      )}

      <div className="border-t border-gray-100 my-1" />
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide px-2 pb-0.5">
        파일
      </div>

      <button
        title="저장"
        onClick={onSave}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-all"
      >
        <Save size={18} />
        <span className="text-[10px]">저장</span>
      </button>

      <button
        title="도면 가져오기 (이미지 붙여넣기 / AI 추출 / JSON)"
        onClick={onOpenFile}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-all"
      >
        <FolderOpen size={18} />
        <span className="text-[10px]">열기</span>
      </button>

      <button
        title="모두 지우기"
        onClick={() => {
          if (confirm("모든 도면을 지울까요?")) clearAll();
        }}
        className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs text-red-400 hover:bg-red-50 transition-all"
      >
        <Trash2 size={18} />
        <span className="text-[10px]">초기화</span>
      </button>
    </div>
  );
}
