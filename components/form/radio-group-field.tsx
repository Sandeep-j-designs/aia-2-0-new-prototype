"use client"

import type { FieldValues } from "react-hook-form"

import type { Option } from "@/lib/options"
import { Field, FieldLabel } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { FormField, type FormFieldProps } from "./form-field"

type RadioGroupFieldProps<T extends FieldValues> = FormFieldProps<T, string> & {
  options: Option[]
}

export function RadioGroupField<T extends FieldValues>({
  options,
  ...props
}: RadioGroupFieldProps<T>) {
  return (
    <FormField {...props}>
      {({ field, id }) => (
        <RadioGroup
          id={id}
          name={field.name}
          value={field.value}
          onValueChange={field.onChange}
          className="flex gap-4"
        >
          {options.map((option) => (
            <Field
              key={option.value}
              orientation="horizontal"
              className="w-auto"
            >
              <RadioGroupItem
                value={option.value}
                id={`${id}-${option.value}`}
              />
              <FieldLabel
                htmlFor={`${id}-${option.value}`}
                className="text-body-medium text-foreground"
              >
                {option.label}
              </FieldLabel>
            </Field>
          ))}
        </RadioGroup>
      )}
    </FormField>
  )
}
