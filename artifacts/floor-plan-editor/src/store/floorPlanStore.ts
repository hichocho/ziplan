import { create } from "zustand";
import { nanoid } from "../lib/nanoid";
import { missingWalls } from "../lib/autoFillUtils";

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

export interface Label {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
}

export interface Group {
  id: string;
  memberIds: string[];
}

export type Tool = "select" | "wall" | "furniture" | "text";
export type ScaleUnit = "m" | "cm" | "mm";

export function unitFactor(unit: ScaleUnit): number {
  if (unit === "cm") return 100;
  if (unit === "mm") return 1000;
  return 1;
}

interface Snapshot {
  walls: Wall[];
  furniture: Furniture[];
  labels: Label[];
  groups: Group[];
}

const MAX_HISTORY = 50;
export const LS_KEY = "ziplan-floor-plan-v1";

function loadSavedState(): { scale: number; scaleUnit: ScaleUnit; walls: Wall[]; furniture: Furniture[]; labels: Label[]; groups: Group[] } | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return {
      scale: d.scale ?? 0.01,
      scaleUnit: d.scaleUnit ?? "m",
      walls: d.walls ?? [],
      furniture: d.furniture ?? [],
      labels: d.labels ?? [],
      groups: d.groups ?? [],
    };
  } catch {
    return null;
  }
}

export interface FloorPlanState {
  scale: number;
  scaleUnit: ScaleUnit;
  walls: Wall[];
  furniture: Furniture[];
  labels: Label[];
  groups: Group[];
  activeTool: Tool;
  gridEnabled: boolean;
  gridSize: number;
  backgroundImage: string | null;
  backgroundOpacity: number;
  backgroundFlipped: boolean;
  backgroundOffsetX: number;
  backgroundOffsetY: number;
  scaleDialogOpen: boolean;
  furnitureDialogOpen: boolean;
  selectedObjectIds: string[];
  past: Snapshot[];
  future: Snapshot[];
  canUndo: boolean;
  canRedo: boolean;
  setScale: (scale: number) => void;
  setScaleUnit: (unit: ScaleUnit) => void;
  addWall: (wall: Wall) => void;
  updateWall: (id: string, updates: Partial<Wall>) => void;
  removeWall: (id: string) => void;
  addFurniture: (f: Furniture) => void;
  updateFurniture: (id: string, updates: Partial<Furniture>) => void;
  removeFurniture: (id: string) => void;
  addLabel: (label: Label) => void;
  updateLabel: (id: string, updates: Partial<Label>) => void;
  removeLabel: (id: string) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  getGroupOfId: (id: string) => Group | undefined;
  moveGroupMembers: (groupId: string, dx: number, dy: number) => void;
  setActiveTool: (tool: Tool) => void;
  setGridEnabled: (enabled: boolean) => void;
  setBackgroundImage: (dataUrl: string | null) => void;
  setBackgroundOpacity: (opacity: number) => void;
  setBackgroundFlipped: (flipped: boolean) => void;
  setBackgroundOffset: (x: number, y: number) => void;
  setScaleDialogOpen: (open: boolean) => void;
  setFurnitureDialogOpen: (open: boolean) => void;
  setSelectedObjectIds: (ids: string[]) => void;
  setSelectedObjectId: (id: string | null) => void;
  toggleSelectedObjectId: (id: string) => void;
  deleteSelected: () => void;
  undo: () => void;
  redo: () => void;
  autoFillWalls: () => void;
  saveToJson: () => void;
  loadFromJson: (json: string) => void;
  clearAll: () => void;
}

