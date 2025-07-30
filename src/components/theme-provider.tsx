"use client"

import * as React from "react"

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Since the useTheme hook now handles applying the theme directly to the
  // document, this provider is now just a simple wrapper. We keep it
  // in case we need to add more complex theme-related context in the future.
  return <>{children}</>
}
