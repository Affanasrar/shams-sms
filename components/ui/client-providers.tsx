"use client"

import React, { useEffect } from "react"
import { CommandPaletteProvider } from "./command-palette"

export function AdminCommandPalette() {
  return (
    <CommandPaletteProvider>
      {null}
    </CommandPaletteProvider>
  )
}

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-fatal: SW registration skipped
      })
    }
  }, [])

  return null
}
