"use client";

import { useEffect, useSyncExternalStore } from "react";
import { applyTheme, isTheme, SETTINGS_KEY, type Theme } from "@/core/theme";
import { CLOUD_VOICES, type CloudVoice, isCloudVoice } from "@/core/voices";

export const WORD_VOICES = ["device", "cloud"] as const;
/** 단어를 읽는 소리. 기기 내장 음성이거나, 서버가 만들어 저장한 음성 */
export type WordVoice = (typeof WORD_VOICES)[number];

/** 기기마다 따로 기억하는 설정. 새 설정은 여기에 기본값을 더하고 설정 화면에 줄을 하나 추가한다. */
const DEFAULTS = { showHangul: true, theme: "system" as Theme, wordVoice: "device" as WordVoice, cloudVoice: CLOUD_VOICES[0].id as CloudVoice };
export type Settings = typeof DEFAULTS;

const KEY = SETTINGS_KEY;
const listeners = new Set<() => void>();
let current: Settings | null = null;

function read(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof Settings, unknown>> | null;
    return {
      showHangul: typeof saved?.showHangul === "boolean" ? saved.showHangul : DEFAULTS.showHangul,
      theme: isTheme(saved?.theme) ? saved.theme : DEFAULTS.theme,
      wordVoice: WORD_VOICES.find((v) => v === saved?.wordVoice) ?? DEFAULTS.wordVoice,
      cloudVoice: isCloudVoice(saved?.cloudVoice) ? saved.cloudVoice : DEFAULTS.cloudVoice,
    };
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

/** 화면을 그릴 때가 아니라 누른 순간의 설정이 필요할 때 쓴다. */
export const getSettings = (): Settings => (current ??= read());

export function saveSettings(change: Partial<Settings>) {
  current = { ...(current ?? read()), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // 저장소가 막힌 브라우저에서는 창을 닫을 때까지만 유지된다.
  }
  applyTheme(current.theme);
  listeners.forEach((l) => l());
}

/** 어느 화면에 있든 다른 탭에서 바꾼 테마를 따라간다. 처음 테마는 화면을 그리기 전에 THEME_SCRIPT가 넣는다. */
export function ThemeSync() {
  useEffect(() => subscribe(() => applyTheme((current ??= read()).theme)), []);
  return null;
}

export const useSettings = (): Settings =>
  useSyncExternalStore(
    subscribe,
    () => (current ??= read()),
    () => DEFAULTS,
  );
