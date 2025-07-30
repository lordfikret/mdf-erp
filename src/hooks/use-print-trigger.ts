
"use client"

import * as React from "react"

export function usePrintTrigger() {
  const handlePrint = React.useCallback(() => {
    document.body.classList.add("printing");
    window.print();
    document.body.classList.remove("printing");
  }, []);

  return { handlePrint };
}

    