"use client"

import { Settings2Icon } from "@/components/icons"
import { Controller, useFormContext } from "react-hook-form"

import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

/** Item / Accounting mode, as Tally names them, and the field settings. */
export function ModeBar({
  onModeChange,
  onConfigure,
}: {
  onModeChange: (mode: PurchaseVoucher["mode"]) => void
  onConfigure: () => void
}) {
  const { control } = useFormContext<PurchaseVoucher>()

  return (
    <div className="flex items-center justify-between">
      <Controller
        control={control}
        name="mode"
        render={({ field }) => (
          <Tabs
            value={field.value}
            onValueChange={(value) => {
              field.onChange(value)
              onModeChange(value as PurchaseVoucher["mode"])
            }}
          >
            <TabsList variant="line" className="h-10 gap-6 border-b p-0">
              <TabsTrigger
                value="item"
                className="h-full flex-none px-0 group-data-horizontal/tabs:after:-bottom-px"
              >
                Item Mode
              </TabsTrigger>
              <TabsTrigger
                value="accounting"
                className="h-full flex-none px-0 group-data-horizontal/tabs:after:-bottom-px"
              >
                Accounting Mode
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      />
      <Button type="button" variant="outline" onClick={onConfigure}>
        <Settings2Icon data-icon="inline-start" />
        Field Configuration
      </Button>
    </div>
  )
}
