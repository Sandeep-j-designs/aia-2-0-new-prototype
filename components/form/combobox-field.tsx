"use client"

import * as React from "react"
import { PlusIcon, SearchIcon } from "@/components/icons"
import type { FieldValues } from "react-hook-form"

import { cn } from "@/lib/utils"
import { findOption, type Option } from "@/lib/options"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item"
import { InputGroupAddon } from "@/components/ui/input-group"
import { selectTriggerClassName } from "@/components/ui/select"
import { ClearButton } from "./clear-button"
import { FormField, type FormFieldProps } from "./form-field"

export type PickerCreate = {
  /** The row's label, e.g. "Create vendor". */
  label: string
  /** Gets whatever was typed in the search, to prefill the new master's name. */
  onCreate: (query: string) => void
}

type ComboboxFieldProps<
  T extends FieldValues,
  O extends Option,
> = FormFieldProps<T, string> & {
  options: O[]
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  /** Runs after the value changes, e.g. to fill fields from the chosen master. */
  onSelect?: (option: O | null) => void
  /** A "+ Create …" row at the foot of the list, for a missing master. */
  create?: PickerCreate
  /** A per-row action beside the label, e.g. "Edit"; it never selects the row. */
  itemAction?: (option: O) => React.ReactNode
  /** Can't open, e.g. until the field it depends on is filled. */
  disabled?: boolean
  /** `ghost`: no border until hover, sized to its text (shadcn's ghost look). */
  variant?: PickerVariant
}

/**
 * A select-style field for long master lists: the search box and the
 * create row live inside the dropdown, never on the field itself. Short,
 * fixed lists use SelectField.
 */
export function ComboboxField<T extends FieldValues, O extends Option>({
  options,
  placeholder = "Select",
  searchPlaceholder = "Search",
  emptyMessage = "Nothing matches.",
  onSelect,
  create,
  itemAction,
  variant,
  disabled,
  ...props
}: ComboboxFieldProps<T, O>) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const anchorRef = React.useRef<HTMLDivElement | null>(null)
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)

  return (
    <FormField {...props}>
      {({ field, fieldState, id }) => {
        const selected = findOption(options, field.value) ?? null
        return (
          <Combobox
            items={options}
            value={selected}
            onValueChange={(option: O | null) => {
              field.onChange(option?.value ?? "")
              onSelect?.(option)
            }}
            open={open}
            onOpenChange={setOpen}
            onInputValueChange={setQuery}
            autoHighlight
            disabled={disabled}
          >
            <PickerTrigger
              variant={variant}
              anchorRef={anchorRef}
              triggerRef={(node) => {
                triggerRef.current = node
                field.ref(node)
              }}
              id={id}
              onBlur={field.onBlur}
              invalid={fieldState.invalid}
              label={props.label}
              filled={!!selected}
              clearable={!props.required}
              onClear={() => {
                field.onChange("")
                onSelect?.(null)
                triggerRef.current?.focus()
              }}
            >
              {selected?.label ?? placeholder}
            </PickerTrigger>
            <ComboboxContent
              anchor={anchorRef}
              // A ghost trigger hugs its text, so the list keeps a usable width.
              className={variant === "ghost" ? "min-w-72" : undefined}
            >
              <PickerSearch placeholder={searchPlaceholder} />
              <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>
              <ComboboxList>
                {(option: O) => (
                  <ComboboxItem key={option.value} value={option}>
                    <Item size="xs" className="p-0">
                      <ItemContent>
                        <ItemTitle>{option.label}</ItemTitle>
                        {option.description && (
                          <ItemDescription>
                            {option.description}
                          </ItemDescription>
                        )}
                      </ItemContent>
                    </Item>
                    {itemAction && (
                      <span
                        className="ml-auto shrink-0"
                        // The action is its own control: clicks on it must
                        // not reach the row and pick it.
                        onPointerDown={(event) => event.stopPropagation()}
                        onPointerUp={(event) => event.stopPropagation()}
                        onMouseUp={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          setOpen(false)
                        }}
                      >
                        {itemAction(option)}
                      </span>
                    )}
                  </ComboboxItem>
                )}
              </ComboboxList>
              {create && (
                <PickerCreateRow
                  create={create}
                  query={query}
                  onPick={() => setOpen(false)}
                />
              )}
            </ComboboxContent>
          </Combobox>
        )
      }}
    </FormField>
  )
}

