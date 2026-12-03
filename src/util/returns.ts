// src/util/returns.ts

export interface DailyPoint {
  date: string // ISO yyyy-mm-dd
  portfolioValue: number
  benchmarkValue: number
  /**
   * Present when the Returns page is filtered to a subset of securities:
   * starting portfolio value plus the selected securities' cumulative
   * profit. Returns are then that profit over the portfolio's value at the
   * start of each period, so complementary selections add up exactly to the
   * portfolio's return.
   */
  selectedValue?: number | null
  /** Filtered: market value of the selected securities at the close. */
  selectedMarketValue?: number | null
  /**
   * Filtered, return view: growth index of the selected securities held as a
   * stand-alone investment (time-weighted). Set by withSelectedIndex; when
   * present, returns are measured on it instead of as a contribution.
   */
  selectedIndex?: number | null
}

/** What a filtered page measures: the selection's own return or its contribution. */
export type SelectionMeasure = 'return' | 'contribution'

/** The value whose change is being measured: selection index, selected profit, or the portfolio. */
export function nav(d: DailyPoint): number {
  return d.selectedIndex ?? d.selectedValue ?? d.portfolioValue
}

/**
 * Return from point a to point b.
 * - Unfiltered: the ordinary V(b)/V(a) - 1.
 * - Return view: the selection's own time-weighted return, I(b)/I(a) - 1.
 * - Contribution view: selected profit over the whole portfolio's value at a,
 *   so complementary selections add up to the portfolio's return.
 */
export function periodReturn(a: DailyPoint, b: DailyPoint): number {
  if (a.selectedIndex != null && b.selectedIndex != null) {
    return a.selectedIndex === 0 ? 0 : b.selectedIndex / a.selectedIndex - 1
  }
  if (a.portfolioValue === 0) return 0
  return (nav(b) - nav(a)) / a.portfolioValue
}

/** Filtered: dollar profit of the selection from a to b. */
export function selectedProfit(a: DailyPoint, b: DailyPoint): number | null {
  if (a.selectedValue == null || b.selectedValue == null) return null
  return b.selectedValue - a.selectedValue
}

/**
 * Adds the selection's growth index for the return view. Each day's return
 * is the selection's profit that day over its market value the day before,
 * compounded; days with nothing held leave the index flat. For one security
 * this is the same own return the by-security card shows.
 */
export function withSelectedIndex<T extends DailyPoint>(days: T[]): T[] {
  let index = 1
  return days.map((d, i) => {
    if (d.selectedValue == null) return d
    const prev = days[i - 1]
    if (prev && prev.selectedValue != null) {
      const mv = prev.selectedMarketValue ?? 0
      if (mv > 0) index *= 1 + (d.selectedValue - prev.selectedValue) / mv
    }
    return { ...d, selectedIndex: index }
  })
}

/**
 * For a filtered series, whether the selection was held at any point in
 * (a, b]. Selected profit only moves while a selected security is held, so
 * an unchanged value means it was not held. Unfiltered points add nothing.
 */
function heldFlag(a: DailyPoint, b: DailyPoint): { held?: boolean } {
  if (b.selectedValue == null) return {}
  return { held: b.selectedValue !== a.selectedValue }
}

export interface MonthlyReturn {
  year: number
  month: number // 1–12
  portfolio: number
  benchmark: number
  /** Set only when filtered: false if none of the selection was held. */
  held?: boolean
}

export interface AnnualReturn {
  year: number
  portfolio: number
  benchmark: number
  delta: number // portfolio − benchmark
  /** Set only when filtered: false if none of the selection was held. */
  held?: boolean
}

export interface RollingPoint {
  date: string
  portfolio: number
  benchmark: number
}

export interface RollingExcessPoint {
  date: string
  value: number
}

export interface ScatterPoint {
  x: number // benchmark monthly return
  y: number // portfolio monthly return
}

export interface DrawdownPoint {
  date: string
  // Drawdown from running peak, expressed as a non-positive decimal
  // (0 at peaks, -0.25 means 25% below the prior peak).
  portfolio: number
  benchmark: number
}

