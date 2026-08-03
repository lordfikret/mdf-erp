"use client"

import * as React from "react"

export default function KapsulFabrikasiLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-6">
      {children}
    </div>
  );
}
