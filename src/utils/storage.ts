// Safe localStorage wrapper with in-memory fallback
// Handles browser SecurityError / DOMException when cookies or localStorage are restricted in Incognito / WebViews

class SafeStorage {
  private memoryStore = new Map<string, string>();

  getItem(key: string): string | null {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Access denied / restricted by browser
    }
    return this.memoryStore.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        window.localStorage.setItem(key, value);
        return;
      }
    } catch {
      // Access denied / restricted by browser
    }
    this.memoryStore.set(key, value);
  }

  removeItem(key: string): void {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        window.localStorage.removeItem(key);
        return;
      }
    } catch {
      // Access denied / restricted by browser
    }
    this.memoryStore.delete(key);
  }

  clear(): void {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        window.localStorage.clear();
      }
    } catch {
      // Access denied / restricted by browser
    }
    this.memoryStore.clear();
  }
}

export const safeStorage = new SafeStorage();

