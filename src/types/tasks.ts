export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTask {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  completed?: string;
  updated: string;
  position?: string;
  parent?: string;
}

export type BuildingTier = 1 | 2 | 3 | 4;

export interface CityPlotTask {
  task: GoogleTask;
  isCompleted: boolean;
  isOverdue: boolean;
  pendingMs: number;
  pendingLabel: string;
  dueLabel: string | null;
  buildingHeight: number;
  buildingFloors: number;
  buildingTier: BuildingTier;
  tierLabel: string;
  paletteIndex: number;
  gridCol: number;
  gridRow: number;
  worldX: number;
  worldZ: number;
}
