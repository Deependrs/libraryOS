"use client";

import { useCallback, useEffect, useState } from "react";

export interface StoredLibrarySummary {
  slug: string;
  branchId: string;
  name: string;
  branchName: string;
  city: string;
  coverPhotoUrl?: string | null;
  availableSeats?: number;
  totalSeats?: number;
  minMonthlyRupees?: number | null;
  viewedAt?: number;
}

const SAVED_KEY = "chapteratoz_saved_libraries_v1";
const RECENT_KEY = "chapteratoz_recent_libraries_v1";
const PREFS_EVENT = "chapteratoz:library-prefs-changed";

function readList(key: string): StoredLibrarySummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeList(key: string, items: StoredLibrarySummary[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // ignore storage quota failures cleanly
  }
}

export function recordRecentlyViewedLibrary(lib: StoredLibrarySummary) {
  const existing = readList(RECENT_KEY).filter((item) => item.branchId !== lib.branchId);
  const next = [{ ...lib, viewedAt: Date.now() }, ...existing].slice(0, 8);
  writeList(RECENT_KEY, next);
}

export function toggleSavedLibrary(lib: StoredLibrarySummary): boolean {
  const existing = readList(SAVED_KEY);
  const exists = existing.some((item) => item.branchId === lib.branchId);
  const next = exists
    ? existing.filter((item) => item.branchId !== lib.branchId)
    : [{ ...lib, viewedAt: Date.now() }, ...existing].slice(0, 20);
  writeList(SAVED_KEY, next);
  return !exists;
}

export function useSavedAndRecentLibraries() {
  const [saved, setSaved] = useState<StoredLibrarySummary[]>([]);
  const [recent, setRecent] = useState<StoredLibrarySummary[]>([]);

  const sync = useCallback(() => {
    setSaved(readList(SAVED_KEY));
    setRecent(readList(RECENT_KEY));
  }, []);

  useEffect(() => {
    sync();
    window.addEventListener(PREFS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PREFS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [sync]);

  const isSaved = useCallback(
    (branchId: string) => saved.some((s) => s.branchId === branchId),
    [saved]
  );

  return {
    saved,
    recent,
    isSaved,
    toggleSaved: toggleSavedLibrary,
    recordRecent: recordRecentlyViewedLibrary,
  };
}
