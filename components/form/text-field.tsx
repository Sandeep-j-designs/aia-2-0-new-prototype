"use client"

import type { FieldValues } from "react-hook-form"

import { Input } from "@/components/ui/input"
import { FormField, type FormFieldProps } from "./form-field"

type TextFieldProps<T extends FieldValues> = FormFieldProps<T, string> &
  Pick<React.ComponentProps<"input">, "placeholder" | "inputMode" | "maxLength">

export function TextField<T extends FieldValues>({
  placeholder,
  inputMode,
  maxLength,
  ...props
}: TextFieldProps<T>) {
  return (
    <FormField {...props}>
      {({ field, fieldState, id }) => (
        <Input
          {...field}
          id={id}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          autoComplete="off"
          aria-invalid={fieldState.invalid}
        />
      )}
    </FormField>
  )
}
