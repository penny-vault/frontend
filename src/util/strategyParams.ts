// How strategy parameters are edited. pvbt describes each parameter by its Go
// type name (int, float64, bool, string, []string, asset.Asset,
// universe.Universe, portfolio.WeightedAssetList), plus optional choices and
// min/max limits. The form keeps every value as the text pvbt parses, so
// defaults and presets (which are text) load unchanged, and converts to JSON
// types on submit.

import type { StrategyParameter } from '@/api/endpoints/strategies'

export type ParamKind =
  | 'int'
  | 'float'
  | 'bool'
  | 'asset'
  | 'universe'
  | 'weights'
  | 'choice'
  | 'multi'
  | 'text'

export function paramKind(p: StrategyParameter): ParamKind {
  if (p.choices?.length) {
    // A []string with choices takes any number of them; a string takes one.
    return p.type === '[]string' ? 'multi' : 'choice'
  }
  switch (p.type) {
    case 'int':
    case 'int64':
      return 'int'
    case 'float':
    case 'float64':
      return 'float'
    case 'bool':
      return 'bool'
    case 'asset.Asset':
      return 'asset'
    case 'universe.Universe':
      return 'universe'
    case 'portfolio.WeightedAssetList':
      return 'weights'
    default:
      return 'text'
  }
}

/** Display label: "rebalance_threshold" / "cash-ticker" -> "rebalance threshold" / "cash ticker". */
export function paramLabel(p: StrategyParameter): string {
  return p.name.replace(/[_-]+/g, ' ')
}

/** Default or preset value as the text the form edits. */
export function paramText(v: unknown): string {
  if (v == null) return ''
  if (Array.isArray(v)) return v.map(String).join(',')
  return String(v)
}

/**
 * A parameter with no default may be left blank: the strategy decides what
 * blank means (for example a built-in fallback ticker).
 */
export function isOptional(p: StrategyParameter): boolean {
  return paramText(p.default).trim() === ''
}

// ---------------------------------------------------------------------------
// Limits (int and float64). Both are inclusive, and 0 is a real limit.

function fmtLimit(n: number): string {
  return String(Number(n.toFixed(6)))
}

/** "1 to 24", "at least 0", "at most 1", or null when unlimited. */
export function paramRange(p: StrategyParameter): string | null {
  const kind = paramKind(p)
  if (kind !== 'int' && kind !== 'float') return null
  const hasMin = p.min != null
  const hasMax = p.max != null
  if (hasMin && hasMax) return `${fmtLimit(p.min!)} to ${fmtLimit(p.max!)}`
  if (hasMin) return `at least ${fmtLimit(p.min!)}`
  if (hasMax) return `at most ${fmtLimit(p.max!)}`
  return null
}

function rangeError(p: StrategyParameter, n: number): string | null {
  const tooLow = p.min != null && n < p.min
  const tooHigh = p.max != null && n > p.max
  if (!tooLow && !tooHigh) return null
  const range = paramRange(p)!
  return `Enter a number ${range.startsWith('at') ? range : `from ${range}`}.`
}

// ---------------------------------------------------------------------------
// Tickers ("SPY,QQQ") and multiple choices ("Value,Momentum")

export function parseTickers(raw: string): string[] {
  return raw
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
}

export function formatTickers(tickers: string[]): string {
  return tickers.join(',')
}

export function parseList(raw: string): string[] {
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}

/** Selected choices in the strategy's order, so the same set always sends the same text. */
export function formatChoices(p: StrategyParameter, selected: string[]): string {
  const set = new Set(selected)
  return (p.choices ?? []).filter((c) => set.has(c)).join(',')
}

// ---------------------------------------------------------------------------
// Weighted assets ("SPY:0.6,IEF:0.4"), matching pvbt's portfolio.WeightedAssetList

export interface WeightRow {
  ticker: string
  /** Fraction of the portfolio, or null when the weight is blank or not a number. */
  weight: number | null
}

/** Lenient parse for editing: keeps incomplete rows so they can be shown. */
export function parseWeights(raw: string): WeightRow[] {
  if (!raw.trim()) return []
  return raw.split(',').map((pair) => {
    const idx = pair.indexOf(':')
    const ticker = (idx === -1 ? pair : pair.slice(0, idx)).trim().toUpperCase()
    const w = idx === -1 ? '' : pair.slice(idx + 1).trim()
    const n = w === '' ? NaN : Number(w)
    return { ticker, weight: Number.isFinite(n) ? n : null }
  })
}

/** Round to 6 decimals so 0.1 + 0.2 style noise never reaches the API. */
function clean(n: number): number {
  return Number(n.toFixed(6))
}