export type PickerVariant = "default" | "ghost"

/**
 * The closed field: looks like a select, opens the list below it. A filled
 * optional field swaps its chevron for a × that empties it; a mandatory one
 * keeps its chevron, since it must always hold a value.
 */
export function PickerTrigger({
  variant = "default",
  anchorRef,
  triggerRef,
  id,
  onBlur,
  invalid,
  label,
  filled,
  clearable = true,
  onClear,
  adornment,
  children,
}: {
  variant?: PickerVariant
  anchorRef: React.Ref<HTMLDivElement>
  triggerRef: React.Ref<HTMLButtonElement>
  id: string
  onBlur: () => void
  invalid: boolean
  label: string
  filled: boolean
  /** False on mandatory fields: no ×, the chevron stays. */
  clearable?: boolean
  onClear: () => void
  /** Sits before the chevron/×, e.g. a "Class" badge. */
  adornment?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div
      ref={anchorRef}
      className={cn(
        "relative min-w-0",
        variant === "ghost" ? "w-fit" : "w-full"
      )}
    >
      <ComboboxTrigger
        id={id}
        ref={triggerRef}
        onBlur={onBlur}
        aria-invalid={invalid}
        data-filled={filled}
        data-clearing={filled && clearable}
        className={cn(
          selectTriggerClassName,
          "h-control-large w-full data-popup-open:border-ring data-[clearing=true]:pr-10 data-[filled=false]:text-muted-foreground data-[clearing=true]:[&>svg:last-child]:hidden",
          variant === "ghost" &&
            "max-w-md border-transparent bg-transparent px-2 hover:border-transparent hover:bg-hover data-popup-open:border-transparent data-popup-open:bg-hover"
        )}
      >
        <span className="min-w-0 flex-1 truncate text-left">{children}</span>
        {adornment}
      </ComboboxTrigger>
      {filled && clearable && <ClearButton label={label} onClear={onClear} />}
    </div>
  )
}

/** The search box pinned to the top of a picker's list. */
export function PickerSearch({
  placeholder = "Search",
  className,
  ...props
}: React.ComponentProps<typeof ComboboxInput>) {
  return (
    <ComboboxInput
      showTrigger={false}
      placeholder={placeholder}
      // A flat row over the list, not a second boxed field: the list's own
      // highlight already shows where the keyboard is.
      className={cn(
        "m-0! h-10! rounded-none border-0! border-b! border-border! bg-transparent! shadow-none! hover:border-border has-[[data-slot=input-group-control]:focus-visible]:border-border! has-[[data-slot=input-group-control]:focus-visible]:shadow-none!",
        className
      )}
      {...props}
    >
      <InputGroupAddon align="inline-start">
        <SearchIcon />
      </InputGroupAddon>
    </ComboboxInput>
  )
}

/** "+ Create vendor" at the foot of the list; carries the typed search. */
export function PickerCreateRow({
  create,
  query,
  onPick,
}: {
  create: PickerCreate
  query: string
  onPick: () => void
}) {
  const name = query.trim()
  return (
    <div className="border-t p-1.5">
      <button
        type="button"
        onClick={() => {
          onPick()
          create.onCreate(name)
        }}
        className="flex min-h-8 w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-label-medium text-primary outline-none hover:bg-accent focus-visible:bg-accent [&_svg]:size-4 [&_svg]:shrink-0"
      >
        <PlusIcon />
        <span className="truncate">
          {create.label}
          {name && ` “${name}”`}
        </span>
      </button>
    </div>
  )
}
