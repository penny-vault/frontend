// Mock model for per-security contribution, mirroring the pv-api definition.
// Each security k has a daily dollar profit pnl_k(t); summed over every
// security (cash included) it equals the portfolio's daily change, so
//
//   contribution of S over (a, b] = sum_{k in S} sum_{t in (a, b]} pnl_k(t) / V(a)
//
// adds up exactly across securities, and the same number comes out of
// /holdings-impact, the filtered /performance series, and the Returns page.

import type {
  Drawdown,
  HoldingsImpactItem,
  HoldingsImpactPeriod,
  HoldingsImpactResponse,
  PerformancePoint,
  PortfolioPerformance,
  PortfolioSecuritiesResponse,
  PortfolioSecurity
} from '@/api/endpoints/portfolios'

function mulberry32(seed: number) {
  return function (): number {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface UniverseEntry {
  id: string
  ticker: string
  /** Steady-state likelihood of being held in a given month. */
  popularity: number
  /** Relative position size when held. */
  size: number
  /** Idiosyncratic daily volatility around the portfolio's return. */
  idio: number
}

export const CASH_ID = '$CASH'

const UNIVERSE: UniverseEntry[] = [
  { id: 'BBG000BDTBL9', ticker: 'SPY', popularity: 0.92, size: 3.0, idio: 0.002 },
  { id: 'BBG000BSWKH7', ticker: 'QQQ', popularity: 0.8, size: 2.4, idio: 0.006 },
  { id: 'BBG000BHTMY2', ticker: 'VTI', popularity: 0.7, size: 2.2, idio: 0.002 },
  { id: 'BBG000BDXCJ5', ticker: 'IEF', popularity: 0.62, size: 1.6, idio: 0.007 },
  { id: 'BBG000BJKYW3', ticker: 'TLT', popularity: 0.5, size: 1.4, idio: 0.011 },
  { id: 'BBG000BB5BF6', ticker: 'GLD', popularity: 0.48, size: 1.1, idio: 0.01 },
  { id: 'BBG000BZ4X49', ticker: 'VEA', popularity: 0.42, size: 1.2, idio: 0.006 },
  { id: 'BBG000BB6WG8', ticker: 'BND', popularity: 0.4, size: 1.3, idio: 0.006 },
  { id: 'BBG000PHYQS2', ticker: 'VNQ', popularity: 0.3, size: 0.9, idio: 0.012 },
  { id: 'BBG000BRSY41', ticker: 'EFA', popularity: 0.28, size: 1.0, idio: 0.007 },
  { id: 'BBG000BGJRC8', ticker: 'EEM', popularity: 0.24, size: 0.9, idio: 0.012 },
  { id: 'BBG000BDSKD7', ticker: 'IWM', popularity: 0.22, size: 1.0, idio: 0.01 },
  { id: 'BBG000BCSST7', ticker: 'XLK', popularity: 0.2, size: 0.8, idio: 0.012 },
  { id: 'BBG000BJ5HK0', ticker: 'XLE', popularity: 0.16, size: 0.7, idio: 0.017 },
  { id: 'BBG000PS6GH4', ticker: 'SHY', popularity: 0.15, size: 1.2, idio: 0.004 },
  { id: 'BBG000BCSXH9', ticker: 'XLU', popularity: 0.13, size: 0.7, idio: 0.011 },
  { id: 'BBG000BCSV06', ticker: 'XLV', popularity: 0.12, size: 0.7, idio: 0.009 },
  { id: 'BBG000PRJJM9', ticker: 'DBC', popularity: 0.1, size: 0.6, idio: 0.014 },
  { id: 'BBG000N4G8K4', ticker: 'LQD', popularity: 0.09, size: 0.8, idio: 0.006 },
  { id: 'BBG000BCSRM4', ticker: 'XLF', popularity: 0.08, size: 0.6, idio: 0.013 },
  { id: 'BBG002PHQS61', ticker: 'HYG', popularity: 0.06, size: 0.6, idio: 0.008 },
  { id: 'BBG000BMK9V8', ticker: 'DIA', popularity: 0.05, size: 0.7, idio: 0.005 },
  { id: 'BBG000QHKH17', ticker: 'USO', popularity: 0.03, size: 0.4, idio: 0.022 },
  { id: 'BBG000DH4Z27', ticker: 'SLV', popularity: 0.03, size: 0.4, idio: 0.018 }
]

const CASH_DAILY = 0.00008

interface Model {
  points: PerformancePoint[]
  ids: string[]
  tickerOf: Map<string, string>
  /** pnl[t].get(id) = dollar profit of id on day t; index 0 is empty. */
  pnl: Map<string, number>[]
  /** weight[t].get(id) for every held security on day t. */
  weight: Map<string, number>[]
}

let cached: { source: PortfolioPerformance; model: Model } | null = null

function buildModel(perf: PortfolioPerformance): Model {
  const points = perf.points
  const holdRand = mulberry32(9131)
  const noise = mulberry32(5150)

  // Monthly holding sets with persistence, so positions run for months
  // to years rather than flickering.
  const held = new Set<string>()
  let month = ''
  let monthWeights = new Map<string, number>()

  const pnl: Map<string, number>[] = [new Map()]
  const weight: Map<string, number>[] = []

  for (let t = 0; t < points.length; t++) {
    const m = points[t]!.date.slice(0, 7)
    if (m !== month) {
      month = m
      for (const u of UNIVERSE) {
        const was = held.has(u.id)
        const p = was ? 0.85 + u.popularity * 0.13 : u.popularity * 0.12
        if (holdRand() < p) held.add(u.id)
        else held.delete(u.id)
      }
      // Guarantee a diversified book of at least three positions.
      for (const u of UNIVERSE) {
        if (held.size >= 3) break
        held.add(u.id)
      }
      const cashWeight = holdRand() < 0.35 ? 0.02 + holdRand() * 0.1 : 0.005
      let total = 0
      const raw = new Map<string, number>()
      for (const u of UNIVERSE) {
        if (!held.has(u.id)) continue
        const w = u.size * (0.7 + holdRand() * 0.6)
        raw.set(u.id, w)
        total += w
      }
      monthWeights = new Map()
      for (const [id, w] of raw) monthWeights.set(id, (w / total) * (1 - cashWeight))
      monthWeights.set(CASH_ID, cashWeight)
    }
    weight.push(monthWeights)

    if (t === 0) continue
    const prev = points[t - 1]!
    const r = prev.portfolioValue > 0 ? points[t]!.portfolioValue / prev.portfolioValue - 1 : 0
    const w = weight[t - 1]!
    const cashW = w.get(CASH_ID) ?? 0
    const assetR = (r - cashW * CASH_DAILY) / (1 - cashW)

    // Mean-zero idiosyncratic shocks (weighted) keep the asset sum exact.
    const shocks = new Map<string, number>()
    let weightedShock = 0
    for (const [id, wk] of w) {
      if (id === CASH_ID) continue
      const u = UNIVERSE.find((x) => x.id === id)!
      const e = (noise() - 0.5) * 2 * u.idio
      shocks.set(id, e)
      weightedShock += (wk / (1 - cashW)) * e
    }
    const day = new Map<string, number>()
    const v0 = prev.portfolioValue
    for (const [id, wk] of w) {
      if (id === CASH_ID) continue
      day.set(id, v0 * wk * (assetR + shocks.get(id)! - weightedShock))
    }
    // Cash absorbs the cent-level rounding in the fixture so the day's
    // profits sum exactly to the change in portfolio value.
    let others = 0
    for (const v of day.values()) others += v
    day.set(CASH_ID, points[t]!.portfolioValue - v0 - others)
    pnl.push(day)
  }

  const tickerOf = new Map<string, string>([[CASH_ID, CASH_ID]])
  for (const u of UNIVERSE) tickerOf.set(u.id, u.ticker)
  return { points, ids: [...UNIVERSE.map((u) => u.id), CASH_ID], tickerOf, pnl, weight }
}

function model(perf: PortfolioPerformance): Model {
  if (!cached || cached.source !== perf) cached = { source: perf, model: buildModel(perf) }
  return cached.model
}

export class UnknownSecuritiesError extends Error {
  constructor(public readonly unknown: string[]) {
    super(`Unknown securities: ${unknown.join(', ')}`)
  }
}

function resolveSelection(m: Model, ids: string[]): Set<string> {
  const known = new Set(m.ids)
  const unknown = ids.filter((id) => !known.has(id))
  if (unknown.length) throw new UnknownSecuritiesError(unknown)
  return new Set(ids)
}

/** V(t0) plus the selection's cumulative profit, for every day. */
function selectedValues(m: Model, selected: Set<string>): number[] {
  const out: number[] = new Array(m.points.length)
  out[0] = m.points[0]!.portfolioValue
  for (let t = 1; t < m.points.length; t++) {
    let d = 0
    for (const [id, v] of m.pnl[t]!) if (selected.has(id)) d += v
    out[t] = out[t - 1]! + d
  }
  return out
}

/** Market value of the selection at each day's close. */
function selectedMarketValues(m: Model, selected: Set<string>): number[] {
  return m.points.map((p, t) => {
    let w = 0
    for (const [id, wk] of m.weight[t]!) if (selected.has(id)) w += wk
    return w * p.portfolioValue
  })
}

/**
 * Growth index of the selection held on its own: each day's profit over the
 * prior day's market value, compounded. Flat while nothing is held.
 */
function selectedIndex(m: Model, selected: Set<string>): number[] {
  const n = selectedValues(m, selected)
  const mv = selectedMarketValues(m, selected)
  const out: number[] = [1]
  for (let t = 1; t < n.length; t++) {
    out.push(mv[t - 1]! > 0 ? out[t - 1]! * (1 + (n[t]! - n[t - 1]!) / mv[t - 1]!) : out[t - 1]!)
  }
  return out
}

export function filteredPerformance(
  perf: PortfolioPerformance,
  ids: string[]
): PortfolioPerformance {
  const m = model(perf)
  const set = resolveSelection(m, ids)
  const sel = selectedValues(m, set)
  const mv = selectedMarketValues(m, set)
  return {
    ...perf,
    points: m.points.map((p, i): PerformancePoint => ({
      ...p,
      selectedValue: sel[i]!,
      selectedMarketValue: mv[i]!
    }))
  }
}

const MIN_DRAWDOWN_DEPTH = 0.05

/**
 * pv-api detectDrawdowns generalized to a filtered series: the peak is the
 * running high of the selection's value N, and depth is the loss from that
 * peak over the portfolio's value V at the peak. With N = V it is the
 * ordinary drawdown.
 */
function detectDrawdowns(dates: string[], n: number[], v: number[]): Drawdown[] {
  const out: Drawdown[] = []
  let peakIdx = 0
  let troughIdx = 0
  let depth = 0
  let inDrawdown = false
  const ret = (a: number, b: number) => (v[a]! === 0 ? 0 : (n[b]! - n[a]!) / v[a]!)
  for (let i = 1; i < n.length; i++) {
    if (n[i]! >= n[peakIdx]!) {
      if (inDrawdown && depth <= -MIN_DRAWDOWN_DEPTH) {
        out.push({
          start: dates[peakIdx]!,
          trough: dates[troughIdx]!,
          recovery: dates[i]!,
          depth,
          days: i - peakIdx
        })
      }
      inDrawdown = false
      peakIdx = i
      continue
    }
    if (!inDrawdown || n[i]! < n[troughIdx]!) {
      troughIdx = i
      depth = ret(peakIdx, i)
    }
    inDrawdown = true
  }
  if (inDrawdown && depth <= -MIN_DRAWDOWN_DEPTH) {
    out.push({
      start: dates[peakIdx]!,
      trough: dates[troughIdx]!,
      recovery: null,
      depth,
      days: n.length - 1 - peakIdx
    })
  }
  return out.sort((a, b) => a.depth - b.depth)
}

/**
 * Empty ids means unfiltered (the portfolio's own drawdowns). With ids,
 * 'return' measures the selection held on its own, 'contribution' its share
 * of the portfolio.
 */
export function filteredDrawdowns(
  perf: PortfolioPerformance,
  ids: string[],
  measure: 'return' | 'contribution' = 'return'
): Drawdown[] {
  const m = model(perf)
  const dates = m.points.map((p) => p.date)
  if (ids.length && measure === 'return') {
    const idx = selectedIndex(m, resolveSelection(m, ids))
    return detectDrawdowns(dates, idx, idx)
  }
  const sel = ids.length
    ? selectedValues(m, resolveSelection(m, ids))
    : m.points.map((p) => p.portfolioValue)
  return detectDrawdowns(
    m.points.map((p) => p.date),
    sel,
    m.points.map((p) => p.portfolioValue)
  )
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6
}

/** Last index whose date is on or before `date`, or -1. */
function lastOnOrBefore(dates: string[], date: string): number {
  let idx = -1
  for (let i = 0; i < dates.length; i++) {
    if (dates[i]! <= date) idx = i
    else break
  }
  return idx
}

function shiftYears(date: string, years: number): string {
  const y = parseInt(date.slice(0, 4), 10) - years
  return `${String(y).padStart(4, '0')}${date.slice(4)}`
}

type PeriodKey = HoldingsImpactPeriod['period']

/**
 * Period base points are the prior close, matching how the Returns page
 * measures a year (prior year-end to year-end), so YTD here equals the
 * current-year row there.
 */
function periodWindows(dates: string[]): { id: PeriodKey; label: string; a: number }[] {
  const end = dates[dates.length - 1]!
  const out: { id: PeriodKey; label: string; a: number }[] = [
    { id: 'inception', label: 'Since inception', a: 0 }
  ]
  for (const [id, n, label] of [
    ['5y', 5, 'Last 5 years'],
    ['3y', 3, 'Last 3 years'],
    ['1y', 1, 'Last 1 year']
  ] as const) {
    const want = shiftYears(end, n)
    if (want < dates[0]!) continue
    out.push({ id, label, a: Math.max(0, lastOnOrBefore(dates, want)) })
  }
  const priorYearEnd = lastOnOrBefore(dates, `${parseInt(end.slice(0, 4), 10) - 1}-12-31`)
  out.push({ id: 'ytd', label: 'Year to date', a: Math.max(0, priorYearEnd) })
  return out
}

export function holdingsImpact(
  perf: PortfolioPerformance,
  slug: string,
  top: number | 'all'
): HoldingsImpactResponse {
  const m = model(perf)
  const dates = m.points.map((p) => p.date)
  const b = dates.length - 1
  const periods: HoldingsImpactPeriod[] = []

  for (const w of periodWindows(dates)) {
    const v0 = m.points[w.a]!.portfolioValue
    const v1 = m.points[b]!.portfolioValue
    const sums = new Map<string, number>()
    const growth = new Map<string, number>()
    for (let t = w.a + 1; t <= b; t++) {
      const vPrev = m.points[t - 1]!.portfolioValue
      for (const [id, v] of m.pnl[t]!) {
        sums.set(id, (sums.get(id) ?? 0) + v)
        // Own return: the day's profit over the position's value the day before.
        const mvPrev = (m.weight[t - 1]!.get(id) ?? 0) * vPrev
        if (mvPrev > 0) growth.set(id, (growth.get(id) ?? 1) * (1 + v / mvPrev))
      }
    }
    const items: HoldingsImpactItem[] = []
    for (const id of m.ids) {
      let days = 0
      let wsum = 0
      for (let t = w.a; t <= b; t++) {
        const wk = m.weight[t]!.get(id) ?? 0
        wsum += wk
        if (wk) days++
      }
      if (!days) continue
      items.push({
        ticker: m.tickerOf.get(id)!,
        figi: id === CASH_ID ? '' : id,
        contribution: (sums.get(id) ?? 0) / v0,
        holdingReturn: (growth.get(id) ?? 1) - 1,
        avgWeight: wsum / (b - w.a + 1),
        holdingDays: days
      })
    }
    items.sort((x, y) => Math.abs(y.contribution) - Math.abs(x.contribution))
    const cumulativeReturn = v1 / v0 - 1
    const limit = top === 'all' ? items.length : Math.min(50, Math.max(1, top))
    const named = items.slice(0, limit).map((it) => ({
      ...it,
      contribution: round6(it.contribution),
      holdingReturn: round6(it.holdingReturn ?? 0),
      avgWeight: round6(it.avgWeight)
    }))
    const namedSum = named.reduce((s, it) => s + it.contribution, 0)
    const years =
      (new Date(dates[b]!).getTime() - new Date(dates[w.a]!).getTime()) / 86_400_000 / 365.25
    periods.push({
      period: w.id,
      label: w.label,
      startDate: dates[w.a]!,
      endDate: dates[b]!,
      years: round6(years),
      cumulativeReturn: round6(cumulativeReturn),
      annualizedReturn: round6(years > 0 ? (1 + cumulativeReturn) ** (1 / years) - 1 : 0),
      items: named,
      rest: {
        count: items.length - named.length,
        contribution: round6(round6(cumulativeReturn) - namedSum)
      }
    })
  }
  return { portfolioSlug: slug, asOf: dates[b]!, currency: 'USD', periods }
}

export function securitiesResponse(
  perf: PortfolioPerformance,
  slug: string
): PortfolioSecuritiesResponse {
  const m = model(perf)
  const dates = m.points.map((p) => p.date)
  const securities: PortfolioSecurity[] = []
  for (const id of m.ids) {
    let days = 0
    let wsum = 0
    let first: string | null = null
    let last: string | null = null
    for (let t = 0; t < m.weight.length; t++) {
      const wk = m.weight[t]!.get(id)
      if (!wk) continue
      days++
      wsum += wk
      first ??= dates[t]!
      last = dates[t]!
    }
    if (!days) continue
    securities.push({
      id,
      ticker: m.tickerOf.get(id)!,
      figi: id === CASH_ID ? null : id,
      holdingDays: days,
      avgWeightHeld: round6(wsum / days),
      firstHeld: first!,
      lastHeld: last!
    })
  }
  securities.sort(
    (x, y) =>
      y.holdingDays - x.holdingDays ||
      y.avgWeightHeld - x.avgWeightHeld ||
      x.ticker.localeCompare(y.ticker)
  )
  return { portfolioSlug: slug, asOf: dates[dates.length - 1]!, securities }
}
