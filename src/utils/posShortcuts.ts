import { safeStorage } from './storage';

export interface ProductQuickShortcut {
  id: string;
  productId: number;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  total: number;
  subUnitLabel?: string;
  isCustomPrice: boolean;
  updatedAt: string;
}

const STORAGE_KEY = 'mohit_kirana_pos_shortcuts_v1';
const MAX_SHORTCUTS_PER_PRODUCT = 3;

export type ProductShortcutsMap = Record<number, ProductQuickShortcut[]>;

export function loadAllProductShortcuts(): ProductShortcutsMap {
  try {
    const raw = safeStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as ProductShortcutsMap;
  } catch {
    return {};
  }
}

function persistShortcutsMap(map: ProductShortcutsMap): void {
  try {
    safeStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function buildShortcutId(quantity: number, unitPrice: number, total: number): string {
  return `${Math.round(quantity * 10000)}_${Math.round(unitPrice * 100)}_${Math.round(total * 100)}`;
}

export function saveProductShortcut(
  input: Omit<ProductQuickShortcut, 'id' | 'updatedAt'>
): ProductShortcutsMap {
  const map = loadAllProductShortcuts();
  const existingList = Array.isArray(map[input.productId]) ? map[input.productId] : [];
  const id = buildShortcutId(input.quantity, input.unitPrice, input.total);
  const entry: ProductQuickShortcut = {
    ...input,
    id,
    updatedAt: new Date().toISOString(),
  };

  const deduped = [entry, ...existingList.filter((s) => s.id !== id)].slice(
    0,
    MAX_SHORTCUTS_PER_PRODUCT
  );

  const nextMap: ProductShortcutsMap = {
    ...map,
    [input.productId]: deduped,
  };
  persistShortcutsMap(nextMap);
  return nextMap;
}

export function removeProductShortcut(productId: number, shortcutId: string): ProductShortcutsMap {
  const map = loadAllProductShortcuts();
  const list = Array.isArray(map[productId]) ? map[productId] : [];
  const nextList = list.filter((s) => s.id !== shortcutId);
  const nextMap = { ...map };
  if (nextList.length === 0) {
    delete nextMap[productId];
  } else {
    nextMap[productId] = nextList;
  }
  persistShortcutsMap(nextMap);
  return nextMap;
}

export function getRecentGlobalShortcuts(map: ProductShortcutsMap, limit = 10): ProductQuickShortcut[] {
  const all: ProductQuickShortcut[] = [];
  for (const list of Object.values(map)) {
    if (Array.isArray(list) && list.length > 0) {
      // Most recent shortcut for each product first
      all.push(list[0]);
    }
  }
  return all
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, limit);
}
