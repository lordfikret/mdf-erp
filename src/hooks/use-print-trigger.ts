
"use client";

import * as React from "react";

/**
 * DEPRECATED: This hook is no longer in use.
 * The printing logic has been moved to a more robust system using react-to-print.
 * This file is kept for historical purposes and can be removed in the future.
 */
export function usePrintTrigger() {
  const handlePrint = React.useCallback(() => {
    // This logic is deprecated.
  }, []);

  return { handlePrint };
}
