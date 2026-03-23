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
  selectedObjectIds: string[];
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
  setSelectedObjectIds: (ids: string[]) => void;
  setSelectedObjectId: (id: string | null) => void;
  toggleSelectedObjectId: (id: string) => void;
  deleteSelected: () => void;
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
  selectedObjectIds: [],

  setScale: (scale) => set({ scale }),
  addWall: (wall) => set((s) => ({ walls: [...s.walls, wall] })),
  updateWall: (id, updates) =>
    set((s) => ({
      walls: s.walls.map((w) => (w.id === id ? { ...w, ...updates } : w)),
    })),
  removeWall: (id) =>
    set((s) => ({
      walls: s.walls.filter((w) => w.id !== id),
      selectedObjectIds: s.selectedObjectIds.filter((sid) => sid !== id),
    })),
  addFurniture: (f) => set((s) => ({ furniture: [...s.furniture, f] })),
  updateFurniture: (id, updates) =>
    set((s) => ({
      furniture: s.furniture.map((f) =>
        f.id === id ? { ...f, ...updates } : f
      ),
    })),
  removeFurniture: (id) =>
    set((s) => ({
      furniture: s.furniture.filter((f) => f.id !== id),
      selectedObjectIds: s.selectedObjectIds.filter((sid) => sid !== id),
    })),
  setActiveTool: (activeTool) => set({ activeTool }),
  setGridEnabled: (gridEnabled) => set({ gridEnabled }),
  setBackgroundImage: (backgroundImage) => set({ backgroundImage }),
  setBackgroundOpacity: (backgroundOpacity) => set({ backgroundOpacity }),
  setScaleDialogOpen: (scaleDialogOpen) => set({ scaleDialogOpen }),
  setFurnitureDialogOpen: (furnitureDialogOpen) => set({ furnitureDialogOpen }),
  setSelectedObjectIds: (selectedObjectIds) => set({ selectedObjectIds }),
  setSelectedObjectId: (id) =>
    set({ selectedObjectIds: id ? [id] : [] }),
  toggleSelectedObjectId: (id) =>
    set((s) => ({
      selectedObjectIds: s.selectedObjectIds.includes(id)
        ? s.selectedObjectIds.filter((sid) => sid !== id)
        : [...s.selectedObjectIds, id],
    })),

  deleteSelected: () => {
    const { selectedObjectIds, walls, furniture } = get();
    const wallIds = new Set(walls.map((w) => w.id));
    const furnitureIds = new Set(furniture.map((f) => f.id));
    set((s) => ({
      walls: s.walls.filter((w) => !selectedObjectIds.includes(w.id)),
      furniture: s.furniture.filter((f) => !selectedObjectIds.includes(f.id)),
      selectedObjectIds: [],
    }));
  },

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
        selectedObjectIds: [],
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
      selectedObjectIds: [],
    }),
}));
