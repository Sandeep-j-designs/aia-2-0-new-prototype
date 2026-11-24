import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-control-large w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-body-medium transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-label-medium file:text-foreground placeholder:text-muted-foreground hover:border-input-hover focus-visible:border-ring focus-visible:shadow-focus-field disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-disabled disabled:opacity-(--aia-opacity-disabled) aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
