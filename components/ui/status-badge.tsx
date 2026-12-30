import React from "react"
import { cn } from "@/lib/utils"

type KnownStatus =
  | "PAID"
  | "PENDING"
  | "OVERDUE"
  | "UNPAID"
  | "PARTIAL"
  | "ACTIVE"
  | "INACTIVE"
  | "PROCESSING"
  | "COMPLETED"
  | "DROPPED"
  | "PENDING_COMPLETION"

interface StatusBadgeProps {
  status: KnownStatus | string
  className?: string
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  PAID: { label: "Paid", className: "badge-success" },
  PENDING: { label: "Pending", className: "badge-warning" },
  OVERDUE: { label: "Overdue", className: "badge-error" },
  UNPAID: { label: "Unpaid", className: "badge-error" },
  PARTIAL: { label: "Partial", className: "badge-warning" },
  ACTIVE: { label: "Active", className: "badge-success" },
  INACTIVE: { label: "Inactive", className: "badge-warning" },
  PROCESSING: { label: "Processing", className: "badge-info" },
  COMPLETED: { label: "Completed", className: "badge-info" },
  DROPPED: { label: "Dropped", className: "badge-error" },
  PENDING_COMPLETION: { label: "Pending Completion", className: "badge-warning" },
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status ? status.replace(/_/g, " ") : "Unknown",
    className: "badge-info",
  }

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium",
        config.className,
        className
      )}
    >
      {config.label}
    </span>
  )
}
