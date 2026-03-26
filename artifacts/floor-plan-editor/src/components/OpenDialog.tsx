import { useCallback, useEffect, useRef, useState } from "react";
import { useFloorPlanStore } from "../store/floorPlanStore";
import { nanoid } from "../lib/nanoid";
import { extractWallsFromImage } from "../lib/localExtract";
import {
  ClipboardPaste,
  FolderOpen,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ImageIcon,
  Cpu,
  FlipHorizontal2,
} from "lucide-react";

interface Props {
  onClose: () => void;
}

type Tab = "paste" | "json";

interface LocalExtractedData {
  walls: { x1: number; y1: number; x2: number; y2: number }[];
}

const CANVAS_W = 1200;
const CANVAS_H = 900;

export default function OpenDialog({ onClose }: Props) {
  const [tab, setTab] = useState<Tab>("paste");
  const [pastedImage, setPastedImage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [extractState, setExtractState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [extractError, setExtractError] = useState<string>("");
  const [progressMsg, setProgressMsg] = useState<string>("");
  const [localData, setLocalData] = useState<LocalExtractedData | null>(null);

  const [jsonError, setJsonError] = useState<string>("");

  const fileImgRef = useRef<HTMLInputElement>(null);
  const fileJsonRef = useRef<HTMLInputElement>(null);

  const { loadFromJson, addWall, setBackgroundImage, setBackgroundFlipped, clearAll } = useFloorPlanStore();

  const [flipped, setFlipped] = useState(false);

  // Paste listener
  useEffect(() => {
    const handler = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (!file) continue;
          const reader = new FileReader();
          reader.onload = (ev) => {
            setPastedImage(ev.target?.result as string);
            resetExtract();
          };
          reader.readAsDataURL(file);
          e.preventDefault();
          break;
        }
      }
    };
    window.addEventListener("paste", handler);
    return () => window.removeEventListener("paste", handler);
  }, []);

  const resetExtract = () => {
    setExtractState("idle");
    setExtractError("");
    setProgressMsg("");
    setLocalData(null);
    setFlipped(false);
  };

  const loadImageFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPastedImage(ev.target?.result as string);
      resetExtract();
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) loadImageFile(file);
    },
    [loadImageFile]
  );

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImageFile(file);
    e.target.value = "";
  };

  const handleJsonFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        loadFromJson(ev.target?.result as string);
        onClose();
      } catch {
        setJsonError("유효하지 않은 JSON 파일입니다.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const useAsBackground = () => {
    if (!pastedImage) return;
    setBackgroundImage(pastedImage);
    setBackgroundFlipped(flipped);
    onClose();
  };

  const handleLocalExtract = async () => {
    if (!pastedImage) return;
    setExtractState("loading");
    setExtractError("");
    setLocalData(null);

    try {
      const walls = await extractWallsFromImage(pastedImage, setProgressMsg);
      setLocalData({ walls });
      setExtractState("success");
    } catch (err: unknown) {
      setExtractState("error");
      setExtractError(err instanceof Error ? err.message : "알 수 없는 오류");
    }
  };

  const applyLocalExtracted = () => {
    if (!localData) return;
    if (!confirm("현재 도면을 지우고 추출된 벽을 적용할까요?")) return;
    clearAll();
    for (const w of localData.walls) {
      addWall({
        id: nanoid(),
        x1: w.x1 * CANVAS_W,
        y1: w.y1 * CANVAS_H,
        x2: w.x2 * CANVAS_W,
        y2: w.y2 * CANVAS_H,
        thickness: 8,
      });
    }
    if (pastedImage) {
      setBackgroundImage(pastedImage);
      setBackgroundFlipped(flipped);
    }
    onClose();
  };

  const isLoading = extractState === "loading";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-[640px] max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-800">도면 가져오기</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100">
          <button
            onClick={() => setTab("paste")}
            className={`flex-1 py-3 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              tab === "paste" ? "text-blue-600 border-b-2 border-blue-500" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <ClipboardPaste size={15} />
            이미지 붙여넣기 / 도면 추출
          </button>
          <button
            onClick={() => setTab("json")}
            className={`flex-1 py-3 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              tab === "json" ? "text-blue-600 border-b-2 border-blue-500" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <FolderOpen size={15} />
            JSON 파일 열기
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === "paste" && (
            <div className="space-y-4">
              {/* Drop zone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`relative border-2 border-dashed rounded-xl transition-all ${
                  isDragOver
                    ? "border-blue-400 bg-blue-50"
                    : pastedImage
                    ? "border-gray-200 bg-gray-50"
                    : "border-gray-300 bg-gray-50 hover:border-blue-300 hover:bg-blue-50/30"
                } ${!pastedImage ? "cursor-pointer" : ""}`}
                onClick={() => !pastedImage && fileImgRef.current?.click()}
              >
                {pastedImage ? (
                  <div className="relative">
                    <img
                      src={pastedImage}
                      alt="붙여넣은 도면"
                      className="w-full max-h-52 object-contain rounded-xl transition-transform duration-200"
                      style={flipped ? { transform: "scaleX(-1)" } : undefined}
                    />
                    <button
                      className="absolute top-2 right-2 bg-white/90 hover:bg-white rounded-full p-1 shadow text-gray-500 hover:text-red-500 transition-colors"
                      onClick={(e) => { e.stopPropagation(); setPastedImage(null); resetExtract(); }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                    <ImageIcon size={32} className="text-gray-300 mb-3" />
                    <p className="text-sm font-medium text-gray-600 mb-1">Ctrl+V로 붙여넣거나 드래그</p>
                    <p className="text-xs text-gray-400">또는 클릭하여 이미지 파일 선택 (PNG, JPG, WebP)</p>
                  </div>
                )}
              </div>
              <input ref={fileImgRef} type="file" accept="image/*" className="hidden" onChange={handleImageFileChange} />

              {/* Hint when no image */}
              {!pastedImage && (
                <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3">
                  <p className="text-xs font-medium text-blue-700 mb-1">사용 방법</p>
                  <ol className="text-xs text-blue-600 space-y-0.5 list-decimal list-inside">
                    <li>도면 이미지를 클립보드에 복사한 후 Ctrl+V로 붙여넣기</li>
                    <li>아래에서 원하는 처리 방식을 선택하세요</li>
                  </ol>
                </div>
              )}

              {/* Action buttons */}
              {pastedImage && (
                <div className="space-y-2">
                  {/* Flip toggle */}
                  <button
                    onClick={() => setFlipped((f) => !f)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 border rounded-lg text-sm transition-all text-left ${
                      flipped
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <FlipHorizontal2 size={18} className={flipped ? "text-indigo-500" : "text-gray-400"} />
                    <span className="font-medium">좌우 반전</span>
                    {flipped && (
                      <span className="ml-auto text-xs bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full font-medium">
                        ON
                      </span>
                    )}
                  </button>

                  {/* Background only */}
                  <button
                    onClick={useAsBackground}
                    className="w-full flex items-center gap-3 px-4 py-3 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left"
                  >
                    <ImageIcon size={18} className="text-gray-400 shrink-0" />
                    <div>
                      <div className="font-medium">배경 이미지로만 사용</div>
                      <div className="text-xs text-gray-400">도면을 배경에 깔고 벽을 직접 그립니다</div>
                    </div>
                  </button>

                  {/* Local extraction */}
                  <button
                    onClick={handleLocalExtract}
                    disabled={isLoading}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm text-left transition-all border ${
                      extractState === "success"
                        ? "border-emerald-300 bg-emerald-50"
                        : "border-indigo-200 bg-indigo-50 hover:bg-indigo-100"
                    } disabled:opacity-50`}
                  >
                    {isLoading ? (
                      <Loader2 size={18} className="text-indigo-500 shrink-0 animate-spin" />
                    ) : extractState === "success" ? (
                      <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
                    ) : (
                      <Cpu size={18} className="text-indigo-500 shrink-0" />
                    )}
                    <div className="flex-1">
                      <div className="font-medium text-indigo-800 flex items-center gap-2">
                        로컬 처리로 벽 추출
                        <span className="text-[10px] bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded font-medium">
                          무료 · API 불필요
                        </span>
                      </div>
                      <div className="text-xs text-indigo-600">
                        {isLoading ? progressMsg : "OpenCV.js로 엣지/선분 검출 — 브라우저에서 직접 처리"}
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* Error */}
              {extractState === "error" && (
                <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  <AlertCircle size={16} className="text-red-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-red-700">추출 실패</p>
                    <p className="text-xs text-red-600 mt-0.5">{extractError}</p>
                  </div>
                </div>
              )}

              {/* Local result */}
              {extractState === "success" && localData && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 size={16} className="text-emerald-600" />
                    <p className="text-sm font-medium text-emerald-700">추출 완료</p>
                  </div>
                  <p className="text-xs text-emerald-700 mb-3">
                    벽 세그먼트 {localData.walls.length}개 검출됨
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={handleLocalExtract}
                      className="flex-1 py-2 border border-emerald-300 text-emerald-700 rounded-lg text-xs font-medium hover:bg-emerald-100 transition-colors"
                    >
                      다시 추출
                    </button>
                    <button
                      onClick={applyLocalExtracted}
                      className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-medium transition-colors"
                    >
                      도면에 적용하기
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "json" && (
            <div className="space-y-4">
              <div
                className={`border-2 border-dashed rounded-xl bg-gray-50 transition-all cursor-pointer ${
                  isDragOver ? "border-blue-400 bg-blue-50 scale-[1.01]" : "border-gray-300 hover:border-blue-300 hover:bg-blue-50/30"
                }`}
                onClick={() => fileJsonRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const file = Array.from(e.dataTransfer.files).find(
                    (f) => f.name.endsWith(".json") || f.type === "application/json"
                  );
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => {
                    try {
                      loadFromJson(ev.target?.result as string);
                      onClose();
                    } catch {
                      setJsonError("유효하지 않은 JSON 파일입니다.");
                    }
                  };
                  reader.readAsText(file);
                }}
              >
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <FolderOpen size={36} className={`mb-3 transition-colors ${isDragOver ? "text-blue-400" : "text-gray-300"}`} />
                  <p className="text-sm font-medium text-gray-600 mb-1">JSON 파일 열기</p>
                  <p className="text-xs text-gray-400">클릭하거나 파일을 여기에 드래그</p>
                  <p className="text-xs text-blue-400 mt-2 font-medium">.json 파일만 지원</p>
                </div>
              </div>
              <input ref={fileJsonRef} type="file" accept=".json" className="hidden" onChange={handleJsonFileChange} />

              <div className="bg-emerald-50 border border-emerald-100 rounded-lg px-4 py-3">
                <p className="text-xs font-medium text-emerald-700 mb-1">저장된 도면 불러오기</p>
                <ol className="text-xs text-emerald-600 space-y-0.5 list-decimal list-inside">
                  <li>왼쪽 툴바 "저장" 버튼으로 도면을 JSON 파일로 내보내기</li>
                  <li>이 탭에서 파일을 선택하거나 드래그해서 불러오기</li>
                  <li>캔버스 위에 JSON 파일을 바로 드래그해도 됩니다</li>
                </ol>
              </div>

              {jsonError && (
                <div className="flex items-center gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm">
                  <AlertCircle size={15} />
                  {jsonError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
