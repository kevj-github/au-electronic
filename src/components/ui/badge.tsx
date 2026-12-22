import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * Pill badges per the design system. `neutral` is the quiet tag (e.g. the
 * "otomatis" price marker); `warning` carries a hairline border so a checklist
 * warning reads as a callout rather than a status.
 */
const badgeVariants = cva(
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-2 overflow-hidden rounded-pill border border-transparent px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:pointer-events-none [&>svg]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary-accent",
        secondary: "bg-surface-subtle text-foreground",
        neutral: "bg-badge-neutral font-normal text-muted-foreground",
        success: "bg-success-subtle text-success",
        warning: "border-warning bg-warning-subtle py-2 text-warning whitespace-normal",
        info: "bg-info-subtle text-info",
        destructive: "bg-danger-subtle text-danger",
        outline: "border-border text-foreground",
        ghost: "hover:bg-surface-subtle",
        link: "text-link underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
