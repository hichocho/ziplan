import { create } from "zustand";

export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface Furniture {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
}

export type Tool = "select" | "wall" | "furniture";

export interface FloorPlanState {
  scale: number;
  walls: Wall[];
  furniture: Furniture[];
  activeTool: Tool;
  gridEnabled: boolean;
  gridSize: number;
  backgroundImage: string | null;
  backgroundOpacity: number;
  scaleDialogOpen: boolean;
  furnitureDialogOpen: boolean;
  selectedObjectId: string | null;
  setScale: (scale: number) => void;
  addWall: (wall: Wall) => void;
  updateWall: (id: string, updates: Partial<Wall>) => void;
  removeWall: (id: string) => void;
  addFurniture: (f: Furniture) => void;
  updateFurniture: (id: string, updates: Partial<Furniture>) => void;
  removeFurniture: (id: string) => void;
  setActiveTool: (tool: Tool) => void;
  setGridEnabled: (enabled: boolean) => void;
  setBackgroundImage: (dataUrl: string | null) => void;
  setBackgroundOpacity: (opacity: number) => void;
  setScaleDialogOpen: (open: boolean) => void;
  setFurnitureDialogOpen: (open: boolean) => void;
  setSelectedObjectId: (id: string | null) => void;
  saveToJson: () => void;
  loadFromJson: (json: string) => void;
  clearAll: () => void;
}

export const useFloorPlanStore = create<FloorPlanState>((set, get) => ({
  scale: 0.01,
  walls: [],
  furniture: [],
  activeTool: "select",
  gridEnabled: true,
  gridSize: 50,
  backgroundImage: null,
  backgroundOpacity: 0.4,
  scaleDialogOpen: false,
  furnitureDialogOpen: false,
  selectedObjectId: null,

  setScale: (scale) => set({ scale }),
  addWall: (wall) => set((s) => ({ walls: [...s.walls, wall] })),
  updateWall: (id, updates) =>
    set((s) => ({
      walls: s.walls.map((w) => (w.id === id ? { ...w, ...updates } : w)),
    })),
  removeWall: (id) =>
    set((s) => ({ walls: s.walls.filter((w) => w.id !== id) })),
  addFurniture: (f) => set((s) => ({ furniture: [...s.furniture, f] })),
  updateFurniture: (id, updates) =>
    set((s) => ({
      furniture: s.furniture.map((f) =>
        f.id === id ? { ...f, ...updates } : f
      ),
    })),
  removeFurniture: (id) =>
    set((s) => ({ furniture: s.furniture.filter((f) => f.id !== id) })),
  setActiveTool: (activeTool) => set({ activeTool }),
  setGridEnabled: (gridEnabled) => set({ gridEnabled }),
  setBackgroundImage: (backgroundImage) => set({ backgroundImage }),
  setBackgroundOpacity: (backgroundOpacity) => set({ backgroundOpacity }),
  setScaleDialogOpen: (scaleDialogOpen) => set({ scaleDialogOpen }),
  setFurnitureDialogOpen: (furnitureDialogOpen) => set({ furnitureDialogOpen }),
  setSelectedObjectId: (selectedObjectId) => set({ selectedObjectId }),

  saveToJson: () => {
    const { scale, walls, furniture } = get();
    const data = JSON.stringify({ scale, walls, furniture }, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "floor-plan.json";
    a.click();
    URL.revokeObjectURL(url);
  },

  loadFromJson: (json: string) => {
    try {
      const data = JSON.parse(json);
      set({
        scale: data.scale ?? 0.01,
        walls: data.walls ?? [],
        furniture: data.furniture ?? [],
      });
    } catch (e) {
      console.error("Failed to load JSON", e);
    }
  },

  clearAll: () =>
    set({
      walls: [],
      furniture: [],
      backgroundImage: null,
      selectedObjectId: null,
    }),
}));
