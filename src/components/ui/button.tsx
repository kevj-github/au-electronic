import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * Buttons per the AU Electronic Enhanced design system: 44px controls
 * (`h-control`), 36px compact (`h-control-sm`), 56px large (`h-control-lg`),
 * control radius, medium weight. Colours come from tokens via the theme — never
 * pass raw palette classes (`text-red-500`) to a Button; pick a variant.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-control border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-colors outline-none select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-accent",
        outline:
          "border-border bg-background shadow-control hover:bg-surface-subtle aria-expanded:bg-surface-subtle",
        secondary:
          "bg-surface-subtle text-foreground hover:bg-nav-active aria-expanded:bg-nav-active",
        ghost:
          "font-normal hover:bg-surface-subtle aria-expanded:bg-surface-subtle",
        destructive:
          "bg-danger-subtle text-danger hover:bg-danger hover:text-on-primary focus-visible:outline-danger",
        link: "text-link underline-offset-4 hover:underline",
      },
      size: {
        default: "h-control px-4",
        xs: "h-7 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-control-sm gap-1.5 px-3 text-xs",
        lg: "h-control-lg px-6",
        icon: "size-control",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-control-sm",
        "icon-lg": "size-control-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

/**
 * Square icon-only button. `tone="danger"` is the brief's red trash button;
 * the default is a muted icon that darkens on hover.
 */
const iconButtonVariants = cva(
  "inline-grid size-control-sm shrink-0 place-items-center rounded-control border-0 bg-transparent transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      tone: {
        default: "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
        danger: "text-danger hover:bg-danger-subtle",
        primary: "text-muted-foreground hover:bg-nav-active hover:text-primary",
      },
    },
    defaultVariants: { tone: "default" },
  }
)

function IconButton({
  className,
  tone,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof iconButtonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="icon-button"
      className={cn(iconButtonVariants({ tone }), className)}
      {...props}
    />
  )
}

export { Button, buttonVariants, IconButton, iconButtonVariants }
