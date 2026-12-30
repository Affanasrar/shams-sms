"use client"

import dynamic from "next/dynamic"

// Leaf-only client provider (does NOT wrap {children}) so SSR stays enabled across the entire app.
const AdminCommandPaletteInner = dynamic(
  () => import("./client-providers").then((m) => m.AdminCommandPalette),
  { ssr: false }
)

export default function DynamicAdminCommandPalette() {
  return <AdminCommandPaletteInner />
}
