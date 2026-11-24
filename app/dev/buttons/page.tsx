import { PlusIcon } from "@/components/icons"

import { Button } from "@/components/ui/button"

/** Foundations button set (Figma 32:990) and the shadcn variant each maps to. */
const ROWS = [
  { name: "Primary", variant: "default" },
  { name: "Default", variant: "outline" },
  { name: "Secondary (Tinted)", variant: "secondary" },
  { name: "Ghost", variant: "ghost" },
] as const

const STATES = ["Rest", "Hover", "Pressed", "Disabled"] as const

export default function ButtonsPage() {
  return (
    <main className="flex flex-col gap-6 p-page">
      <h1 className="text-heading-small">Buttons</h1>
      <table className="w-fit border-separate border-spacing-x-6 border-spacing-y-4 text-left">
        <thead>
          <tr className="text-body-small-strong text-label">
            <th>Foundations</th>
            <th>shadcn variant</th>
            {STATES.map((state) => (
              <th key={state}>{state}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.name}>
              <td className="text-body-medium">{row.name}</td>
              <td className="font-mono text-body-small text-label">
                {row.variant}
              </td>
              {STATES.map((state) => (
                <td key={state}>
                  <Button
                    variant={row.variant}
                    data-demo-state={state}
                    disabled={state === "Disabled"}
                  >
                    <PlusIcon data-icon="inline-start" />
                    Button
                  </Button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}
