"use client"

import * as React from "react"

import {
  items as sampleItems,
  ledgers as sampleLedgers,
  vendors as sampleVendors,
  type Item,
  type Ledger,
  type Vendor,
  type VendorAddress,
} from "@/lib/purchase-voucher/masters"

type Masters = {
  vendors: Vendor[]
  ledgers: Ledger[]
  items: Item[]
  addVendor: (vendor: Vendor) => void
  addLedger: (ledger: Ledger) => void
  addItem: (item: Item) => void
  /** Adds the address to the vendor, or replaces the one with its id. */
  saveVendorAddress: (vendorId: string, address: VendorAddress) => void
}

const MastersContext = React.createContext<Masters | null>(null)

// DEV: load from the masters API; created masters POST there.
// The sales side passes its own lists: customers (in the vendor slot, same
// shape), finished goods and outward charges.
export function MastersProvider({
  children,
  vendors: initialVendors = sampleVendors,
  ledgers: initialLedgers = sampleLedgers,
  items: initialItems = sampleItems,
}: {
  children: React.ReactNode
  vendors?: Vendor[]
  ledgers?: Ledger[]
  items?: Item[]
}) {
  const [vendors, setVendors] = React.useState(initialVendors)
  const [ledgers, setLedgers] = React.useState(initialLedgers)
  const [items, setItems] = React.useState(initialItems)

  const value = React.useMemo<Masters>(
    () => ({
      vendors,
      ledgers,
      items,
      addVendor: (vendor) => setVendors((list) => [vendor, ...list]),
      addLedger: (ledger) => setLedgers((list) => [ledger, ...list]),
      addItem: (item) => setItems((list) => [item, ...list]),
      saveVendorAddress: (vendorId, address) =>
        setVendors((list) =>
          list.map((vendor) => {
            if (vendor.value !== vendorId) return vendor
            const exists = vendor.addresses.some((a) => a.id === address.id)
            return {
              ...vendor,
              addresses: exists
                ? vendor.addresses.map((a) =>
                    a.id === address.id ? address : a
                  )
                : [...vendor.addresses, address],
            }
          })
        ),
    }),
    [vendors, ledgers, items]
  )

  return <MastersContext value={value}>{children}</MastersContext>
}

export function useMasters() {
  const masters = React.use(MastersContext)
  if (!masters) throw new Error("useMasters needs a MastersProvider")
  return masters
}
