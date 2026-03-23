import { useCallback, useEffect, useRef, useState } from "react";
import { useFloorPlanStore } from "../store/floorPlanStore";
import { nanoid } from "../lib/nanoid";
import {
  ClipboardPaste,
  FolderOpen,
  X,
  Wand2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ImageIcon,
} from "lucide-react";

interface Props {
  onClose: () => void;
}

type Tab = "paste" | "json";

interface ExtractedData {
  walls: { x1: number; y1: number; x2: number; y2: number }[];
  rooms: { label: string; cx: number; cy: number; w: number; h: number }[];
  imageWidthMm?: number;
  imageHeightMm?: number;
}

const CANVAS_W = 1200;
const CANVAS_H = 900;

export default function OpenDialog({ onClose }: Props) {
  const [tab, setTab] = useState<Tab>("paste");
  const [pastedImage, setPastedImage] = useState<string | null>(null);
  const [pastedMediaType, setPastedMediaType] = useState<string>("image/png");
  const [isDragOver, setIsDragOver] = useState(false);
  const [extractState, setExtractState] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [extractError, setExtractError] = useState<string>("");
  const [extractedData, setExtractedData] = useState<ExtractedData | null>(null);
  const [jsonError, setJsonError] = useState<string>("");

  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileImgRef = useRef<HTMLInputElement>(null);
  const fileJsonRef = useRef<HTMLInputElement>(null);

  const {
    loadFromJson,
    addWall,
    addFurniture,
    setBackgroundImage,
    setScale,
    clearAll,
  } = useFloorPlanStore();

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
            setPastedMediaType(item.type);
            setExtractState("idle");
            setExtractedData(null);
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

  const loadImageFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPastedImage(ev.target?.result as string);
      setPastedMediaType(file.type || "image/png");
      setExtractState("idle");
      setExtractedData(null);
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
    onClose();
  };

  const handleExtract = async () => {
    if (!pastedImage) return;
    setExtractState("loading");
    setExtractError("");
    setExtractedData(null);

    try {
      // Strip data URL prefix to get pure base64
      const base64 = pastedImage.split(",")[1];

      const res = await fetch(`/api/extract-floor-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mediaType: pastedMediaType }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const data: ExtractedData = await res.json();
      setExtractedData(data);
      setExtractState("success");
    } catch (err: unknown) {
      setExtractState("error");
      setExtractError(err instanceof Error ? err.message : "알 수 없는 오류");
    }
  };

  const applyExtracted = () => {
    if (!extractedData) return;
    if (!confirm("현재 도면을 지우고 추출된 도면을 적용할까요?")) return;
    clearAll();

    const { imageWidthMm, imageHeightMm } = extractedData;
    if (imageWidthMm && imageHeightMm) {
      const pixelWidth = CANVAS_W;
      const mPerPx = imageWidthMm / 1000 / pixelWidth;
      setScale(mPerPx);
    }

    for (const w of extractedData.walls) {
      addWall({
        id: nanoid(),
        x1: w.x1 * CANVAS_W,
        y1: w.y1 * CANVAS_H,
        x2: w.x2 * CANVAS_W,
        y2: w.y2 * CANVAS_H,
        thickness: 8,
      });
    }

    for (const r of extractedData.rooms) {
      addFurniture({
        id: nanoid(),
        x: (r.cx - r.w / 2) * CANVAS_W,
        y: (r.cy - r.h / 2) * CANVAS_H,
        width: r.w * CANVAS_W,
        height: r.h * CANVAS_H,
        label: r.label,
        rotation: 0,
      });
    }

    if (pastedImage) setBackgroundImage(pastedImage);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-[680px] max-h-[90vh] flex flex-col overflow-hidden">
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
              tab === "paste"
                ? "text-blue-600 border-b-2 border-blue-500"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <ClipboardPaste size={15} />
            이미지 붙여넣기 / AI 추출
          </button>
          <button
            onClick={() => setTab("json")}
            className={`flex-1 py-3 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              tab === "json"
                ? "text-blue-600 border-b-2 border-blue-500"
                : "text-gray-500 hover:text-gray-700"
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
                ref={dropZoneRef}
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`relative border-2 border-dashed rounded-xl transition-all ${
                  isDragOver
                    ? "border-blue-400 bg-blue-50"
                    : pastedImage
                    ? "border-gray-200 bg-gray-50"
                    : "border-gray-300 bg-gray-50 hover:border-blue-300 hover:bg-blue-50/30"
                } cursor-pointer`}
                onClick={() => !pastedImage && fileImgRef.current?.click()}
              >
                {pastedImage ? (
                  <div className="relative">
                    <img
                      src={pastedImage}
                      alt="붙여넣은 도면"
                      className="w-full max-h-64 object-contain rounded-xl"
                    />
                    <button
                      className="absolute top-2 right-2 bg-white/90 hover:bg-white rounded-full p-1 shadow text-gray-500 hover:text-red-500 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPastedImage(null);
                        setExtractState("idle");
                        setExtractedData(null);
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                    <ImageIcon size={36} className="text-gray-300 mb-3" />
                    <p className="text-sm font-medium text-gray-600 mb-1">
                      Ctrl+V로 붙여넣거나 여기에 드래그
                    </p>
                    <p className="text-xs text-gray-400">또는 클릭하여 이미지 파일 선택</p>
                    <p className="text-xs text-blue-400 mt-2 font-medium">
                      PNG, JPG, WebP 지원
                    </p>
                  </div>
                )}
              </div>
              <input
                ref={fileImgRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageFileChange}
              />

              {/* Hint */}
              {!pastedImage && (
                <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3">
                  <p className="text-xs text-blue-700 font-medium mb-1">사용 방법</p>
                  <ol className="text-xs text-blue-600 space-y-0.5 list-decimal list-inside">
                    <li>도면 이미지를 클립보드에 복사하세요</li>
                    <li>이 창에서 Ctrl+V를 누르면 이미지가 나타납니다</li>
                    <li>"AI로 도면 추출" 버튼을 클릭하세요</li>
                    <li>잠시 후 벽과 방이 자동으로 그려집니다</li>
                  </ol>
                </div>
              )}

              {/* Action buttons */}
              {pastedImage && (
                <div className="flex gap-3">
                  <button
                    onClick={useAsBackground}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <ImageIcon size={16} />
                    배경 이미지로만 사용
                  </button>
                  <button
                    onClick={handleExtract}
                    disabled={extractState === "loading"}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
                  >
                    {extractState === "loading" ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        AI 분석 중...
                      </>
                    ) : (
                      <>
                        <Wand2 size={16} />
                        AI로 도면 추출
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Extract result */}
              {extractState === "error" && (
                <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  <AlertCircle size={16} className="text-red-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-red-700">추출 실패</p>
                    <p className="text-xs text-red-600 mt-0.5">{extractError}</p>
                  </div>
                </div>
              )}

              {extractState === "success" && extractedData && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 size={16} className="text-emerald-600" />
                    <p className="text-sm font-medium text-emerald-700">추출 완료!</p>
                  </div>
                  <div className="text-xs text-emerald-700 space-y-0.5 mb-3">
                    <p>벽 세그먼트: {extractedData.walls.length}개</p>
                    <p>방/공간: {extractedData.rooms.length}개</p>
                    {extractedData.imageWidthMm && (
                      <p>
                        도면 크기: {(extractedData.imageWidthMm / 1000).toFixed(1)}m ×{" "}
                        {((extractedData.imageHeightMm ?? 0) / 1000).toFixed(1)}m
                      </p>
                    )}
                  </div>
                  <button
                    onClick={applyExtracted}
                    className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    도면에 적용하기
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "json" && (
            <div className="space-y-4">
              <div
                className="border-2 border-dashed border-gray-300 rounded-xl bg-gray-50 hover:border-blue-300 hover:bg-blue-50/30 transition-all cursor-pointer"
                onClick={() => fileJsonRef.current?.click()}
              >
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <FolderOpen size={36} className="text-gray-300 mb-3" />
                  <p className="text-sm font-medium text-gray-600 mb-1">JSON 파일 열기</p>
                  <p className="text-xs text-gray-400">클릭하여 파일 선택</p>
                  <p className="text-xs text-blue-400 mt-2 font-medium">.json 파일만 지원</p>
                </div>
              </div>
              <input
                ref={fileJsonRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleJsonFileChange}
              />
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
