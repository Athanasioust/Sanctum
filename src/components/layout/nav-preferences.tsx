"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { NavGroupId } from "@/lib/nav";
import { NAV_DEFAULTS, parseNavPreferences, type NavPreferences } from "@/lib/nav-preferences";

/** Up to 1.4 these were kept here, where the desktop app lost them on every launch. */
const OLD_STORAGE_KEY = "sanctum:nav-preferences";

/**
 * The preferences as last changed in this window. The layout that provides the
 * saved ones can be reused from the router's cache, with values from before.
 */
let latest: NavPreferences | null = null;

type NavPreferencesValue = {
  preferences: NavPreferences;
  toggleGroup: (id: NavGroupId) => void;
  toggleRail: () => void;
};

const NavPreferencesContext = createContext<NavPreferencesValue | null>(null);

/** `saved` comes from the database with the page, so the sidebar never flickers. */
export function NavPreferencesProvider({
  saved,
  children,
}: {
  saved: NavPreferences | null;
  children: React.ReactNode;
}) {
  const [preferences, setPreferences] = useState(() => latest ?? saved ?? NAV_DEFAULTS);

  const change = useCallback((next: NavPreferences) => {
    latest = next;
    setPreferences(next);
    void api.put("/api/nav-preferences", next).catch(() => {
      // Kept for this session; not worth interrupting for.
    });
  }, []);

  // First run since 1.4: bring the browser's copy over.
  useEffect(() => {
    if (saved || latest) return;
    const old = parseNavPreferences(window.localStorage.getItem(OLD_STORAGE_KEY));
    if (!old) return;
    api
      .put("/api/nav-preferences", old)
      .then(() => {
        window.localStorage.removeItem(OLD_STORAGE_KEY);
        if (latest) return;
        latest = old;
        setPreferences(old);
      })
      .catch(() => {
        // Still in the browser: the next page load tries again.
      });
  }, [saved]);

  const value = useMemo<NavPreferencesValue>(
    () => ({
      preferences,
      toggleGroup: (id) =>
        void change({
          ...preferences,
          collapsedGroups: preferences.collapsedGroups.includes(id)
            ? preferences.collapsedGroups.filter((g) => g !== id)
            : [...preferences.collapsedGroups, id],
        }),
      toggleRail: () => void change({ ...preferences, railCollapsed: !preferences.railCollapsed }),
    }),
    [preferences, change],
  );

  return <NavPreferencesContext.Provider value={value}>{children}</NavPreferencesContext.Provider>;
}

export function useNavPreferences(): NavPreferencesValue {
  const value = useContext(NavPreferencesContext);
  if (!value) throw new Error("useNavPreferences needs a NavPreferencesProvider");
  return value;
}
