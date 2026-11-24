"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  additionalSections,
  defaultFieldConfiguration,
  type FieldConfiguration,
} from "@/lib/purchase-voucher/additional-fields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"

type FieldConfigurationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: FieldConfiguration
  onSave: (value: FieldConfiguration) => void
}

export function FieldConfigurationDialog({
  open,
  onOpenChange,
  value,
  onSave,
}: FieldConfigurationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Field Configuration</DialogTitle>
          <DialogDescription>
            Configure optional voucher fields.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so edits start from the saved setup. */}
        <FieldConfigurationEditor
          initial={value}
          onSave={(next) => {
            onSave(next)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function FieldConfigurationEditor({
  initial,
  onSave,
}: {
  initial: FieldConfiguration
  onSave: (value: FieldConfiguration) => void
}) {
  const [draft, setDraft] = React.useState(initial)
  const [activeId, setActiveId] = React.useState(additionalSections[0].id)
  const active = additionalSections.find((section) => section.id === activeId)!
  const activeConfig = draft[activeId]

  function update(
    sectionId: string,
    change: Partial<FieldConfiguration[string]>
  ) {
    setDraft((current) => ({
      ...current,
      [sectionId]: { ...current[sectionId], ...change },
    }))
  }

  return (
    <>
      <div className="grid min-h-80 gap-4 sm:grid-cols-[14rem_1fr]">
        <nav aria-label="Sections" className="flex flex-col gap-1">
          {additionalSections.map((section) => {
            const config = draft[section.id]
            const shown = Object.values(config.fields).filter(Boolean).length
            return (
              <Button
                key={section.id}
                type="button"
                variant="ghost"
                aria-current={section.id === activeId}
                onClick={() => setActiveId(section.id)}
                className={cn(
                  "justify-between",
                  section.id === activeId && "bg-accent"
                )}
              >
                {section.title}
                <Badge variant={config.enabled ? "secondary" : "outline"}>
                  {config.enabled ? `${shown}/${section.fields.length}` : "Off"}
                </Badge>
              </Button>
            )
          })}
        </nav>

        <FieldSet>
          <FieldLegend variant="label">{active.title}</FieldLegend>
          <Field orientation="horizontal">
            <FieldLabel htmlFor={`section-${active.id}`}>
              Show this section on the voucher
            </FieldLabel>
            <Switch
              id={`section-${active.id}`}
              checked={activeConfig.enabled}
              onCheckedChange={(enabled) => update(active.id, { enabled })}
            />
          </Field>
          <FieldGroup data-slot="checkbox-group">
            {active.fields.map((field) => (
              <Field
                key={field.id}
                orientation="horizontal"
                data-disabled={!activeConfig.enabled}
              >
                <Checkbox
                  id={`field-${field.id}`}
                  checked={activeConfig.fields[field.id]}
                  disabled={!activeConfig.enabled}
                  onCheckedChange={(checked) =>
                    update(active.id, {
                      fields: {
                        ...activeConfig.fields,
                        [field.id]: checked === true,
                      },
                    })
                  }
                />
                <FieldLabel
                  htmlFor={`field-${field.id}`}
                  className="text-body-medium text-foreground"
                >
                  {field.label}
                </FieldLabel>
              </Field>
            ))}
          </FieldGroup>
        </FieldSet>
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          className="sm:mr-auto"
          onClick={() => setDraft(defaultFieldConfiguration)}
        >
          Reset to Default
        </Button>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="button" onClick={() => onSave(draft)}>
          Save
        </Button>
      </DialogFooter>
    </>
  )
}
