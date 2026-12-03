import { describe, it, expect } from 'vitest'
import {
  periodReturn,
  rollingCAGR,
  returnStats,
  rollingReturns,
  toAnnual,
  toDrawdownSeries,
  toMonthly,
  withSelectedIndex,
  type DailyPoint
} from '@/util/returns'
import { performanceFixture } from '@/mocks/fixtures'
import {
  CASH_ID,
  filteredPerformance,
  holdingsImpact,
  securitiesResponse
} from '@/mocks/securityContribution'

const dp = (date: string, v: number, sel?: number): DailyPoint => ({
  date,
  portfolioValue: v,
  benchmarkValue: 100,
  ...(sel === undefined ? {} : { selectedValue: sel })
})

describe('periodReturn: share of the portfolio', () => {
  // $10 of AAPL returning 19.09% and $90 of MSFT returning 5% in a $100
  // portfolio: AAPL contributes 1.909%, MSFT 4.5%, together the portfolio's
  // 6.409%.
  const start = 100
  const aaplProfit = 10 * 0.1909
  const msftProfit = 90 * 0.05
  const end = start + aaplProfit + msftProfit

  it('reports each holding as its profit over the starting portfolio value', () => {
    const aapl = periodReturn(dp('2024-12-31', start, start), dp('2025-12-31', end, start + aaplProfit))
    const msft = periodReturn(dp('2024-12-31', start, start), dp('2025-12-31', end, start + msftProfit))
    expect(aapl).toBeCloseTo(0.01909, 10)
    expect(msft).toBeCloseTo(0.045, 10)
  })

  it('adds up to the portfolio return', () => {
    const whole = periodReturn(dp('2024-12-31', start), dp('2025-12-31', end))
    expect(whole).toBeCloseTo(0.06409, 10)
    expect(0.01909 + 0.045).toBeCloseTo(whole, 10)
  })
})

describe('mock securities model (mirrors pv-api)', () => {
  const perf = performanceFixture
  const list = securitiesResponse(perf, 'x').securities
  const impact = holdingsImpact(perf, 'x', 'all')
  const ids = list.map((s) => s.id)
  const idOf = (it: { figi?: string | null; ticker: string }) =>
    it.figi ? it.figi : it.ticker === CASH_ID ? CASH_ID : it.ticker

  const days = (points: typeof perf.points): DailyPoint[] =>
    points.map((p) => ({
      date: p.date,
      portfolioValue: p.portfolioValue,
      benchmarkValue: p.benchmarkValue,
      selectedValue: p.selectedValue ?? null,
      selectedMarketValue: p.selectedMarketValue ?? null
    }))

  it('return view: each security shows its own return, the same in the card and the filtered view', () => {
    for (const period of impact.periods) {
      for (const it of period.items) {
        const filtered = withSelectedIndex(days(filteredPerformance(perf, [idOf(it)]).points))
        const a = filtered.find((p) => p.date === period.startDate)!
        const b = filtered.find((p) => p.date === period.endDate)!
        expect(periodReturn(a, b)).toBeCloseTo(it.holdingReturn!, 5)
      }
    }
    const ytd = impact.periods.find((p) => p.period === 'ytd')!
    const year = parseInt(ytd.endDate.slice(0, 4), 10)
    for (const it of ytd.items) {
      const annual = toAnnual(withSelectedIndex(days(filteredPerformance(perf, [idOf(it)]).points)))
      expect(annual.find((r) => r.year === year)!.portfolio).toBeCloseTo(it.holdingReturn!, 5)
    }
  })

  it('selecting every security reproduces the portfolio exactly', () => {
    const all = filteredPerformance(perf, ids)
    for (const p of all.points) {
      expect(p.selectedValue!).toBeCloseTo(p.portfolioValue, 6)
    }
  })

  it('holdings-impact contributions add up to the period return', () => {
    for (const period of impact.periods) {
      const sum = period.items.reduce((s, it) => s + it.contribution, 0) + period.rest.contribution
      expect(sum).toBeCloseTo(period.cumulativeReturn, 9)
    }
  })

  it('each security reports the same number in the card and in the filtered view', () => {
    for (const period of impact.periods) {
      for (const it of period.items) {
        const filtered = days(filteredPerformance(perf, [idOf(it)]).points)
        const a = filtered.find((p) => p.date === period.startDate)!
        const b = filtered.find((p) => p.date === period.endDate)!
        expect(periodReturn(a, b)).toBeCloseTo(it.contribution, 5)
      }
    }
  })

  it('YTD contribution equals the current-year annual row when filtered to that security', () => {
    const ytd = impact.periods.find((p) => p.period === 'ytd')!
    const year = parseInt(ytd.endDate.slice(0, 4), 10)
    for (const it of ytd.items) {
      const annual = toAnnual(days(filteredPerformance(perf, [idOf(it)]).points))
      const row = annual.find((a) => a.year === year)!
      expect(row.portfolio).toBeCloseTo(it.contribution, 5)
    }
  })

  it('complementary selections add up month by month and year by year', () => {
    const half = ids.filter((_, i) => i % 2 === 0)
    const rest = ids.filter((_, i) => i % 2 === 1)
    const whole = days(perf.points)
    const a = days(filteredPerformance(perf, half).points)
    const b = days(filteredPerformance(perf, rest).points)
    const [mw, ma, mb] = [toMonthly(whole), toMonthly(a), toMonthly(b)]
    mw.forEach((m, i) => expect(ma[i]!.portfolio + mb[i]!.portfolio).toBeCloseTo(m.portfolio, 9))
    const [yw, ya, yb] = [toAnnual(whole), toAnnual(a), toAnnual(b)]
    yw.forEach((y, i) => expect(ya[i]!.portfolio + yb[i]!.portfolio).toBeCloseTo(y.portfolio, 9))
  })
})

