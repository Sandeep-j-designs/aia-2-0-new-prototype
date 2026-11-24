"use client"

import * as React from "react"

import { can, ROLES, roleLabel, type Permission, type Role } from "@/lib/rbac"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const KEY = "aia.role"
const CHANGED = "aia:role"

function readRole(): Role {
  try {
    const saved = sessionStorage.getItem(KEY)
    return ROLES.some((r) => r.value === saved) ? (saved as Role) : "admin"
  } catch {
    return "admin"
  }
}

function writeRole(role: Role) {
  try {
    sessionStorage.setItem(KEY, role)
  } catch {}
  window.dispatchEvent(new Event(CHANGED))
}

/** The signed-in person's role; Admin until switched. Lasts the session. */
export function useRole(): Role {
  return React.useSyncExternalStore(
    (notify) => {
      window.addEventListener(CHANGED, notify)
      return () => window.removeEventListener(CHANGED, notify)
    },
    readRole,
    () => "admin" as Role
  )
}

/** Whether the signed-in role may do this (P2P PRD RBAC table). */
export function useCan(permission: Permission) {
  return can(useRole(), permission)
}

/** Why a control is unavailable, for its tooltip or hint. */
export function useCannotSay() {
  const role = useRole()
  return (what: string) => `${roleLabel(role)} can't ${what}`
}

/**
 * The avatar, with the role menu behind it: the prototype's way to see each
 * role's screens. A real session would carry the role instead.
 */
export function RoleMenu() {
  const role = useRole()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account, signed in as ${roleLabel(role)}`}
        className="flex size-8 items-center justify-center rounded-full bg-(--aia-background-neutral) text-body-medium-strong text-foreground outline-none focus-visible:shadow-focus-ring"
      >
        A
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col">
          <span className="text-body-medium-strong">Lakksith</span>
          <span className="text-body-small font-normal text-label">
            Viewing as {roleLabel(role)}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-body-small font-normal text-label">
          Role (prototype)
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={role}
          onValueChange={(value) => writeRole(value as Role)}
        >
          {ROLES.map((r) => (
            <DropdownMenuRadioItem key={r.value} value={r.value}>
              {r.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
