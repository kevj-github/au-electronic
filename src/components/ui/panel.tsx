import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * A bordered content panel (the brief's `.card.panel`): 20px padding, 12px
 * rhythm between children. Use for side-column blocks and page sections.
 */
function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      data-slot="panel"
      className={cn(
        "flex flex-col gap-3 rounded-card border border-border bg-card p-5",
        className
      )}
      {...props}
    />
  )
}

/** Small uppercase muted eyebrow label ("PELANGGAN"). */
function PanelLabel({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "text-caption font-medium tracking-wide text-muted-foreground uppercase",
        className
      )}
      {...props}
    />
  )
}

/** Title row inside a panel: heading on the left, an action on the right. */
function PanelHead({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-between gap-3", className)}
      {...props}
    />
  )
}

/** A hairline-ruled footer line inside a panel ("Sisa Tagihan … Rp x"). */
function PanelRule({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 border-t border-border pt-3",
        className
      )}
      {...props}
    />
  )
}

/** Two-up definition list under a rule (Telepon / Wilayah). */
function MetaList({
  items,
  className,
}: {
  items: Array<{ label: string; value: React.ReactNode; mono?: boolean }>
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-4 border-t border-border pt-3",
        className
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-caption text-muted-foreground">{item.label}</dt>
          <dd className={cn("wrap-anywhere", item.mono && "font-mono")}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A labelled form field: caption-sized muted label over the control. */
function Field({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"label"> & { label: React.ReactNode }) {
  return (
    <label className={cn("flex flex-col gap-1", className)} {...props}>
      <span className="text-caption text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

export { Panel, PanelLabel, PanelHead, PanelRule, MetaList, Field }
