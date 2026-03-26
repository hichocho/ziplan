import { useState, useEffect, useCallback } from "react";
import { X, Trash2, ImageOff, FolderOpen, BedDouble, Bath, MapPin, LayoutDashboard } from "lucide-react";
import { useFloorPlanStore } from "../store/floorPlanStore";

interface GalleryItem {
  id: number;
  title: string;
  thumbnail: string;
  floorType: string;
  roomCount: number;
  bathroomCount: number;
  region: string;
  createdAt: string;
}

interface Props {
  onClose: () => void;
  openSavePanel?: () => void;
}

export default function GalleryDialog({ onClose, openSavePanel }: Props) {
  const { loadFromJson } = useFloorPlanStore();

  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
      <div className="bg-white rounded-2xl shadow-2xl w-[940px] max-w-[96vw] max-h-[90vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white">
          <div>
            <h2 className="text-base font-semibold text-gray-800">도면 갤러리</h2>
            <p className="text-xs text-gray-400 mt-0.5">공유된 도면을 불러와 바로 편집하세요</p>
          </div>
          <div className="flex items-center gap-2">
            {openSavePanel && (
              <button
                onClick={() => { onClose(); setTimeout(openSavePanel, 50); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-600 text-white text-[12px] font-medium transition-colors"
              >
                내 도면 올리기
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors text-gray-500">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center h-64 text-gray-400 text-sm">
              <span className="animate-pulse">갤러리 불러오는 중...</span>
            </div>
          )}
          {error && (
            <div className="flex items-center justify-center h-64 text-red-400 text-sm">{error}</div>
          )}
          {!loading && !error && items.length === 0 && (
            <div className="flex flex-col items-center justify-center h-64 gap-3 text-gray-400">
              <ImageOff size={40} strokeWidth={1.5} />
              <div className="text-center">
                <p className="text-sm font-medium text-gray-500">아직 공유된 도면이 없습니다</p>
                <p className="text-xs mt-1 text-gray-400">저장 버튼으로 도면을 갤러리에 올려보세요</p>
              </div>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <div className="grid grid-cols-3 gap-5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="group bg-white border border-gray-200 rounded-2xl overflow-hidden hover:border-violet-300 hover:shadow-lg transition-all duration-200 flex flex-col"
                >
                  {/* Thumbnail */}
                  <div className="relative h-44 bg-gradient-to-br from-gray-50 to-gray-100 overflow-hidden">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full text-gray-300">
                        <ImageOff size={36} strokeWidth={1.5} />
                      </div>
                    )}
                    {/* Delete overlay */}
                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 hover:bg-red-50 hover:text-red-500 text-gray-400 opacity-0 group-hover:opacity-100 transition-all shadow-sm"
                      title="갤러리에서 삭제"
                    >
                      <Trash2 size={13} />
                    </button>
                    {/* Region badge */}
                    {item.region && (
                      <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-black/50 text-white rounded-full px-2 py-0.5 text-[10px] backdrop-blur-sm">
                        <MapPin size={9} />
                        {item.region}
                      </div>
                    )}
                  </div>

                  {/* Card body */}
                  <div className="p-4 flex flex-col flex-1 gap-2">
                    {/* Title + date */}
                    <div>
                      <p className="text-[13px] font-semibold text-gray-800 truncate">{item.title}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">{formatDate(item.createdAt)}</p>
                    </div>

                    {/* Meta badges */}
                    <div className="flex flex-wrap gap-1.5">
                      {item.floorType && (
                        <span className="flex items-center gap-1 bg-blue-50 text-blue-600 text-[10px] font-medium px-2 py-0.5 rounded-full">
                          <LayoutDashboard size={9} />
                          {item.floorType}
                        </span>
                      )}
                      {item.roomCount > 0 && (
                        <span className="flex items-center gap-1 bg-emerald-50 text-emerald-600 text-[10px] font-medium px-2 py-0.5 rounded-full">
                          <BedDouble size={9} />
                          방 {item.roomCount}개
                        </span>
                      )}
                      {item.bathroomCount > 0 && (
                        <span className="flex items-center gap-1 bg-amber-50 text-amber-600 text-[10px] font-medium px-2 py-0.5 rounded-full">
                          <Bath size={9} />
                          화장실 {item.bathroomCount}개
                        </span>
                      )}
                    </div>

                    {/* Load button */}
                    <button
                      onClick={() => handleLoad(item.id)}
                      className="mt-auto w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-700 text-[12px] font-medium transition-colors"
                    >
                      <FolderOpen size={13} />
                      도면 불러오기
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
