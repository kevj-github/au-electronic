import * as React from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { controlClassName } from "./control"

/**
 * A native `<select>` wearing the design system's control surface, so filters
 * and forms match the text inputs beside them. Native on purpose: on phones it
 * opens the OS picker, which is the best small-screen select there is.
 */
const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.ComponentProps<"select">
>(({ className, children, ...props }, ref) => {
  return (
    <span data-slot="native-select" className={cn("relative block", className)}>
      <select
        ref={ref}
        className={cn(controlClassName, "cursor-pointer appearance-none pr-10")}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  )
})
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
