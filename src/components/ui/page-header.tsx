import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * The brief's page head: a 28px bold title with tight tracking, an optional
 * muted line under it, and the page's primary action on the right (full width
 * on phones).
 */
function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <section
      data-slot="page-header"
      className={cn(
        "flex flex-wrap items-start justify-between gap-4",
        className
      )}
    >
      <div className="min-w-0">
        <PageTitle>{title}</PageTitle>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:max-sm:flex-1">
          {actions}
        </div>
      )}
    </section>
  )
}

function PageTitle({ className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      className={cn("text-heading-page font-bold tracking-tight", className)}
      {...props}
    />
  )
}

/** A section heading inside a page (e.g. "Item Pesanan", "Pembayaran"). */
function SectionTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn("text-heading-section font-medium", className)}
      {...props}
    />
  )
}

export { PageHeader, PageTitle, SectionTitle }
