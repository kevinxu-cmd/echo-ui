/**
 * Shared AppSidebar collapsed state across routes.
 * Persists in localStorage so navigating Chat ↔ Workflow ↔ Agents keeps the
 * same expanded/collapsed choice (including into workflow editing).
 */

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "echo.appSidebar.collapsed";

/** In-memory cache so client-side route changes keep the last value (no flash). */
let cachedCollapsed: boolean | null = null;

function readStoredCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStoredCollapsed(collapsed: boolean): void {
  cachedCollapsed = collapsed;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    /* ignore quota / private mode */
  }
}

function initialCollapsed(): boolean {
  if (cachedCollapsed != null) return cachedCollapsed;
  // SSR / first paint: expanded. useEffect syncs from localStorage after mount.
  if (typeof window === "undefined") return false;
  cachedCollapsed = readStoredCollapsed();
  return cachedCollapsed;
}

/** `[collapsed, toggleCollapsed]` — same API every AppSidebar host uses. */
export function useAppSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  useEffect(() => {
    const stored = readStoredCollapsed();
    cachedCollapsed = stored;
    setCollapsed(stored);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const next = e.newValue === "1";
      cachedCollapsed = next;
      setCollapsed(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      writeStoredCollapsed(next);
      return next;
    });
  }, []);

  return [collapsed, toggleCollapsed];
}
