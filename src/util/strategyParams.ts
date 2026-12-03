// How strategy parameters are edited. pvbt describes each parameter by its Go
// type name (int, float64, bool, asset.Asset, universe.Universe,
// portfolio.TargetWeights, string) and optionally a list of allowed choices.
// The form keeps every value as the text pvbt parses, so presets and defaults
// (which are text) load unchanged, and converts to JSON types on submit.

import type { StrategyParameter } from '@/api/endpoints/strategies'

export type ParamKind =
  | 'int'
  | 'float'
  | 'bool'
  | 'asset'
  | 'universe'
  | 'weights'
  | 'choice'
  | 'text'

export function paramKind(p: StrategyParameter): ParamKind {
  if (p.choices?.length) return 'choice'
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
    case 'portfolio.TargetWeights':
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

// ---------------------------------------------------------------------------
// Tickers ("SPY,QQQ")

export function parseTickers(raw: string): string[] {
  return raw
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
}

export function formatTickers(tickers: string[]): string {
  return tickers.join(',')
}

// ---------------------------------------------------------------------------
// Target weights ("SPY:0.6,IEF:0.4"), matching pvbt's portfolio.TargetWeights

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

const WEIGHT_EPSILON = 1e-9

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
  const total = weightsTotal(rows)
  if (total > 1 + WEIGHT_EPSILON) {
    return `Weights add up to ${formatPct(total)}. Bring them down to 100% or less.`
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
  switch (paramKind(p)) {
    case 'int':
      if (v === '') return 'Enter a whole number.'
      return /^-?\d+$/.test(v) ? null : 'Enter a whole number.'
    case 'float':
      if (v === '') return 'Enter a number.'
      return Number.isFinite(Number(v)) ? null : 'Enter a number.'
    case 'bool':
      return null
    case 'asset':
      return parseTickers(v).length === 1 ? null : 'Choose a ticker.'
    case 'universe':
      return parseTickers(v).length > 0 ? null : 'Add at least one ticker.'
    case 'weights':
      return weightsError(parseWeights(v))
    case 'choice':
      return p.choices!.includes(v) ? null : `Choose one of: ${p.choices!.join(', ')}.`
    case 'text':
      return null
  }
}

/** The JSON value sent for a parameter: numbers and booleans typed, the rest as pvbt text. */
export function paramValue(p: StrategyParameter, raw: string): unknown {
  const v = raw.trim()
  switch (paramKind(p)) {
    case 'int':
      return parseInt(v, 10)
    case 'float':
      return Number(v)
    case 'bool':
      return v === 'true'
    case 'asset':
    case 'universe':
      return formatTickers(parseTickers(v))
    case 'weights':
      return formatWeights(parseWeights(v))
    default:
      return v
  }
}
