"use client";

import { useSyncExternalStore } from "react";

/** 기기마다 따로 기억하는 설정. 새 설정은 여기에 기본값을 더하고 설정 화면에 줄을 하나 추가한다. */
const DEFAULTS = { showHangul: true };
export type Settings = typeof DEFAULTS;

const KEY = "word-deck:settings";
const listeners = new Set<() => void>();
let current: Settings | null = null;

function read(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const out = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const value = (saved as Partial<Settings> | null)?.[key];
      if (typeof value === typeof DEFAULTS[key]) out[key] = value as Settings[typeof key];
    }
    return out;
  } catch {
    return DEFAULTS;
  }
}

function subscribe(listener: () => void) {
  // 다른 탭에서 바꾼 설정도 따라간다.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    current = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveSettings(change: Partial<Settings>) {
  current = { ...(current ?? read()), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // 저장소가 막힌 브라우저에서는 창을 닫을 때까지만 유지된다.
  }
  listeners.forEach((l) => l());
}

export const useSettings = (): Settings =>
  useSyncExternalStore(
    subscribe,
    () => (current ??= read()),
    () => DEFAULTS,
  );
