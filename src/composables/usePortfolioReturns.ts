// src/composables/usePortfolioReturns.ts
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { PortfolioPerformance } from '@/api/endpoints/portfolios'
import {
  toMonthly,
  toAnnual,
  rollingReturns,
  rollingExcess,
  linearRegression,
  returnStats,
  toDrawdownSeries,
  withSelectedIndex,
  type SelectionMeasure,
  type AnnualReturn,
  type DrawdownPoint,
  type MonthlyReturn,
  type Regression,
  type ReturnStats,
  type RollingExcessPoint,
  type RollingPoint,
  type ScatterPoint
} from '@/util/returns'

export interface PortfolioReturnsDerived {
  monthly: MonthlyReturn[]
  annual: AnnualReturn[]
  rolling: {
    oneYear: RollingPoint[]
    threeYear: RollingPoint[]
    fiveYear: RollingPoint[]
    excess12M: RollingExcessPoint[]
    excess36M: RollingExcessPoint[]
    excess60M: RollingExcessPoint[]
  }
  scatter: ScatterPoint[]
  regression: Regression
  stats: ReturnStats
  drawdowns: DrawdownPoint[]
}

export function usePortfolioReturns(
  measurements: Ref<PortfolioPerformance | undefined>,
  measure: Ref<SelectionMeasure> = ref('return')
): ComputedRef<PortfolioReturnsDerived | null> {
  return computed<PortfolioReturnsDerived | null>(() => {
    const m = measurements.value
    if (!m || !m.points || m.points.length === 0) return null
    const raw = m.points.map((p) => ({
      date: p.date,
      portfolioValue: p.portfolioValue,
      benchmarkValue: p.benchmarkValue,
      selectedValue: p.selectedValue ?? null,
      selectedMarketValue: p.selectedMarketValue ?? null
    }))
    const days = measure.value === 'return' ? withSelectedIndex(raw) : raw
    const monthly = toMonthly(days)
    const annual = toAnnual(days)
    const scatter: ScatterPoint[] = monthly.map((mr) => ({ x: mr.benchmark, y: mr.portfolio }))
    return {
      monthly,
      annual,
      rolling: {
        oneYear: rollingReturns(days, 12),
        threeYear: rollingReturns(days, 36),
        fiveYear: rollingReturns(days, 60),
        excess12M: rollingExcess(monthly, 12),
        excess36M: rollingExcess(monthly, 36),
        excess60M: rollingExcess(monthly, 60)
      },
      scatter,
      regression: linearRegression(scatter),
      stats: returnStats(monthly, annual),
      drawdowns: toDrawdownSeries(days)
    }
  })
}
