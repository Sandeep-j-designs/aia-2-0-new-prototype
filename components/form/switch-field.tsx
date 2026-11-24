"use client"

import type { FieldValues } from "react-hook-form"

import { Switch } from "@/components/ui/switch"
import { FormField, type FormFieldProps } from "./form-field"

export function SwitchField<T extends FieldValues>(
  props: FormFieldProps<T, boolean>
) {
  return (
    <FormField orientation="horizontal" {...props}>
      {({ field, id }) => (
        <Switch
          id={id}
          ref={field.ref}
          name={field.name}
          checked={field.value}
          onCheckedChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FormField>
  )
}
