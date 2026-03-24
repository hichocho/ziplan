import { useState, useRef } from "react";
import FloorPlanCanvas from "./components/FloorPlanCanvas";
import Toolbar from "./components/Toolbar";
import StatusBar from "./components/StatusBar";
import ScaleDialog from "./components/ScaleDialog";
import FurnitureDialog from "./components/FurnitureDialog";
import OpenDialog from "./components/OpenDialog";
import PropertiesPanel from "./components/PropertiesPanel";

export default function App() {
  const [scaleOpen, setScaleOpen] = useState(false);
  const [furnitureOpen, setFurnitureOpen] = useState(false);
  const [openDialogVisible, setOpenDialogVisible] = useState(false);
  const fitToViewRef = useRef<() => void>(null);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-gray-50">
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
        <p className="text-xs text-gray-400">
          도면 이미지를 붙여넣거나 벽과 가구를 직접 추가하세요
        </p>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <Toolbar
          onAddFurniture={() => setFurnitureOpen(true)}
          onSetScale={() => setScaleOpen(true)}
          onOpenFile={() => setOpenDialogVisible(true)}
          onFitToView={() => fitToViewRef.current?.()}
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
    </div>
  );
}
