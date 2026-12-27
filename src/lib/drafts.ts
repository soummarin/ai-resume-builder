import { useEffect, useRef, useState } from "react";

const PREFIX = "careerforge-draft:";

/**
 * Form state that survives a refresh and the trip through sign-in. It lives in sessionStorage,
 * so it disappears with the tab, and signing out clears it.
 */
export function useDraft<T extends Record<string, unknown>>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const loaded = useRef(false);

  // Read after mount: the server cannot know the draft, so reading earlier breaks hydration.
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(PREFIX + key) ?? "null");
      if (saved && typeof saved === "object") setValue((now) => ({ ...now, ...saved }));
    } catch {
      // Blocked storage or a damaged draft: start with an empty form.
    }
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!loaded.current || value === initial) return;
    try {
      sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Storage is full or blocked: the form still works, it just is not remembered.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `initial` only marks "untouched"
  }, [key, value]);

  return [value, setValue] as const;
}

export function clearDraft(key: string) {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing was stored if storage is blocked.
  }
}

export function clearAllDrafts() {
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
  } catch {
    // Nothing was stored if storage is blocked.
  }
}
