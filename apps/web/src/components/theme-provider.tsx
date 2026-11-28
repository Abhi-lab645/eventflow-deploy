"use client";

import React, { createContext, useContext, useEffect } from "react";

type Theme = "light";

interface ThemeContextValue {
  theme: "light";
  resolvedTheme: "light";
  setTheme: (theme: string) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  setTheme: () => {},
});

/**
 * EventFlow Soft Modern Workspace — Light Only
 * Enforces light theme globally and migrates any previously stored preferences.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    try {
      // Safely clear any legacy dark theme preference
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("eventflow-theme");
        if (stored && stored !== "light") {
          localStorage.removeItem("eventflow-theme");
        }
        document.documentElement.setAttribute("data-theme", "light");
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
      }
    } catch {
      // ignore local storage errors
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme: "light", resolvedTheme: "light", setTheme: () => {} }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}


