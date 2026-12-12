import type { Searchable } from '@/util/commandSearch'

export interface Command extends Searchable {
  id: string
  group: string
  run: () => void
  /** Shortcut that does the same thing, shown next to the label. */
  keys?: string
  /** Quiet text after the label. */
  detail?: string
  /** Figures shown at the right of a portfolio. */
  value?: string
  ytd?: number | null
  /** Set when `run` opens another dialog. */
  opensDialog?: boolean
}