describe('rollingReturns', () => {
  it('matches compounded monthly returns when unfiltered', () => {
    const whole: DailyPoint[] = performanceFixture.points.map((p) => ({
      date: p.date,
      portfolioValue: p.portfolioValue,
      benchmarkValue: p.benchmarkValue
    }))
    const viaMonthly = rollingCAGR(toMonthly(whole), 36)
    const direct = rollingReturns(whole, 36)
    expect(direct.length).toBe(viaMonthly.length)
    direct.forEach((r, i) => {
      expect(r.date).toBe(viaMonthly[i]!.date)
      expect(r.portfolio).toBeCloseTo(viaMonthly[i]!.portfolio, 9)
    })
  })

  it('stays cumulative when filtered', () => {
    const pts = [
      dp('2024-01-31', 100, 100),
      ...Array.from({ length: 12 }, (_, i) =>
        dp(`2024-${String(i + 2).padStart(2, '0')}-28`.replace('2024-13', '2025-01'), 110, 102)
      )
    ]
    const r = rollingReturns(pts, 12)
    expect(r[r.length - 1]!.portfolio).toBeCloseTo(0.02, 10)
  })
})

describe('toDrawdownSeries filtered', () => {
  it('measures the loss from the selection peak over the portfolio value at that peak', () => {
    const series = toDrawdownSeries([
      dp('2024-01-01', 100, 100),
      dp('2024-01-02', 200, 110), // selection peak; portfolio worth 200
      dp('2024-01-03', 180, 90)
    ])
    expect(series[2]!.portfolio).toBeCloseTo(-20 / 200, 10)
  })
})

describe('withSelectedIndex', () => {
  it('shows a $10 holding that grows to $11.50 as +15%, whatever the portfolio size', () => {
    const pts = withSelectedIndex([
      { ...dp('2024-12-31', 100, 100), selectedMarketValue: 10 },
      { ...dp('2025-12-31', 106.5, 101.5), selectedMarketValue: 11.5 }
    ])
    expect(periodReturn(pts[0]!, pts[1]!)).toBeCloseTo(0.15, 10)
  })
})

describe('returnStats filtered', () => {
  it('leaves out months the selection was not held and lets them end a streak', () => {
    // Held Jan-Feb (up), not held Mar-Apr, held May (up), Jun (down).
    const days = [
      dp('2024-12-31', 100, 100),
      dp('2025-01-31', 101, 101),
      dp('2025-02-28', 102, 102),
      dp('2025-03-31', 103, 102),
      dp('2025-04-30', 104, 102),
      dp('2025-05-31', 105, 103),
      dp('2025-06-30', 104, 101)
    ]
    const monthly = toMonthly(days)
    expect(monthly.map((m) => m.held)).toEqual([true, true, false, false, true, true])
    const stats = returnStats(monthly, toAnnual(days))
    expect(stats.longestPositiveStreak).toBe(2)
    expect(stats.pctPositiveMonths).toBeCloseTo(3 / 4, 10)
    expect(stats.worstMonth!.month).toBe(6)
  })

  it('marks nothing when unfiltered', () => {
    const monthly = toMonthly([dp('2024-12-31', 100), dp('2025-01-31', 100)])
    expect(monthly[0]!.held).toBeUndefined()
  })
})
