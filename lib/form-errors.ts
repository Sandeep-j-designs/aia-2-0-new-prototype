import type { FieldErrors, FieldValues } from "react-hook-form"

/** Counts every field with an error, including those inside field arrays. */
export function countErrors<T extends FieldValues>(
  errors: FieldErrors<T>
): number {
  return Object.values(errors).reduce<number>((count, error) => {
    if (!error || typeof error !== "object") return count
    if ("type" in error && "message" in error) return count + 1
    return count + countErrors(error as FieldErrors)
  }, 0)
}
