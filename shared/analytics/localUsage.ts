import { getToolByPath } from '@/lib/tools-registry';

type UsageStore = {
  lastUpdated: number;
  totalViews: number;
  paths: Record<string, number>;
  viewedAt: Record<string, number>;
  unavailable?: boolean;
};

const STORAGE_KEY = 'persian-tools.usage.v1';
const PATH_VIEW_WINDOW_KEY = 'persian-tools.usage.path-views.v1';
const PATH_VIEW_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000;

function isPublicTool(path: string) {
  const entry = getToolByPath(path);
  return entry?.kind === 'tool' && entry.indexable;
}

function readMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid visit data');
  }
  return value as Record<string, number>;
}

export function getUsageSnapshot(): UsageStore {
  const empty: UsageStore = { lastUpdated: 0, totalViews: 0, paths: {}, viewedAt: {} };
  if (typeof window === 'undefined') {
    return empty;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return empty;
    }
    const stored = JSON.parse(raw);
    const visits = readMap(stored.paths);
    // Older versions wrote per-path times separately. Keep the two keys
    // compatible and treat the count record as authoritative after a partial write.
    const times = readMap(
      stored.viewedAt ?? JSON.parse(window.localStorage.getItem(PATH_VIEW_WINDOW_KEY) ?? '{}'),
    );
    const snapshot: UsageStore = { ...empty, paths: {}, viewedAt: {} };
    const now = Date.now();
    for (const [path, count] of Object.entries(visits)) {
      if (!isPublicTool(path) || !Number.isSafeInteger(count) || count <= 0) {
        continue;
      }
      if (!Number.isSafeInteger(snapshot.totalViews + count)) {
        throw new Error('Invalid visit count');
      }
      snapshot.paths[path] = count;
      snapshot.totalViews += count;
      const time = times[path];
      if (time !== undefined && Number.isSafeInteger(time) && time > 0 && time <= now) {
        snapshot.viewedAt[path] = time;
        snapshot.lastUpdated = Math.max(snapshot.lastUpdated, time);
      }
    }
    return snapshot;
  } catch {
    return { ...empty, unavailable: true };
  }
}

export function recordPageView(path: string) {
  if (typeof window === 'undefined' || !isPublicTool(path)) {
    return;
  }
  const store = getUsageSnapshot();
  const now = Date.now();
  const last = store.viewedAt[path];
  if (
    store.unavailable === true ||
    (last !== undefined && now - last < PATH_VIEW_MIN_INTERVAL_MS)
  ) {
    return;
  }
  store.totalViews += 1;
  store.lastUpdated = now;
  store.paths[path] = (store.paths[path] ?? 0) + 1;
  store.viewedAt[path] = now;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    window.localStorage.setItem(PATH_VIEW_WINDOW_KEY, JSON.stringify(store.viewedAt));
  } catch {
    // Optional browser statistics must never stop tool use or fall back to a server.
  }
}

export function clearUsage(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    window.localStorage.removeItem(PATH_VIEW_WINDOW_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
