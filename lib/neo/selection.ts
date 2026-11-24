/**
 * The rows ticked in whichever list is on screen, so "these" means them.
 * Lists publish their selection; Neo's runtime listens.
 */
type Listener = (ids: string[]) => void

let selected: string[] = []
const listeners = new Set<Listener>()

export const setNeoSelection = (ids: string[]) => {
  if (
    ids.length === selected.length &&
    ids.every((id, i) => id === selected[i])
  )
    return
  selected = ids
  listeners.forEach((listener) => listener(ids))
}

export const subscribeNeoSelection = (listener: Listener) => {
  listeners.add(listener)
  listener(selected)
  return () => {
    listeners.delete(listener)
  }
}
