import { useState, useRef, useEffect, useCallback } from "react";
import { Switch, Route, useLocation } from "wouter";
import FloorPlanCanvas from "./components/FloorPlanCanvas";
import Toolbar from "./components/Toolbar";
import StatusBar from "./components/StatusBar";
import ScaleDialog from "./components/ScaleDialog";
import FurnitureDialog from "./components/FurnitureDialog";
import OpenDialog from "./components/OpenDialog";
import PropertiesPanel from "./components/PropertiesPanel";
import SavePanel from "./components/SavePanel";
import GalleryPage from "./pages/GalleryPage";
import { useFloorPlanStore, LS_KEY } from "./store/floorPlanStore";
import { CheckCircle2, CloudOff, LayoutGrid } from "lucide-react";

export default function App() {
  const [, navigate] = useLocation();
  const [scaleOpen, setScaleOpen] = useState(false);
  const [furnitureOpen, setFurnitureOpen] = useState(false);
  const [openDialogVisible, setOpenDialogVisible] = useState(false);
  const [savePanelOpen, setSavePanelOpen] = useState(false);
  const fitToViewRef = useRef<() => void>(null);

  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error" | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadFromJson = useFloorPlanStore((s) => s.loadFromJson);

  // Auto-save to localStorage whenever the relevant state changes
  useEffect(() => {
    const unsubscribe = useFloorPlanStore.subscribe((state) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveStatus("saving");
      saveTimerRef.current = setTimeout(() => {
        try {
          const { scale, scaleUnit, walls, furniture, labels, groups } = state;
          localStorage.setItem(LS_KEY, JSON.stringify({ scale, scaleUnit, walls, furniture, labels, groups }));
          setSaveStatus("saved");
          // Fade out after 2.5s
          saveTimerRef.current = setTimeout(() => setSaveStatus(null), 2500);
        } catch {
          setSaveStatus("error");
        }
      }, 1200);
    });
    return () => {
      unsubscribe();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // JSON drag-and-drop anywhere on the app
  const handleDragOver = useCallback((e: React.DragEvent) => {
    const hasJson = Array.from(e.dataTransfer.items).some(
      (i) => i.kind === "file" && (i.type === "application/json" || i.type === "")
    );
    if (hasJson) e.preventDefault();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      const file = Array.from(e.dataTransfer.files).find(
        (f) => f.name.endsWith(".json") || f.type === "application/json"
      );
      if (!file) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          loadFromJson(ev.target?.result as string);
        } catch {
          alert("유효하지 않은 JSON 파일입니다.");
        }
      };
      reader.readAsText(file);
    },
    [loadFromJson]
  );

  return (
    <Switch>
      <Route path="/gallery" component={GalleryPage} />
      <Route>
        <div
          className="flex flex-col h-screen w-screen overflow-hidden bg-gray-50"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <header className="flex items-center gap-3 px-4 py-2 bg-white border-b border-gray-200 shadow-sm z-10">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-blue-500 rounded-lg flex items-center justify-center">
                <svg
                  className="w-4 h-4 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
              </div>
              <span className="text-base font-semibold text-gray-800">
                2D 도면 편집기
              </span>
            </div>
            <div className="h-4 w-px bg-gray-200 mx-1" />
            <button
              onClick={() => navigate("/gallery")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-blue-300 text-gray-600 hover:text-blue-600 text-[12px] font-medium transition-colors"
            >
              <LayoutGrid size={14} />
              갤러리
            </button>
            <div className="h-4 w-px bg-gray-200 mx-1" />
            <p className="text-xs text-gray-400">
              도면 이미지를 붙여넣거나 벽과 섹션을 직접 추가하세요
            </p>

            {/* Auto-save indicator */}
            <div className="ml-auto flex items-center gap-1.5 text-[11px] transition-all">
              {saveStatus === "saving" && (
                <span className="text-gray-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-300 animate-pulse" />
                  저장 중...
                </span>
              )}
              {saveStatus === "saved" && (
                <span className="text-emerald-500 flex items-center gap-1">
                  <CheckCircle2 size={13} />
                  자동저장됨
                </span>
              )}
              {saveStatus === "error" && (
                <span className="text-red-400 flex items-center gap-1">
                  <CloudOff size={13} />
                  저장 실패
                </span>
              )}
            </div>
          </header>

          <div className="flex flex-1 overflow-hidden">
            <Toolbar
              onAddFurniture={() => setFurnitureOpen(true)}
              onSetScale={() => setScaleOpen(true)}
              onOpenFile={() => setOpenDialogVisible(true)}
              onFitToView={() => fitToViewRef.current?.()}
              onSave={() => setSavePanelOpen(true)}
            />
            <main className="flex-1 relative overflow-hidden">
              <FloorPlanCanvas fitToViewRef={fitToViewRef} />
            </main>
            <PropertiesPanel />
          </div>

          <StatusBar />

          <ScaleDialog open={scaleOpen} onClose={() => setScaleOpen(false)} />
          <FurnitureDialog open={furnitureOpen} onClose={() => setFurnitureOpen(false)} />
          {openDialogVisible && <OpenDialog onClose={() => setOpenDialogVisible(false)} />}
          {savePanelOpen && <SavePanel onClose={() => setSavePanelOpen(false)} />}
        </div>
      </Route>
    </Switch>
  );
}
