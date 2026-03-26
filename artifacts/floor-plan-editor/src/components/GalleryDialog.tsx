import { useState, useEffect, useCallback } from "react";
import { X, Upload, Trash2, ImageOff, FolderOpen } from "lucide-react";
import { useFloorPlanStore } from "../store/floorPlanStore";

interface GalleryItem {
  id: number;
  title: string;
  thumbnail: string;
  createdAt: string;
}

interface Props {
  onClose: () => void;
}

function captureCanvasThumbnail(): string | null {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas");
  if (!canvas) return null;
  try {
    const thumb = document.createElement("canvas");
    thumb.width = 320;
    thumb.height = 200;
    const ctx = thumb.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#f8f9fa";
    ctx.fillRect(0, 0, 320, 200);
    ctx.drawImage(canvas, 0, 0, 320, 200);
    return thumb.toDataURL("image/jpeg", 0.7);
  } catch {
    return null;
  }
}

export default function GalleryDialog({ onClose }: Props) {
  const { loadFromJson, walls, furniture, labels, scale, scaleUnit, groups } = useFloorPlanStore();

  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("내 도면");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchGallery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/gallery");
      if (!res.ok) throw new Error("서버 오류");
      const data = await res.json();
      setItems(data);
    } catch {
      setError("갤러리를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchGallery(); }, [fetchGallery]);

  const handleUpload = async () => {
    if (!uploadTitle.trim()) return;
    setUploading(true);
    try {
      const thumbnail = captureCanvasThumbnail() ?? "";
      const planJson = JSON.stringify({ scale, scaleUnit, walls, furniture, labels, groups });
      const res = await fetch("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: uploadTitle.trim(), thumbnail, planJson }),
      });
      if (!res.ok) throw new Error("업로드 실패");
      setShowUploadForm(false);
      setUploadTitle("내 도면");
      await fetchGallery();
    } catch {
      alert("업로드에 실패했습니다.");
    } finally {
      setUploading(false);
    }
  };

  const handleLoad = async (id: number) => {
    try {
      const res = await fetch(`/api/gallery/${id}`);
      if (!res.ok) throw new Error("불러오기 실패");
      const data = await res.json();
      loadFromJson(data.planJson);
      onClose();
    } catch {
      alert("도면을 불러오지 못했습니다.");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("이 도면을 갤러리에서 삭제할까요?")) return;
    setDeletingId(id);
    try {
      await fetch(`/api/gallery/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch {
      alert("삭제에 실패했습니다.");
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-[860px] max-w-[95vw] max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-base font-semibold text-gray-800">도면 갤러리</h2>
            <p className="text-xs text-gray-400 mt-0.5">업로드된 도면을 불러오거나 현재 도면을 공유하세요</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowUploadForm(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-[12px] font-medium transition-colors"
            >
              <Upload size={13} />
              현재 도면 올리기
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors text-gray-500">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Upload Form */}
        {showUploadForm && (
          <div className="px-6 py-3 bg-blue-50 border-b border-blue-100 flex items-center gap-3">
            <span className="text-[12px] text-blue-700 font-medium shrink-0">도면 제목</span>
            <input
              autoFocus
              className="flex-1 border border-blue-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-300 bg-white"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleUpload(); if (e.key === "Escape") setShowUploadForm(false); }}
              placeholder="예: 우리집 평면도"
            />
            <button
              onClick={handleUpload}
              disabled={uploading || !uploadTitle.trim()}
              className="px-3 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white text-[12px] font-medium transition-colors shrink-0"
            >
              {uploading ? "업로드 중..." : "올리기"}
            </button>
            <button
              onClick={() => setShowUploadForm(false)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 text-[12px] hover:bg-gray-50 transition-colors"
            >
              취소
            </button>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center h-48 text-gray-400 text-sm">
              갤러리 불러오는 중...
            </div>
          )}
          {error && (
            <div className="flex items-center justify-center h-48 text-red-400 text-sm">{error}</div>
          )}
          {!loading && !error && items.length === 0 && (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-gray-400">
              <ImageOff size={36} strokeWidth={1.5} />
              <div className="text-center">
                <p className="text-sm font-medium text-gray-500">아직 업로드된 도면이 없습니다</p>
                <p className="text-xs mt-1">현재 도면을 올리기 버튼으로 갤러리에 공유해보세요</p>
              </div>
            </div>
          )}
          {!loading && !error && items.length > 0 && (
            <div className="grid grid-cols-3 gap-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="group border border-gray-200 rounded-xl overflow-hidden hover:border-blue-300 hover:shadow-md transition-all bg-white"
                >
                  {/* Thumbnail */}
                  <div className="relative h-40 bg-gray-50 overflow-hidden">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full text-gray-300">
                        <ImageOff size={32} strokeWidth={1.5} />
                      </div>
                    )}
                    {/* Delete button (hover) */}
                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/80 hover:bg-red-50 hover:text-red-500 text-gray-400 opacity-0 group-hover:opacity-100 transition-all shadow-sm"
                      title="갤러리에서 삭제"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {/* Info + actions */}
                  <div className="p-3">
                    <p className="text-[13px] font-semibold text-gray-800 truncate">{item.title}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{formatDate(item.createdAt)}</p>
                    <button
                      onClick={() => handleLoad(item.id)}
                      className="mt-2.5 w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[12px] font-medium transition-colors"
                    >
                      <FolderOpen size={13} />
                      불러오기
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