export interface Regression {
  beta: number
  alpha: number
  r2: number
}

export interface ReturnStats {
  pctPositiveMonths: number
  longestPositiveStreak: number
  bestYear: { year: number; return: number } | null
  worstYear: { year: number; return: number } | null
  bestMonth: { year: number; month: number; return: number } | null
  worstMonth: { year: number; month: number; return: number } | null
  trackingError: number
  informationRatio: number
  activeReturn: number
  // Fraction of months where portfolio return > benchmark return
  winRate: number
}

export function toMonthly(days: DailyPoint[]): MonthlyReturn[] {
  if (days.length < 2) return []
  // Inception baseline = first daily point, so the inception month gets a
  // return measured from inception value to end-of-month value.
  const inception = days[0]!
  // Group by (year, month) — keep the last point seen for each group.
  const eom = new Map<string, DailyPoint>()
  for (const d of days) {
    const key = d.date.slice(0, 7) // 'yyyy-mm'
    eom.set(key, d)
  }
  const keys = Array.from(eom.keys()).sort()
  const result: MonthlyReturn[] = []
  for (let i = 0; i < keys.length; i++) {
    const curr = eom.get(keys[i]!)!
    // For the inception month, only emit a return if the month-end value
    // actually came from a later day than the inception sample — otherwise
    // the "return" would just be 0 / 0 against itself.
    const prior = i === 0 ? inception : eom.get(keys[i - 1]!)!
    if (i === 0 && curr.date === inception.date) continue
    const [y, m] = keys[i]!.split('-').map(Number) as [number, number]
    result.push({
      year: y,
      month: m,
      portfolio: periodReturn(prior, curr),
      benchmark: curr.benchmarkValue / prior.benchmarkValue - 1,
      ...heldFlag(prior, curr)
    })
  }
  return result
}

// Compute annual returns directly from the daily series rather than chaining
// monthly returns. Each year's return is end-of-year value over the prior
// year-end (or inception value for the first year), which avoids both the
// inception-month gap and floating-point drift from monthly compounding.
export function toAnnual(days: DailyPoint[]): AnnualReturn[] {
  if (days.length < 2) return []
  const inception = days[0]!
  const lastByYear = new Map<number, DailyPoint>()
  for (const d of days) {
    const year = parseInt(d.date.slice(0, 4), 10)
    lastByYear.set(year, d)
  }
  const years = Array.from(lastByYear.keys()).sort((a, b) => a - b)
  const result: AnnualReturn[] = []
  let prior = inception
  for (let i = 0; i < years.length; i++) {
    const year = years[i]!
    const last = lastByYear.get(year)!
    // Skip a year that contains only the inception sample itself — there's
    // no measurable return yet.
    if (i === 0 && last.date === inception.date) continue
    const portfolio = periodReturn(prior, last)
    const benchmark = last.benchmarkValue / prior.benchmarkValue - 1
    result.push({
      year,
      portfolio,
      benchmark,
      delta: portfolio - benchmark,
      ...heldFlag(prior, last)
    })
    prior = last
  }
  return result
}

export function rollingCAGR(monthly: MonthlyReturn[], windowMonths: number): RollingPoint[] {
  if (monthly.length < windowMonths) return []
  const result: RollingPoint[] = []
  for (let i = windowMonths - 1; i < monthly.length; i++) {
    let p = 1
    let b = 1
    for (let j = i - windowMonths + 1; j <= i; j++) {
      p *= 1 + monthly[j]!.portfolio
      b *= 1 + monthly[j]!.benchmark
    }
    const end = monthly[i]!
    const yyyy = String(end.year).padStart(4, '0')
    const mm = String(end.month).padStart(2, '0')
    result.push({
      date: `${yyyy}-${mm}-01`,
      portfolio: p ** (12 / windowMonths) - 1,
      benchmark: b ** (12 / windowMonths) - 1
    })
  }
  return result
}

