"use client"

import type { FieldValues } from "react-hook-form"

import { Textarea } from "@/components/ui/textarea"
import { FormField, type FormFieldProps } from "./form-field"

type TextareaFieldProps<T extends FieldValues> = FormFieldProps<T, string> & {
  placeholder?: string
  rows?: number
}

export function TextareaField<T extends FieldValues>({
  placeholder,
  rows = 2,
  ...props
}: TextareaFieldProps<T>) {
  return (
    <FormField {...props}>
      {({ field, fieldState, id }) => (
        <Textarea
          {...field}
          id={id}
          rows={rows}
          placeholder={placeholder}
          aria-invalid={fieldState.invalid}
        />
      )}
    </FormField>
  )
}
