import { useState, useRef, useEffect } from "react";
import { Download, LayoutGrid, X, ChevronRight, Loader2 } from "lucide-react";
import { useFloorPlanStore } from "../store/floorPlanStore";

function captureCanvasThumbnail(): string | null {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas");
  if (!canvas) return null;
  try {
    const thumb = document.createElement("canvas");
    thumb.width = 400;
    thumb.height = 260;
    const ctx = thumb.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#f8f9fa";
    ctx.fillRect(0, 0, 400, 260);
    ctx.drawImage(canvas, 0, 0, 400, 260);
    return thumb.toDataURL("image/jpeg", 0.75);
  } catch {
    return null;
  }
}

interface Props {
  onClose: () => void;
}

type Step = "choose" | "gallery-form";

export default function SavePanel({ onClose }: Props) {
  const { saveToJson, walls, furniture, labels, scale, scaleUnit, groups } = useFloorPlanStore();

  const [step, setStep] = useState<Step>("choose");
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    floorType: "",
    roomCount: "",
    bathroomCount: "",
    region: "",
  });
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === "gallery-form") {
      setTimeout(() => titleRef.current?.focus(), 80);
    }
  }, [step]);

  const handleDownload = () => {
    saveToJson();
    onClose();
  };

  const handleGallerySave = async () => {
    if (!form.title.trim()) { titleRef.current?.focus(); return; }
    setUploading(true);
    try {
      const thumbnail = captureCanvasThumbnail() ?? "";
      const planJson = JSON.stringify({ scale, scaleUnit, walls, furniture, labels, groups });
      const res = await fetch("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          thumbnail,
          planJson,
          floorType: form.floorType.trim(),
          roomCount: Number(form.roomCount) || 0,
          bathroomCount: Number(form.bathroomCount) || 0,
          region: form.region.trim(),
        }),
      });
      if (!res.ok) throw new Error("업로드 실패");
      onClose();
    } catch {
      alert("갤러리 저장에 실패했습니다.");
    } finally {
      setUploading(false);
    }
  };

  const inputCls = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-300 transition-all bg-white placeholder:text-gray-300";
  const labelCls = "block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-start" onClick={onClose}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/20" />

      {/* Panel — slides up from bottom-left (toolbar area) */}
      <div
        className="relative ml-[68px] mb-[140px] bg-white rounded-2xl shadow-2xl border border-gray-100 w-80 animate-slide-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            {step === "gallery-form" && (
              <button
                onClick={() => setStep("choose")}
                className="p-1 rounded-md hover:bg-gray-100 text-gray-400 transition-colors"
              >
                <ChevronRight size={15} className="rotate-180" />
              </button>
            )}
            <span className="text-[13px] font-semibold text-gray-700">
              {step === "choose" ? "저장 방식 선택" : "갤러리에 올리기"}
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-gray-100 text-gray-400 transition-colors">
            <X size={15} />
          </button>
        </div>

        {/* Step: Choose */}
        {step === "choose" && (
          <div className="p-3 space-y-2">
            <button
              onClick={handleDownload}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border-2 border-gray-100 hover:border-blue-200 hover:bg-blue-50 text-left transition-all group"
            >
              <div className="w-9 h-9 rounded-lg bg-gray-100 group-hover:bg-blue-100 flex items-center justify-center shrink-0 transition-colors">
                <Download size={17} className="text-gray-500 group-hover:text-blue-600" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-gray-700 group-hover:text-blue-700">JSON 다운로드</p>
                <p className="text-[11px] text-gray-400 mt-0.5">도면을 파일로 저장합니다</p>
              </div>
            </button>

            <button
              onClick={() => setStep("gallery-form")}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border-2 border-gray-100 hover:border-violet-200 hover:bg-violet-50 text-left transition-all group"
            >
              <div className="w-9 h-9 rounded-lg bg-gray-100 group-hover:bg-violet-100 flex items-center justify-center shrink-0 transition-colors">
                <LayoutGrid size={17} className="text-gray-500 group-hover:text-violet-600" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-gray-700 group-hover:text-violet-700">갤러리에 저장</p>
                <p className="text-[11px] text-gray-400 mt-0.5">모두가 볼 수 있는 갤러리에 공유합니다</p>
              </div>
            </button>
          </div>
        )}

        {/* Step: Gallery metadata form */}
        {step === "gallery-form" && (
          <div className="p-4 space-y-3">
            {/* Title */}
            <div>
              <label className={labelCls}>제목 <span className="text-red-400">*</span></label>
              <input
                ref={titleRef}
                className={inputCls}
                placeholder="예: 우리집 34평 아파트"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && handleGallerySave()}
              />
            </div>

            {/* Floor type */}
            <div>
              <label className={labelCls}>평면 유형</label>
              <input
                className={inputCls}
                placeholder="예: 아파트 34평, 오피스텔 20평"
                value={form.floorType}
                onChange={(e) => setForm((p) => ({ ...p, floorType: e.target.value }))}
              />
            </div>

            {/* Room & Bath counts */}
            <div className="flex gap-3">
              <div className="flex-1">
                <label className={labelCls}>방 개수</label>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  max={20}
                  placeholder="0"
                  value={form.roomCount}
                  onChange={(e) => setForm((p) => ({ ...p, roomCount: e.target.value }))}
                />
              </div>
              <div className="flex-1">
                <label className={labelCls}>화장실 개수</label>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  max={10}
                  placeholder="0"
                  value={form.bathroomCount}
                  onChange={(e) => setForm((p) => ({ ...p, bathroomCount: e.target.value }))}
                />
              </div>
            </div>

            {/* Region */}
            <div>
              <label className={labelCls}>지역명</label>
              <input
                className={inputCls}
                placeholder="예: 서울 강남구, 부산 해운대"
                value={form.region}
                onChange={(e) => setForm((p) => ({ ...p, region: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && handleGallerySave()}
              />
            </div>

            <button
              onClick={handleGallerySave}
              disabled={uploading || !form.title.trim()}
              className="w-full py-2.5 rounded-xl bg-violet-500 hover:bg-violet-600 disabled:opacity-50 text-white text-[13px] font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {uploading ? (
                <><Loader2 size={14} className="animate-spin" /> 저장 중...</>
              ) : (
                <><LayoutGrid size={14} /> 갤러리에 저장하기</>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