export function rollingExcess(
  monthly: MonthlyReturn[],
  windowMonths: number
): RollingExcessPoint[] {
  if (monthly.length < windowMonths) return []
  const result: RollingExcessPoint[] = []
  for (let i = windowMonths - 1; i < monthly.length; i++) {
    let p = 1
    let b = 1
    for (let j = i - windowMonths + 1; j <= i; j++) {
      p *= 1 + monthly[j]!.portfolio
      b *= 1 + monthly[j]!.benchmark
    }
    const end = monthly[i]!
    const yyyy = String(end.year).padStart(4, '0')
    const mm = String(end.month).padStart(2, '0')
    result.push({
      date: `${yyyy}-${mm}-01`,
      value: p ** (12 / windowMonths) - b ** (12 / windowMonths)
    })
  }
  return result
}

// Drawdown is the return from the running peak (of nav) to each day, so a
// filtered drawdown is the selected securities' loss from their high point
// as a share of the portfolio's value at that peak.
export function toDrawdownSeries(days: DailyPoint[]): DrawdownPoint[] {
  if (days.length === 0) return []
  let pPeak = days[0]!
  let bPeak = days[0]!.benchmarkValue
  const result: DrawdownPoint[] = []
  for (const d of days) {
    if (nav(d) > nav(pPeak)) pPeak = d
    if (d.benchmarkValue > bPeak) bPeak = d.benchmarkValue
    result.push({
      date: d.date,
      portfolio: periodReturn(pPeak, d),
      benchmark: bPeak === 0 ? 0 : d.benchmarkValue / bPeak - 1
    })
  }
  return result
}

// Month boundaries as (start, end) point pairs, matching toMonthly's rows.
function monthSpans(days: DailyPoint[]): { prior: DailyPoint; curr: DailyPoint; key: string }[] {
  if (days.length < 2) return []
  const inception = days[0]!
  const eom = new Map<string, DailyPoint>()
  for (const d of days) eom.set(d.date.slice(0, 7), d)
  const keys = Array.from(eom.keys()).sort()
  const out: { prior: DailyPoint; curr: DailyPoint; key: string }[] = []
  for (let i = 0; i < keys.length; i++) {
    const curr = eom.get(keys[i]!)!
    const prior = i === 0 ? inception : eom.get(keys[i - 1]!)!
    if (i === 0 && curr.date === inception.date) continue
    out.push({ prior, curr, key: keys[i]! })
  }
  return out
}

/**
 * Return over trailing windows ending at each month-end, measured directly
 * between the window's start and end points. Annualized (equal to
 * compounding the monthly returns), except in the contribution view, where it
 * stays cumulative: a share of the portfolio's return cannot be annualized
 * and still add up.
 */
export function rollingReturns(days: DailyPoint[], windowMonths: number): RollingPoint[] {
  const spans = monthSpans(days)
  if (spans.length < windowMonths) return []
  const years = windowMonths / 12
  const result: RollingPoint[] = []
  for (let i = windowMonths - 1; i < spans.length; i++) {
    const a = spans[i - windowMonths + 1]!.prior
    const b = spans[i]!.curr
    const cumulative = periodReturn(a, b)
    // Only a contribution stays cumulative; a return annualizes as usual.
    const filtered = b.selectedValue != null && b.selectedIndex == null
    const bench = b.benchmarkValue / a.benchmarkValue - 1
    result.push({
      date: `${spans[i]!.key}-01`,
      portfolio: filtered ? cumulative : (1 + cumulative) ** (1 / years) - 1,
      benchmark: filtered ? bench : (1 + bench) ** (1 / years) - 1
    })
  }
  return result
}

