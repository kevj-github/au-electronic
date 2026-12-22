import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Data table primitives. Styling lives in globals.css (`.data-table`), driven
 * entirely by tokens, so every list in the app shares one look.
 *
 * The table is responsive by itself: below the `tablet` breakpoint each row
 * restacks into a card. Mark cells with `cell`/`label` so the card knows where
 * to put them:
 *   - `cell="primary"` — the card's title, top-left
 *   - `cell="lead"`    — a control before the title (e.g. a checkbox)
 *   - `cell="action"`  — top-right actions
 *   - `cell="full"`    — a full-width cell with its own layout (inline editors)
 *   - `label="Total"`  — rendered as a "Total … value" line in the card
 * One markup for every width means no second `sm:hidden` card list to keep in
 * step with the table.
 */

function TableCard({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="table-card"
      className={cn("overflow-hidden rounded-card border border-border bg-card", className)}
      {...props}
    />
  )
}

function Table({
  className,
  head = "plain",
  ...props
}: React.ComponentProps<"table"> & {
  /** `caps`: small uppercase muted headers on a subtle band (detail tables). */
  head?: "plain" | "caps"
}) {
  return (
    <table
      data-slot="table"
      data-head={head}
      className={cn("data-table", className)}
      {...props}
    />
  )
}

function TableHeader(props: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" {...props} />
}

function TableBody(props: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" {...props} />
}

function TableRow({
  hover = true,
  ...props
}: React.ComponentProps<"tr"> & { hover?: boolean }) {
  return <tr data-slot="table-row" data-hover={hover ? "" : undefined} {...props} />
}

type Align = "start" | "center" | "end"

function TableHead({
  align,
  ...props
}: Omit<React.ComponentProps<"th">, "align"> & { align?: Align }) {
  return <th data-slot="table-head" data-align={align} {...props} />
}

function TableCell({
  align,
  cell,
  label,
  ...props
}: Omit<React.ComponentProps<"td">, "align"> & {
  align?: Align
  cell?: "primary" | "lead" | "action" | "full"
  label?: string
}) {
  return (
    <td
      data-slot="table-cell"
      data-align={align}
      data-cell={cell}
      data-label={label}
      {...props}
    />
  )
}

export { TableCard, Table, TableHeader, TableBody, TableRow, TableHead, TableCell }
