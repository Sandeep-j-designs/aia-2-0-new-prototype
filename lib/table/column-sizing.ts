// Column widths for every module table in the prototype (the table
// standard). A table gives each column a size and these rules decide the
// widths; components/table/use-column-widths.ts wires them to the pointer,
// the keyboard and storage.
//
// 1. Until anyone resizes, the columns share the scroller's width between
//    their min and max, so the table fits the screen exactly.
// 2. A resize moves one border: the column and its right-hand neighbour
//    trade width, so no other column moves (1px of pointer is 1px of
//    border). Once the neighbour is at its min the table grows and scrolls;
//    narrowing shrinks that overflow back before the neighbour widens.
// 3. The last column takes up slack (a wider window), so the table always
//    meets the edge: no gap, no empty filler column.
// 4. No column goes under its min: the width its header needs in full.

export type ColumnSize = {
  /** px: the header's label, sort arrow and funnel in full. */
  min: number
  /** px: the design's width; the starting point for the fit. */
  preferred: number
  /** px: caps the automatic fit and a column's own drag. */
  max: number
}

export type Sizes = Record<string, ColumnSize>
/** Widths someone set by hand, by column id. */
export type SetWidths = Partial<Record<string, number>>

/** The checkbox and kebab bookends: fixed, outside the fit. */
export const SELECT_WIDTH = 50
export const ACTIONS_WIDTH = 68

/**
 * A width set by hand. Only the min applies: a column that gave way to its
 * neighbour may hold more than its max, so the table never opens a gap.
 */
export function clampSet(size: ColumnSize, value: number) {
  return Math.round(
    Math.max(size.min, Number.isFinite(value) ? value : size.preferred)
  )
}

/** A column's own drag: between its min and max. */
export function clampWidth(size: ColumnSize, value: number) {
  return Math.round(
    Math.max(
      size.min,
      Math.min(size.max, Number.isFinite(value) ? value : size.preferred)
    )
  )
}

/** The column that takes up spare width: the last one, by the edge. */
export function elasticColumn(shown: string[]): string | undefined {
  return shown.at(-1)
}

/** Widths for the shown columns, in px, by id (rules 1, 3 and 4). */
export function sizeColumns(
  shown: string[],
  sizes: Sizes,
  available: number | null,
  manual: SetWidths
): Record<string, number> {
  const space =
    available === null ? null : available - SELECT_WIDTH - ACTIONS_WIDTH
  const fixed = shown.filter((id) => manual[id] !== undefined)
  const widths: Record<string, number> = Object.fromEntries(
    fixed.map((id) => [id, clampSet(sizes[id], manual[id]!)])
  )

  // Set by hand: every column holds still except the last, which meets the
  // edge without going under its own set width.
  if (fixed.length > 0) {
    shown
      .filter((id) => manual[id] === undefined)
      .forEach((id) => (widths[id] = sizes[id].preferred))
    const elastic = elasticColumn(shown)
    if (elastic && space !== null) {
      const others = shown
        .filter((id) => id !== elastic)
        .reduce((sum, id) => sum + widths[id], 0)
      const floor =
        manual[elastic] !== undefined ? widths[elastic] : sizes[elastic].min
      widths[elastic] = Math.max(floor, Math.round(space - others))
    }
    return widths
  }

  // Not touched yet: share the space between min and max, and hand any
  // slack past every max to the columns in proportion.
  Object.assign(widths, share(shown, sizes, space))
  if (space !== null) {
    const slack = space - shown.reduce((sum, id) => sum + widths[id], 0)
    if (slack > 0)
      Object.assign(
        widths,
        spread(shown, slack, (id) => widths[id])
      )
  }
  return widths
}

/**
 * Moves the border on `id`'s right to make it `target` wide (rule 2).
 * `base` holds every shown column's current width.
 */
export function resizeAtBorder(
  shown: string[],
  sizes: Sizes,
  base: Record<string, number>,
  id: string,
  target: number,
  available: number | null
): SetWidths {
  const width = clampWidth(sizes[id], target)
  const delta = width - base[id]
  const next = shown[shown.indexOf(id) + 1]
  const result: SetWidths = { ...base, [id]: width }
  // The last column has no neighbour; sizeColumns stops it short of a gap.
  if (!next) return result
  // How far the table runs past the scroller before this drag.
  const overflow =
    available === null
      ? 0
      : Math.max(
          0,
          SELECT_WIDTH +
            ACTIONS_WIDTH +
            shown.reduce((sum, c) => sum + base[c], 0) -
            available
        )
  const neighbourChange = delta < 0 ? -Math.max(0, -delta - overflow) : delta
  result[next] = clampSet(sizes[next], base[next] - neighbourChange)
  return result
}

/** Shares `target` between the columns' min and max (null = preferred). */
function share(ids: string[], sizes: Sizes, target: number | null) {
  const sum = (key: keyof ColumnSize) =>
    ids.reduce((total, id) => total + sizes[id][key], 0)
  const preferred = sum("preferred")
  const goal = Math.round(
    Math.max(sum("min"), Math.min(sum("max"), target ?? preferred))
  )
  const growing = goal >= preferred
  const room = growing ? sum("max") - preferred : preferred - sum("min")
  return spread(
    ids,
    goal - preferred,
    (id) => sizes[id].preferred,
    (id) =>
      growing
        ? sizes[id].max - sizes[id].preferred
        : sizes[id].preferred - sizes[id].min,
    room
  )
}

/**
 * Adds `extra` to each column's base in proportion to its weight (its base
 * by default). Rounding is carried across columns, so an exact fit never
 * leaves a 1px gap or a 1px scrollbar.
 */
function spread(
  ids: string[],
  extra: number,
  base: (id: string) => number,
  weight: (id: string) => number = base,
  totalWeight = ids.reduce((sum, id) => sum + weight(id), 0)
) {
  let running = 0
  let allocated = 0
  return Object.fromEntries(
    ids.map((id) => {
      running +=
        base(id) + (totalWeight ? (extra * weight(id)) / totalWeight : 0)
      const width = Math.round(running) - allocated
      allocated += width
      return [id, width]
    })
  )
}

/** The table's width: the bookends plus every shown column. */
export function tableWidth(shown: string[], widths: Record<string, number>) {
  return (
    SELECT_WIDTH +
    ACTIONS_WIDTH +
    shown.reduce((sum, id) => sum + widths[id], 0)
  )
}
