import { PORTFOLIO_VIEWS } from './portfolioViews'

/**
 * Key strings are `KeyboardEvent.key` values. A space separates keys pressed
 * one after another ("g p"); "mod+" is Command on a Mac and Ctrl elsewhere.
 */
export const KEYS = {
  search: 'mod+k',
  searchAlt: '/',
  portfolios: 'g p',
  strategies: 'g s',
  help: 'g h',
  newPortfolio: 'n',
  previousPortfolio: '[',
  nextPortfolio: ']',
  shortcuts: '?'
} as const

export interface ShortcutGroup {
  title: string
  items: { label: string; keys: string[] }[]
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Anywhere',
    items: [
      { label: 'Search', keys: [KEYS.search, KEYS.searchAlt] },
      { label: 'Go to portfolios', keys: [KEYS.portfolios] },
      { label: 'Go to strategies', keys: [KEYS.strategies] },
      { label: 'Go to help', keys: [KEYS.help] },
      { label: 'New portfolio', keys: [KEYS.newPortfolio] },
      { label: 'Keyboard shortcuts', keys: [KEYS.shortcuts] }
    ]
  },
  {
    title: 'In a portfolio',
    items: [
      ...PORTFOLIO_VIEWS.map((v, i) => ({ label: v.label, keys: [String(i + 1)] })),
      { label: 'Previous portfolio, same view', keys: [KEYS.previousPortfolio] },
      { label: 'Next portfolio, same view', keys: [KEYS.nextPortfolio] }
    ]
  }
]

export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')

/** Key caps to draw for a key string: "g p" gives ["G", "P"]. */
export function keyCaps(keys: string, mac = isMac): string[] {
  return keys
    .split(' ')
    .flatMap((k) => (k.startsWith('mod+') ? [mac ? '⌘' : 'Ctrl', k.slice(4)] : [k]))
    .map((k) => (k.length === 1 ? k.toUpperCase() : k))
}
