# Purchase Vouchers

The New Purchase Voucher form, built only from shadcn/ui components (Radix
base) on Next.js, React Hook Form and Zod. It opens empty.

```bash
npm install
npm run dev -- -p 3010   # http://localhost:3010 → /purchase-vouchers/new
```

## Structure

Each layer only imports from the layers below it.

```
app/purchase-vouchers/new/page.tsx   route; MastersProvider + the form
components/purchase-voucher/         the voucher, laid out as /new
  purchase-voucher-form.tsx          form state, line arrays, submit, dialogs
  voucher-header.tsx                 title, Delete, Approve
  mode-bar.tsx                       Item / Accounting Mode tabs, Field Configuration
  bill-details-card.tsx              Bill Details + Vendor Details (vendor fills the rest)
  additional-details-card.tsx        sections switched on in Field Configuration
  item-details-card.tsx              purchase ledger + item lines
  ledgers-card.tsx                   ledger lines
  line-parts.tsx                     row menu, HSN/SAC line, row selection
  totals-card.tsx                    sub total, GST + RCM, TDS/TCS, adjustments
  masters-provider.tsx               masters in memory; created masters join them
  dialogs/                           Create Vendor, New Ledger, GST details,
                                     Field Configuration, Additional Fields
components/form/                     shadcn fields bound to React Hook Form
components/ui/                       shadcn components, customised as the design system
lib/purchase-voucher/                schema, master schemas, masters, totals,
                                     additional-field definitions
lib/                                 states, format, options, form-errors, utils
```

The `components/form` fields are generic: pass any form's `control` and a
field name, and TypeScript checks that the name points at a value of the
right type (string, Date, boolean).

## Wiring it up

| Seam    | Where                             | Replace with                     |
| ------- | --------------------------------- | -------------------------------- |
| Masters | `lib/purchase-voucher/masters.ts` | the vendors, items, ledgers… API |
| Approve | `approve()` in `purchase-voucher-form.tsx` (`// DEV:`) | `POST` the voucher |
| Totals  | `lib/purchase-voucher/totals.ts`  | keep for display; the server recomputes |

## Behaviour

- Same layout, spacing and interactions as AIA - Purchase Vouchers `/new`
  (Pass 1). Item Mode / Accounting Mode; Accounting hides Item Details.
- Picking a vendor fills Billing Address, GST Treatment, GSTIN and Source of
  Supply; the branch fills Destination. Filled values lock; the pencil edits.
- "+" in Vendor Name and Ledger Name creates the master and selects it.
- Picking an item fills HSN/SAC and GST; Amount follows Qty × Rate less
  Discount and stays editable. The HSN/SAC pencil opens GST details.
- Row menu duplicates, clears or deletes; checkboxes delete in bulk.
- Field Configuration switches Additional Details sections on; Add Details
  edits them.
- IGST across states, GST within one; RCM keeps GST off the grand total.
- Approve validates everything at once (untouched blank rows are ignored)
  and focuses the first error. Ctrl+Enter approves.

## Design-system changes in `components/ui`

36px controls with a darker hover edge, 12/600 slate labels and table heads,
cards at 20px padding with the `/new` border, primary-coloured line tabs, a
`destructive-ghost` button for Delete, white dialog footers. Tokens in
`app/globals.css` (palette from `/new`, plus `--heading`, `--label`,
`--input-hover`).

Not built yet (Pass 2): Sync to Tally, RCM ledger, ineligible ITC mapping,
the duplicate-master check, cost centre allocation, bill allocation, and the
TDS/TCS and adjustment figures (their "+" adds a ledger line).
