export type Option = { value: string; label: string; description?: string }

export function findOption<T extends Option>(options: T[], value: string) {
  return options.find((option) => option.value === value)
}
