// Who can do what in procure-to-pay (P2P PRD, "RBAC"). The prototype has
// one signed-in person; the role is switchable from the avatar menu so each
// role's screens can be seen. DEV: the role comes from the session.

export type Role =
  | "admin"
  | "purchase-manager"
  | "purchaser"
  | "store"
  | "accountant"
  | "viewer"

export const ROLES: { value: Role; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "purchase-manager", label: "Purchase Manager" },
  { value: "purchaser", label: "Purchaser" },
  { value: "store", label: "Store" },
  { value: "accountant", label: "Accountant" },
  { value: "viewer", label: "Viewer" },
]

export type Permission =
  | "po.edit"
  | "po.close"
  | "grn.edit"
  | "purchase.edit"
  | "links.confirm"
  | "sync"

/** The PRD's table, row for row. Everyone can view lists and reports. */
const GRANTS: Record<Permission, Role[]> = {
  "po.edit": ["admin", "purchase-manager", "purchaser"],
  "po.close": ["admin", "purchase-manager"],
  "grn.edit": ["admin", "purchase-manager", "store"],
  "purchase.edit": ["admin", "purchase-manager", "accountant"],
  "links.confirm": [
    "admin",
    "purchase-manager",
    "purchaser",
    "store",
    "accountant",
  ],
  sync: ["admin", "purchase-manager", "accountant"],
}

export const can = (role: Role, permission: Permission) =>
  GRANTS[permission].includes(role)

export const roleLabel = (role: Role) =>
  ROLES.find((r) => r.value === role)?.label ?? role
