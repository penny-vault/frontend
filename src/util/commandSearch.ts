export interface Searchable {
  label: string
  /** Extra text that should find the item, such as a benchmark ticker. */
  keywords?: string
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/**
 * How well one typed word matches some text; 0 means no match.
 * 3: starts a word. 2: matches the initials ("adm" for Accelerating Dual
 * Momentum). 1: appears inside a word, for two or more letters.
 */
function tokenScore(token: string, text: string): number {
  const words = tokenize(text)
  if (words.some((w) => w.startsWith(token))) return 3
  if (token.length < 2) return 0
  if (
    words
      .map((w) => w[0])
      .join('')
      .includes(token)
  )
    return 2
  return words.some((w) => w.includes(token)) ? 1 : 0
}

function itemTokenScore(token: string, item: Searchable): number {
  const label = tokenScore(token, item.label)
  if (label) return label
  return item.keywords && tokenScore(token, item.keywords) ? 0.5 : 0
}

/** Average score over the typed words. 0 unless every word matches. */
export function scoreItem(tokens: string[], item: Searchable): number {
  if (!tokens.length) return 0
  let total = 0
  for (const t of tokens) {
    const s = itemTokenScore(t, item)
    if (!s) return 0
    total += s
  }
  const leads = tokenize(item.label).join(' ').startsWith(tokens.join(' '))
  return total / tokens.length + (leads ? 1 : 0)
}

/**
 * Scores "portfolio + view" searches such as "growth risk": one or more words
 * must name the view and the others must all match the portfolio. Ranks just
 * below a direct match of the same quality.
 */
export function scorePair(tokens: string[], portfolio: Searchable, view: Searchable): number {
  let best = 0
  for (const viewToken of tokens) {
    const viewScore = tokenScore(viewToken, view.label)
    if (viewScore < 3) continue
    const rest = tokens.filter((t) => t !== viewToken && tokenScore(t, view.label) < 3)
    // Words that fit the view too may belong to the portfolio's name.
    const candidates = [rest, tokens.filter((t) => t !== viewToken)]
    for (const words of candidates) {
      const s = scoreItem(words, portfolio)
      if (s) best = Math.max(best, (s + viewScore) / 2 - 0.5)
    }
  }
  return best
}
