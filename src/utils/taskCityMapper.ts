import { BuildingTier, CityPlotTask, GoogleTask } from '../types/tasks';

const FIRST_SEEN_KEY = 'taskopolis_first_seen_v1';
const COMPLETED_DURATION_KEY = 'taskopolis_completed_durations_v1';

export const LOT_PITCH = 5.4; // spacing between lot centers inside a block
export const BLOCK_GAP = 3.2; // extra avenue width every 2 lots

function readRecord(key: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeRecord(key: string, record: Record<string, number>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordCompletedDuration(taskId: string, pendingMs: number) {
  const durations = readRecord(COMPLETED_DURATION_KEY);
  durations[taskId] = Math.max(60_000, Math.round(pendingMs));
  writeRecord(COMPLETED_DURATION_KEY, durations);
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function isTaskOverdue(task: GoogleTask, nowMs: number = Date.now()): boolean {
  if (task.status === 'completed' || !task.due) return false;
  // Google Tasks stores due dates as YYYY-MM-DDT00:00:00.000Z representing a calendar date.
  const dueDatePart = task.due.slice(0, 10);
  const nowDate = new Date(nowMs);
  const todayStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(
    nowDate.getDate()
  ).padStart(2, '0')}`;

  return dueDatePart < todayStr;
}

export function formatDueDatePtBr(due?: string): string | null {
  if (!due) return null;
  const datePart = due.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function formatDurationPtBr(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60_000));
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const totalHours = Math.round(totalMinutes / 60);
  if (totalHours < 24) {
    return `${totalHours} ${totalHours === 1 ? 'hora' : 'horas'}`;
  }
  const totalDays = Math.round(totalHours / 24);
  if (totalDays < 30) {
    return `${totalDays} ${totalDays === 1 ? 'dia' : 'dias'}`;
  }
  const months = Math.round(totalDays / 30);
  return `${months} ${months === 1 ? 'mês' : 'meses'}`;
}

export function computePendingMs(
  task: GoogleTask,
  nowMs: number,
  firstSeenMap: Record<string, number>,
  completedDurationMap: Record<string, number>
): number {
  const updatedMs = Date.parse(task.updated) || nowMs;

  if (task.status === 'completed') {
    if (typeof completedDurationMap[task.id] === 'number' && completedDurationMap[task.id] > 0) {
      return completedDurationMap[task.id];
    }
    const completedMs = task.completed ? Date.parse(task.completed) : updatedMs;
    const dueMs = task.due ? Date.parse(task.due) : null;

    if (firstSeenMap[task.id] && completedMs > firstSeenMap[task.id]) {
      return Math.max(3600_000, completedMs - firstSeenMap[task.id]);
    }
    if (dueMs && completedMs > dueMs) {
      return Math.max(3600_000, completedMs - dueMs);
    }
    if (completedMs > updatedMs + 60_000) {
      return completedMs - updatedMs;
    }
    // Fallback when Google Tasks updated timestamp was overwritten on completion outside the app
    const pseudoHours = 6 + (hashString(task.id) % 180);
    return pseudoHours * 3600_000;
  }

  // Active task: earliest observed timestamp between Google's updated and local firstSeen
  const earliestKnown = firstSeenMap[task.id]
    ? Math.min(firstSeenMap[task.id], updatedMs)
    : updatedMs;

  // If due date was earlier than updated (e.g. user edited title after due date), reflect that span too
  const dueMs = task.due ? Date.parse(task.due) : null;
  const startMs = dueMs && dueMs < earliestKnown ? dueMs : earliestKnown;
  return Math.max(15 * 60_000, nowMs - startMs);
}

export function mapPendingToBuildingSpecs(pendingMs: number): {
  height: number;
  floors: number;
  tier: BuildingTier;
  tierLabel: string;
} {
  const hours = Math.max(0.25, pendingMs / 3600_000);
  // Logarithmic progression:
  // 1h -> ~2.3 units | 24h (1d) -> ~4.6 units | 168h (7d) -> ~7.6 units | 720h (30d) -> ~10.8 units | 2160h (90d+) -> ~13.6 units
  const normalized = Math.log10(1 + hours * 1.4) / Math.log10(1 + 2160 * 1.4);
  const clamped = Math.min(1, Math.max(0, normalized));
  const height = Number((2.2 + clamped * 11.4).toFixed(2));
  const floors = Math.max(1, Math.round(height * 1.55));

  let tier: BuildingTier = 1;
  let tierLabel = 'Pavilhão Térreo';
  if (height >= 10.0) {
    tier = 4;
    tierLabel = 'Arranha-Céu Marco';
  } else if (height >= 6.8) {
    tier = 3;
    tierLabel = 'Torre Corporativa';
  } else if (height >= 4.2) {
    tier = 2;
    tierLabel = 'Edifício Residencial';
  }

  return { height, floors, tier, tierLabel };
}

export function getGridWorldPosition(col: number, row: number, totalCols: number, totalRows: number) {
  const blockCols = Math.floor(col / 2);
  const blockRows = Math.floor(row / 2);

  const rawX = col * LOT_PITCH + blockCols * BLOCK_GAP;
  const rawZ = row * LOT_PITCH + blockRows * BLOCK_GAP;

  const maxCol = Math.max(0, totalCols - 1);
  const maxRow = Math.max(0, totalRows - 1);
  const totalWidth = maxCol * LOT_PITCH + Math.floor(maxCol / 2) * BLOCK_GAP;
  const totalDepth = maxRow * LOT_PITCH + Math.floor(maxRow / 2) * BLOCK_GAP;

  return {
    x: rawX - totalWidth / 2,
    z: rawZ - totalDepth / 2,
  };
}

export function mapTasksToCityPlots(tasks: GoogleTask[], nowMs: number = Date.now()): {
  plots: CityPlotTask[];
  gridCols: number;
  gridRows: number;
} {
  if (tasks.length === 0) {
    return { plots: [], gridCols: 2, gridRows: 2 };
  }

  const firstSeenMap = readRecord(FIRST_SEEN_KEY);
  const completedDurationMap = readRecord(COMPLETED_DURATION_KEY);
  let firstSeenDirty = false;

  for (const t of tasks) {
    if (!firstSeenMap[t.id]) {
      const updatedMs = Date.parse(t.updated) || nowMs;
      firstSeenMap[t.id] = Math.min(updatedMs, nowMs);
      firstSeenDirty = true;
    }
  }
  if (firstSeenDirty) {
    writeRecord(FIRST_SEEN_KEY, firstSeenMap);
  }

  // Sort deterministically: active tasks first (overdue first, then due date), then completed tasks
  // Wait — keeping stable slot positions when a task transitions from active -> completed is MUCH nicer!
  // Let's sort by creation/position/id order so plots stay in place as buildings rise!
  const ordered = [...tasks].sort((a, b) => {
    const posA = a.position ?? '';
    const posB = b.position ?? '';
    if (posA !== posB) return posA.localeCompare(posB);
    return a.id.localeCompare(b.id);
  });

  // Choose even block dimensions (multiples of 2 so every city block is a clean 2x2 quad!)
  const minSide = Math.ceil(Math.sqrt(ordered.length));
  const gridCols = Math.max(2, Math.ceil(minSide / 2) * 2);
  const gridRows = Math.max(2, Math.ceil(Math.ceil(ordered.length / gridCols) / 2) * 2);

  const plots: CityPlotTask[] = ordered.map((task, idx) => {
    const gridCol = idx % gridCols;
    const gridRow = Math.floor(idx / gridCols);
    const { x, z } = getGridWorldPosition(gridCol, gridRow, gridCols, gridRows);
    const pendingMs = computePendingMs(task, nowMs, firstSeenMap, completedDurationMap);
    const specs = mapPendingToBuildingSpecs(pendingMs);
    const isCompleted = task.status === 'completed';
    const isOverdue = isTaskOverdue(task, nowMs);

    return {
      task,
      isCompleted,
      isOverdue,
      pendingMs,
      pendingLabel: formatDurationPtBr(pendingMs),
      dueLabel: formatDueDatePtBr(task.due),
      buildingHeight: specs.height,
      buildingFloors: specs.floors,
      buildingTier: specs.tier,
      tierLabel: specs.tierLabel,
      paletteIndex: hashString(task.id) % 5,
      gridCol,
      gridRow,
      worldX: x,
      worldZ: z,
    };
  });

  return { plots, gridCols, gridRows };
}
