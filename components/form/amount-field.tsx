"use client"

import type { FieldValues } from "react-hook-form"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"
import { FormField, type FormFieldProps } from "./form-field"
import { readAmount, useReading } from "./reading"

type AmountFieldProps<T extends FieldValues> = FormFieldProps<T, string> & {
  placeholder?: string
  /** Leading unit, e.g. "₹"; trailing units such as "%" go in `suffix`. */
  prefix?: string
  suffix?: string
  /** Runs after each change, e.g. to recompute a dependent figure. */
  onValueChange?: (value: string) => void
  /** Accepts a leading minus, e.g. for a round off that lowers the total. */
  allowNegative?: boolean
}

export function AmountField<T extends FieldValues>({
  placeholder = "0.00",
  prefix,
  suffix,
  onValueChange,
  allowNegative,
  ...props
}: AmountFieldProps<T>) {
  // Read, the figure is written the way a bill writes it — ₹2,23,251.20 —
  // in the same right-aligned spot the input will type it.
  const reading = useReading()
  return (
    <FormField {...props}>
      {({ field, fieldState, id }) => (
        <InputGroup>
          {prefix && (
            <InputGroupAddon
              className={cn(
                "transition-opacity duration-200 motion-reduce:transition-none",
                reading && "opacity-0"
              )}
            >
              <InputGroupText>{prefix}</InputGroupText>
            </InputGroupAddon>
          )}
          <InputGroupInput
            {...field}
            value={reading ? readAmount(field.value, prefix) : field.value}
            readOnly={reading}
            onChange={(event) => {
              const value = allowNegative
                ? event.target.value
                    .replace(/[^\d.-]/g, "")
                    .replace(/(?!^)-/g, "")
                : event.target.value.replace(/[^\d.]/g, "")
              field.onChange(value)
              onValueChange?.(value)
            }}
            id={id}
            inputMode="decimal"
            placeholder={placeholder}
            autoComplete="off"
            aria-invalid={fieldState.invalid}
            className="text-right tabular-nums"
          />
          {suffix && (
            <InputGroupAddon align="inline-end">
              <InputGroupText>{suffix}</InputGroupText>
            </InputGroupAddon>
          )}
        </InputGroup>
      )}
    </FormField>
  )
}
