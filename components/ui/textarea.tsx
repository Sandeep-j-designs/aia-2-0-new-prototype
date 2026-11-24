import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-body-medium transition-colors outline-none placeholder:text-muted-foreground hover:border-input-hover focus-visible:border-ring focus-visible:shadow-focus-field disabled:cursor-not-allowed disabled:bg-disabled disabled:opacity-(--aia-opacity-disabled) aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
