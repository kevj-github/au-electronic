import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"
import { controlClassName } from "./control"

/**
 * The design system's form-control surface: 44px tall, hairline border,
 * control radius, a faint control shadow and the 2px accent focus outline.
 * Shared by Input and NativeSelect so every field in the app looks the same.
 */

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <InputPrimitive
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(
          controlClassName,
          "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
          className
        )}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input, controlClassName }
