"use client"

import * as React from "react"
import {
  Controller,
  type Control,
  type ControllerFieldState,
  type ControllerRenderProps,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form"

import { cn } from "@/lib/utils"
import { RecordFormContext } from "./reading"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"

export type FormFieldProps<T extends FieldValues, V> = {
  control: Control<T>
  name: FieldPathByValue<T, V>
  label: string
  /** Keeps the label for screen readers only, e.g. inside a table cell. */
  hideLabel?: boolean
  required?: boolean
  description?: string
  orientation?: React.ComponentProps<typeof Field>["orientation"]
  className?: string
}

export type RenderProps<T extends FieldValues, V> = {
  field: ControllerRenderProps<T, FieldPathByValue<T, V>>
  fieldState: ControllerFieldState
  id: string
}

/**
 * Which fields a form labels: the minority. "required" (the default) puts a
 * dot on mandatory fields; "optional" tags the optional ones instead, for
 * forms where most fields are mandatory.
 */
export type FieldMarking = "required" | "optional"

const FieldMarkingContext = React.createContext<FieldMarking>("required")

export function FieldMarks({
  mode,
  children,
}: {
  mode: FieldMarking
  children: React.ReactNode
}) {
  return (
    <FieldMarkingContext.Provider value={mode}>
      {children}
    </FieldMarkingContext.Provider>
  )
}

/** Muted "Optional" after the label, same size as the label. */
export function OptionalTag() {
  return (
    <span data-edit-only className="text-body-small text-muted-foreground">
      Optional
    </span>
  )
}

/** Foundations "required" mark: a small amber dot after the label. */
export function RequiredDot() {
  return (
    <span
      aria-hidden="true"
      className="size-1.5 shrink-0 rounded-full bg-warning"
    />
  )
}

const isEmpty = (value: unknown) =>
  value == null || (typeof value === "string" && value.trim() === "")

export function FormField<T extends FieldValues, V>({
  control,
  name,
  label,
  hideLabel,
  required,
  description,
  orientation,
  className,
  children,
}: FormFieldProps<T, V> & {
  children: (props: RenderProps<T, V>) => React.ReactNode
}) {
  const id = name.replaceAll(".", "-")
  const marking = React.useContext(FieldMarkingContext)
  const inRecord = React.useContext(RecordFormContext)

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field
          data-invalid={fieldState.invalid}
          orientation={orientation}
          className={className}
        >
          <FieldLabel htmlFor={id} className={cn(hideLabel && "sr-only")}>
            {label}
            {marking === "required" && required && <RequiredDot />}
            {marking === "optional" && !required && <OptionalTag />}
          </FieldLabel>
          {inRecord ? (
            // Read, an empty value shows a faint dash where the value would
            // sit, so a blank field doesn't read as one that failed to load.
            // It fades as the box draws in; nothing moves.
            <div className="relative">
              {children({ field, fieldState, id })}
              {isEmpty(field.value) && (
                <span
                  aria-hidden
                  data-empty-dash
                  className="pointer-events-none absolute inset-x-0 top-0 flex h-control-large items-center text-body-medium text-muted-foreground"
                >
                  —
                </span>
              )}
            </div>
          ) : (
            children({ field, fieldState, id })
          )}
          {description && (
            <FieldDescription data-edit-only>{description}</FieldDescription>
          )}
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  )
}