export const useFloorPlanStore = create<FloorPlanState>((set, get) => {
  function snapshot(): Snapshot {
    const s = get();
    return {
      walls: s.walls.map((w) => ({ ...w })),
      furniture: s.furniture.map((f) => ({ ...f })),
      labels: s.labels.map((l) => ({ ...l })),
      groups: s.groups.map((g) => ({ ...g, memberIds: [...g.memberIds] })),
    };
  }

  function pushHistory(snap: Snapshot) {
    set((s) => ({
      past: [...s.past, snap].slice(-MAX_HISTORY),
      future: [],
      canUndo: true,
      canRedo: false,
    }));
  }

  const saved = loadSavedState();

  return {
    scale: saved?.scale ?? 0.01,
    scaleUnit: (saved?.scaleUnit ?? "m") as ScaleUnit,
    walls: saved?.walls ?? [],
    furniture: saved?.furniture ?? [],
    labels: saved?.labels ?? [],
    groups: saved?.groups ?? [],
    activeTool: "select",
    gridEnabled: true,
    gridSize: 50,
    backgroundImage: null,
    backgroundOpacity: 0.4,
    backgroundFlipped: false,
    backgroundOffsetX: 0,
    backgroundOffsetY: 0,
    scaleDialogOpen: false,
    furnitureDialogOpen: false,
    selectedObjectIds: [],
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,

    setScale: (scale) => set({ scale }),
    setScaleUnit: (scaleUnit) => set({ scaleUnit }),

    addWall: (wall) => {
      const snap = snapshot();
      set((s) => ({ walls: [...s.walls, wall] }));
      pushHistory(snap);
    },

    updateWall: (id, updates) => {
      const snap = snapshot();
      set((s) => ({
        walls: s.walls.map((w) => (w.id === id ? { ...w, ...updates } : w)),
      }));
      pushHistory(snap);
    },

    removeWall: (id) => {
      const snap = snapshot();
      set((s) => ({
        walls: s.walls.filter((w) => w.id !== id),
        selectedObjectIds: s.selectedObjectIds.filter((sid) => sid !== id),
        groups: s.groups
          .map((g) => ({ ...g, memberIds: g.memberIds.filter((mid) => mid !== id) }))
          .filter((g) => g.memberIds.length >= 2),
      }));
      pushHistory(snap);
    },

    addFurniture: (f) => {
      const snap = snapshot();
      set((s) => ({ furniture: [...s.furniture, f] }));
      pushHistory(snap);
    },

    updateFurniture: (id, updates) => {
      const snap = snapshot();
      set((s) => ({
        furniture: s.furniture.map((f) =>
          f.id === id ? { ...f, ...updates } : f
        ),
      }));
      pushHistory(snap);
    },

    removeFurniture: (id) => {
      const snap = snapshot();
      set((s) => ({
        furniture: s.furniture.filter((f) => f.id !== id),
        selectedObjectIds: s.selectedObjectIds.filter((sid) => sid !== id),
        groups: s.groups
          .map((g) => ({ ...g, memberIds: g.memberIds.filter((mid) => mid !== id) }))
          .filter((g) => g.memberIds.length >= 2),
      }));
      pushHistory(snap);
    },

    addLabel: (label) => {
      const snap = snapshot();
      set((s) => ({ labels: [...s.labels, label] }));
      pushHistory(snap);
    },

    updateLabel: (id, updates) => {
      const snap = snapshot();
      set((s) => ({
        labels: s.labels.map((l) => (l.id === id ? { ...l, ...updates } : l)),
      }));
      pushHistory(snap);
    },

    removeLabel: (id) => {
      const snap = snapshot();
      set((s) => ({
        labels: s.labels.filter((l) => l.id !== id),
        selectedObjectIds: s.selectedObjectIds.filter((sid) => sid !== id),
        groups: s.groups
          .map((g) => ({ ...g, memberIds: g.memberIds.filter((mid) => mid !== id) }))
          .filter((g) => g.memberIds.length >= 2),
      }));
      pushHistory(snap);
    },

    groupSelected: () => {
      const { selectedObjectIds } = get();
      if (selectedObjectIds.length < 2) return;
      const snap = snapshot();
      const newGroup: Group = { id: nanoid(), memberIds: [...selectedObjectIds] };
      set((s) => ({
        // Remove selected members from any existing groups before creating the new one
        groups: [
          ...s.groups
            .map((g) => ({ ...g, memberIds: g.memberIds.filter((mid) => !selectedObjectIds.includes(mid)) }))
            .filter((g) => g.memberIds.length >= 2),
          newGroup,
        ],
      }));
      pushHistory(snap);
    },

    ungroupSelected: () => {
      const { selectedObjectIds, groups } = get();
      const groupIdsToRemove = groups
        .filter((g) => g.memberIds.some((mid) => selectedObjectIds.includes(mid)))
        .map((g) => g.id);
      if (groupIdsToRemove.length === 0) return;
      const snap = snapshot();
      set((s) => ({
        groups: s.groups.filter((g) => !groupIdsToRemove.includes(g.id)),
      }));
      pushHistory(snap);
    },

    getGroupOfId: (id) => {
      return get().groups.find((g) => g.memberIds.includes(id));
    },

    moveGroupMembers: (groupId, dx, dy) => {
      const snap = snapshot();
      const { groups } = get();
      const group = groups.find((g) => g.id === groupId);
      if (!group) return;
      const ids = group.memberIds;
      set((s) => ({
        furniture: s.furniture.map((f) =>
          ids.includes(f.id) ? { ...f, x: f.x + dx, y: f.y + dy } : f
        ),
        walls: s.walls.map((w) =>
          ids.includes(w.id)
            ? { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }
            : w
        ),
        labels: s.labels.map((l) =>
          ids.includes(l.id) ? { ...l, x: l.x + dx, y: l.y + dy } : l
        ),
      }));
      pushHistory(snap);
    },

    setActiveTool: (activeTool) => set({ activeTool }),
    setGridEnabled: (gridEnabled) => set({ gridEnabled }),
    setBackgroundImage: (backgroundImage) => set({ backgroundImage, backgroundFlipped: false, backgroundOffsetX: 0, backgroundOffsetY: 0 }),
    setBackgroundOpacity: (backgroundOpacity) => set({ backgroundOpacity }),
    setBackgroundFlipped: (backgroundFlipped) => set({ backgroundFlipped }),
    setBackgroundOffset: (backgroundOffsetX, backgroundOffsetY) => set({ backgroundOffsetX, backgroundOffsetY }),
    setScaleDialogOpen: (scaleDialogOpen) => set({ scaleDialogOpen }),
    setFurnitureDialogOpen: (furnitureDialogOpen) => set({ furnitureDialogOpen }),
    setSelectedObjectIds: (selectedObjectIds) => set({ selectedObjectIds }),
    setSelectedObjectId: (id) => set({ selectedObjectIds: id ? [id] : [] }),
    toggleSelectedObjectId: (id) =>
      set((s) => ({
        selectedObjectIds: s.selectedObjectIds.includes(id)
          ? s.selectedObjectIds.filter((sid) => sid !== id)
          : [...s.selectedObjectIds, id],
      })),

    deleteSelected: () => {
      const snap = snapshot();
      const { selectedObjectIds } = get();
      set((s) => ({
        walls: s.walls.filter((w) => !selectedObjectIds.includes(w.id)),
        furniture: s.furniture.filter((f) => !selectedObjectIds.includes(f.id)),
        labels: s.labels.filter((l) => !selectedObjectIds.includes(l.id)),
        groups: s.groups
          .map((g) => ({ ...g, memberIds: g.memberIds.filter((mid) => !selectedObjectIds.includes(mid)) }))
          .filter((g) => g.memberIds.length >= 2),
        selectedObjectIds: [],
      }));
      pushHistory(snap);
    },

    undo: () => {
      const { past, walls, furniture, labels, groups, future } = get();
      if (past.length === 0) return;
      const prev = past[past.length - 1];
      const newPast = past.slice(0, -1);
      const currentSnap: Snapshot = {
        walls: walls.map((w) => ({ ...w })),
        furniture: furniture.map((f) => ({ ...f })),
        labels: labels.map((l) => ({ ...l })),
        groups: groups.map((g) => ({ ...g, memberIds: [...g.memberIds] })),
      };
      set({
        walls: prev.walls,
        furniture: prev.furniture,
        labels: prev.labels ?? [],
        groups: prev.groups ?? [],
        past: newPast,
        future: [currentSnap, ...future].slice(0, MAX_HISTORY),
        canUndo: newPast.length > 0,
        canRedo: true,
        selectedObjectIds: [],
      });
    },

    redo: () => {
      const { future, walls, furniture, labels, groups, past } = get();
      if (future.length === 0) return;
      const next = future[0];
      const newFuture = future.slice(1);
      const currentSnap: Snapshot = {
        walls: walls.map((w) => ({ ...w })),
        furniture: furniture.map((f) => ({ ...f })),
        labels: labels.map((l) => ({ ...l })),
        groups: groups.map((g) => ({ ...g, memberIds: [...g.memberIds] })),
      };
      set({
        walls: next.walls,
        furniture: next.furniture,
        labels: next.labels ?? [],
        groups: next.groups ?? [],
        past: [...past, currentSnap].slice(-MAX_HISTORY),
        future: newFuture,
        canUndo: true,
        canRedo: newFuture.length > 0,
        selectedObjectIds: [],
      });
    },

    saveToJson: () => {
      const { scale, walls, furniture, labels, groups } = get();
      const data = JSON.stringify({ scale, walls, furniture, labels, groups }, null, 2);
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
        const snap = snapshot();
        const data = JSON.parse(json);
        set({
          scale: data.scale ?? 0.01,
          walls: data.walls ?? [],
          furniture: data.furniture ?? [],
          labels: data.labels ?? [],
          groups: data.groups ?? [],
          selectedObjectIds: [],
        });
        pushHistory(snap);
      } catch (e) {
        console.error("Failed to load JSON", e);
      }
    },

    autoFillWalls: () => {
      const { furniture, walls } = get();
      const newSegs = missingWalls(furniture, walls);
      if (newSegs.length === 0) return;
      const snap = snapshot();
      const newWalls: Wall[] = newSegs.map((seg) => ({
        id: nanoid(),
        x1: seg.x1, y1: seg.y1,
        x2: seg.x2, y2: seg.y2,
        thickness: 8,
      }));
      set((s) => ({ walls: [...s.walls, ...newWalls] }));
      pushHistory(snap);
    },

    clearAll: () => {
      const snap = snapshot();
      set({
        walls: [],
        furniture: [],
        labels: [],
        groups: [],
        backgroundImage: null,
        selectedObjectIds: [],
      });
      pushHistory(snap);
    },
  };
});