export function returnStats(monthly: MonthlyReturn[], annual: AnnualReturn[]): ReturnStats {
  if (monthly.length === 0) {
    return {
      pctPositiveMonths: 0,
      longestPositiveStreak: 0,
      bestYear: null,
      worstYear: null,
      bestMonth: null,
      worstMonth: null,
      trackingError: 0,
      informationRatio: 0,
      activeReturn: 0,
      winRate: 0
    }
  }

  // When filtered, months and years in which none of the selection was held
  // are left out: they would show as 0% and break streaks. A gap in holding
  // ends a streak.
  const heldMonths = monthly.filter((m) => m.held !== false)
  let positive = 0
  let currentStreak = 0
  let longestStreak = 0
  let bestMonth: MonthlyReturn | null = null
  let worstMonth: MonthlyReturn | null = null
  for (const m of monthly) {
    if (m.held === false) {
      currentStreak = 0
      continue
    }
    if (m.portfolio > 0) {
      positive++
      currentStreak++
      if (currentStreak > longestStreak) longestStreak = currentStreak
    } else {
      currentStreak = 0
    }
    if (!bestMonth || m.portfolio > bestMonth.portfolio) bestMonth = m
    if (!worstMonth || m.portfolio < worstMonth.portfolio) worstMonth = m
  }

  let bestYear: AnnualReturn | null = null
  let worstYear: AnnualReturn | null = null
  for (const a of annual) {
    if (a.held === false) continue
    if (!bestYear || a.portfolio > bestYear.portfolio) bestYear = a
    if (!worstYear || a.portfolio < worstYear.portfolio) worstYear = a
  }

  // Tracking error: annualized population stdev of monthly excess
  const excess = monthly.map((m) => m.portfolio - m.benchmark)
  const meanExcess = excess.reduce((s, v) => s + v, 0) / excess.length
  const variance =
    excess.reduce((s, v) => s + (v - meanExcess) * (v - meanExcess), 0) / excess.length
  const trackingError = Math.sqrt(variance) * Math.sqrt(12)

  // Win rate: fraction of months where portfolio beat benchmark
  const wins = excess.reduce((n, v) => (v > 0 ? n + 1 : n), 0)
  const winRate = wins / excess.length

  // Active return: annualized portfolio CAGR − annualized benchmark CAGR
  let pCum = 1
  let bCum = 1
  for (const m of monthly) {
    pCum *= 1 + m.portfolio
    bCum *= 1 + m.benchmark
  }
  const years = monthly.length / 12
  const pCAGR = pCum ** (1 / years) - 1
  const bCAGR = bCum ** (1 / years) - 1
  const activeReturn = pCAGR - bCAGR

  const informationRatio = trackingError === 0 ? 0 : activeReturn / trackingError

  return {
    pctPositiveMonths: heldMonths.length ? positive / heldMonths.length : 0,
    longestPositiveStreak: longestStreak,
    bestYear: bestYear ? { year: bestYear.year, return: bestYear.portfolio } : null,
    worstYear: worstYear ? { year: worstYear.year, return: worstYear.portfolio } : null,
    bestMonth: bestMonth
      ? { year: bestMonth.year, month: bestMonth.month, return: bestMonth.portfolio }
      : null,
    worstMonth: worstMonth
      ? { year: worstMonth.year, month: worstMonth.month, return: worstMonth.portfolio }
      : null,
    trackingError,
    informationRatio,
    activeReturn,
    winRate
  }
}

export function linearRegression(pairs: ScatterPoint[]): Regression {
  const n = pairs.length
  if (n < 2) return { beta: 0, alpha: 0, r2: 0 }
  let sumX = 0
  let sumY = 0
  for (const p of pairs) {
    sumX += p.x
    sumY += p.y
  }
  const meanX = sumX / n
  const meanY = sumY / n
  let covXY = 0
  let varX = 0
  let varY = 0
  for (const p of pairs) {
    const dx = p.x - meanX
    const dy = p.y - meanY
    covXY += dx * dy
    varX += dx * dx
    varY += dy * dy
  }
  if (varX === 0) return { beta: 0, alpha: meanY, r2: 0 }
  const beta = covXY / varX
  const alpha = meanY - beta * meanX
  const r2 = varY === 0 ? 0 : (covXY * covXY) / (varX * varY)
  return { beta, alpha, r2 }
}