export function formatWeights(rows: WeightRow[]): string {
  return rows.map((r) => `${r.ticker}:${r.weight == null ? '' : clean(r.weight)}`).join(',')
}

export function weightsTotal(rows: WeightRow[]): number {
  return clean(rows.reduce((s, r) => s + (r.weight ?? 0), 0))
}

/** pvbt's limit: totals up to 1.0001 pass, to allow for rounded weights. */
export const MAX_TOTAL_WEIGHT = 1.0001

export function weightsOver(rows: WeightRow[]): boolean {
  return weightsTotal(rows) > MAX_TOTAL_WEIGHT
}

/** Same rules pvbt enforces, so the form never submits a value the backtest rejects. */
export function weightsError(rows: WeightRow[]): string | null {
  if (rows.length === 0) return 'Add at least one holding.'
  const seen = new Set<string>()
  for (const [i, r] of rows.entries()) {
    if (!r.ticker) return `Choose a ticker for holding ${i + 1}.`
    if (r.weight == null) return `Enter a weight for ${r.ticker}.`
    if (r.weight < 0) return `${r.ticker} can't have a negative weight.`
    if (seen.has(r.ticker)) return `${r.ticker} is listed more than once.`
    seen.add(r.ticker)
  }
  if (weightsOver(rows)) {
    return `Weights add up to ${formatPct(weightsTotal(rows))}. Bring them down to 100% or less.`
  }
  return null
}

export function formatPct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(2))}%`
}

// ---------------------------------------------------------------------------
// Validation and submission

export function paramError(p: StrategyParameter, raw: string): string | null {
  const v = raw.trim()
  const kind = paramKind(p)
  if (v === '' && isOptional(p) && kind !== 'weights') return null
  switch (kind) {
    case 'int': {
      if (!/^-?\d+$/.test(v)) return 'Enter a whole number.'
      return rangeError(p, parseInt(v, 10))
    }
    case 'float': {
      const n = v === '' ? NaN : Number(v)
      if (!Number.isFinite(n)) return 'Enter a number.'
      return rangeError(p, n)
    }
    case 'bool':
      return null
    case 'asset':
      return parseTickers(v).length === 1 ? null : 'Choose a ticker.'
    case 'universe':
      return parseTickers(v).length > 0 ? null : 'Add at least one ticker.'
    case 'weights':
      if (v === '' && isOptional(p)) return null
      return weightsError(parseWeights(v))
    case 'choice':
      return p.choices!.includes(v) ? null : `Choose one of: ${p.choices!.join(', ')}.`
    case 'multi': {
      // Choosing none is allowed and sends "".
      const unknown = parseList(v).filter((c) => !p.choices!.includes(c))
      return unknown.length ? `${unknown.join(', ')} is not one of the options.` : null
    }
    case 'text':
      return null
  }
}

/**
 * The JSON value sent for a parameter: numbers and booleans typed, the rest
 * as pvbt text. A blank value is sent as "" (never omitted: pv-api requires
 * every parameter), including for numbers.
 */
export function paramValue(p: StrategyParameter, raw: string): unknown {
  const v = raw.trim()
  const kind = paramKind(p)
  if (v === '' && kind !== 'bool') return ''
  switch (kind) {
    case 'int':
      return parseInt(v, 10)
    case 'float':
      return Number(v)
    case 'bool':
      return v === '' ? '' : v === 'true'
    case 'asset':
    case 'universe':
      return formatTickers(parseTickers(v))
    case 'weights':
      return formatWeights(parseWeights(v))
    case 'multi':
      return formatChoices(p, parseList(v))
    default:
      return v
  }
}

// ---------------------------------------------------------------------------
// Presets

export interface PresetLike {
  name: string
  parameters: Record<string, unknown>
}

/** Every parameter at the strategy's default. */
export function defaultValues(params: StrategyParameter[]): Record<string, string> {
  const vals: Record<string, string> = {}
  for (const p of params) vals[p.name] = paramText(p.default)
  return vals
}

/**
 * Values for a preset: the defaults with the preset on top, so nothing from a
 * previously chosen preset carries over. An empty name means the defaults.
 */
export function presetValues(
  params: StrategyParameter[],
  presets: PresetLike[],
  name: string
): Record<string, string> {
  const vals = defaultValues(params)
  const preset = name ? presets.find((p) => p.name === name) : undefined
  for (const [k, v] of Object.entries(preset?.parameters ?? {})) vals[k] = paramText(v)
  return vals
}

/** Label for the "no preset" option; avoids clashing with a preset named Default. */
export function defaultPresetLabel(presets: PresetLike[]): string {
  return presets.some((p) => p.name.trim().toLowerCase() === 'default')
    ? 'Strategy defaults'
    : 'Default'
}
