"use client";

import { useTheme } from "@/hooks/use-theme";
import * as React from "react";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Initialize theme
  useTheme();

  return <>{children}</>;
}
