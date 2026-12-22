import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * A summary figure tile: muted caption over a `text-stat` value. `tone`
 * colours the value from the semantic tokens, never a raw palette class.
 */
function Stat({
  label,
  value,
  tone = "default",
  className,
}: {
  label: React.ReactNode
  value: React.ReactNode
  tone?: "default" | "link" | "danger" | "success"
  className?: string
}) {
  return (
    <div
      data-slot="stat"
      className={cn("flex min-w-0 flex-col gap-1 rounded-card border border-border bg-card p-5", className)}
    >
      <p className="text-muted-foreground">{label}</p>
      <p
        className={cn(
          "font-mono text-stat font-semibold tracking-tight wrap-anywhere",
          tone === "link" && "text-link",
          tone === "danger" && "text-danger",
          tone === "success" && "text-success"
        )}
      >
        {value}
      </p>
    </div>
  )
}

export { Stat }
