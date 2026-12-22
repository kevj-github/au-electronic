import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * A centred full-message screen (not found, error, system locked): page-title
 * heading, muted explanation, optional detail and actions. `fullscreen` fills
 * the viewport for screens rendered outside the app shell.
 */
function MessageScreen({
  title,
  description,
  detail,
  actions,
  fullscreen = false,
  headingLevel = "h1",
  className,
}: {
  title: React.ReactNode
  description: React.ReactNode
  detail?: React.ReactNode
  actions?: React.ReactNode
  fullscreen?: boolean
  headingLevel?: "h1" | "h2"
  className?: string
}) {
  const Heading = headingLevel
  return (
    <div
      data-slot="message-screen"
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-4 py-16 text-center",
        fullscreen && "min-h-dvh bg-surface-subtle",
        className
      )}
    >
      <Heading className="text-heading-page font-bold tracking-tight">{title}</Heading>
      <p className="max-w-md text-muted-foreground">{description}</p>
      {detail && <p className="font-mono text-caption text-muted-foreground">{detail}</p>}
      {actions && <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}

export { MessageScreen }
