"use client"

import * as React from "react"
import type { FieldValues } from "react-hook-form"

import { findOption, type Option } from "@/lib/options"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ClearButton } from "./clear-button"
import { FormField, type FormFieldProps } from "./form-field"

type SelectFieldProps<T extends FieldValues, O extends Option> = FormFieldProps<
  T,
  string
> & {
  options: O[]
  placeholder?: string
  /** Runs after the value changes, e.g. to fill fields from the chosen option. */
  onSelect?: (option: O | null) => void
  /** Opens on mount, e.g. when a "Change" link swaps text for the field. */
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

/** A short, fixed list with no search. Long master lists use ComboboxField. */
export function SelectField<T extends FieldValues, O extends Option>({
  options,
  placeholder = "Select",
  onSelect,
  defaultOpen,
  onOpenChange,
  ...props
}: SelectFieldProps<T, O>) {
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)

  return (
    <FormField {...props}>
      {({ field, fieldState, id }) => (
        <div className="relative w-full min-w-0">
          <Select
            name={field.name}
            value={field.value}
            defaultOpen={defaultOpen}
            onOpenChange={onOpenChange}
            onValueChange={(value) => {
              field.onChange(value)
              onSelect?.(findOption(options, value) ?? null)
            }}
          >
            <SelectTrigger
              id={id}
              ref={(node) => {
                triggerRef.current = node
                field.ref(node)
              }}
              onBlur={field.onBlur}
              aria-invalid={fieldState.invalid}
              data-clearing={!!field.value && !props.required}
              className="w-full data-[clearing=true]:pr-10 data-[clearing=true]:*:data-[slot=select-icon]:hidden"
            >
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {field.value && !props.required && (
            <ClearButton
              label={props.label}
              onClear={() => {
                field.onChange("")
                onSelect?.(null)
                triggerRef.current?.focus()
              }}
            />
          )}
        </div>
      )}
    </FormField>
  )
}
