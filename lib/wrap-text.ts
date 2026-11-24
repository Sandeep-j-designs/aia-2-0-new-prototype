/**
 * Breaks text into lines of at most `width` characters, at the last space
 * where there is one and mid-word where there isn't. The breaks are for
 * display only: the stored text keeps just the line breaks the person typed.
 *
 * `map[i]` is the index in `raw` that display index `i` stands for (with one
 * extra entry for the end), so edits and the caret can move between the two.
 */
export function wrapText(raw: string, width: number) {
  // A break either takes the place of a space or is inserted before a char.
  const replace = new Set<number>()
  const insert = new Set<number>()
  let lineStart = 0
  let lastSpace = -1

  for (let i = 0; i < raw.length; i++) {
    const char = raw[i]
    if (char === "\n") {
      lineStart = i + 1
      lastSpace = -1
      continue
    }
    if (i - lineStart === width) {
      if (char === " ") {
        replace.add(i)
        lineStart = i + 1
        lastSpace = -1
        continue
      }
      if (lastSpace >= lineStart) {
        replace.add(lastSpace)
        lineStart = lastSpace + 1
      } else {
        insert.add(i)
        lineStart = i
      }
      lastSpace = -1
    }
    if (char === " ") lastSpace = i
  }

  let text = ""
  const map: number[] = []
  for (let i = 0; i < raw.length; i++) {
    if (insert.has(i)) {
      text += "\n"
      map.push(i)
    }
    text += replace.has(i) ? "\n" : raw[i]
    map.push(i)
  }
  map.push(raw.length)
  return { text, map }
}

/**
 * Applies an edit made to the wrapped text back to the stored text: finds the
 * changed span, maps it to the stored text and swaps in what was typed,
 * trimmed to `maxLength`. Returns the new stored text and its caret.
 */
export function applyWrappedEdit({
  raw,
  before,
  map,
  after,
  maxLength,
  multiline,
}: {
  raw: string
  /** The wrapped text before the edit, and its map. */
  before: string
  map: number[]
  /** The wrapped text after the edit, as the textarea reports it. */
  after: string
  maxLength: number
  /** Single-line fields turn typed or pasted breaks into spaces. */
  multiline: boolean
}) {
  let prefix = 0
  const shortest = Math.min(before.length, after.length)
  while (prefix < shortest && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (
    suffix < shortest - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  )
    suffix++

  const start = map[prefix]
  const end = Math.max(start, map[before.length - suffix])
  let typed = after.slice(prefix, after.length - suffix)
  if (!multiline) typed = typed.replace(/\r?\n/g, " ")
  const room = maxLength - (raw.length - (end - start))
  typed = typed.slice(0, Math.max(0, room))

  return {
    raw: raw.slice(0, start) + typed + raw.slice(end),
    caret: start + typed.length,
  }
}

/** The display index for a stored-text caret. */
export function displayCaret(map: number[], caret: number) {
  const index = map.findIndex((position) => position >= caret)
  return index === -1 ? map.length - 1 : index
}
