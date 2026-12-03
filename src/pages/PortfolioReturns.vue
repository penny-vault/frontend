<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Dialog from 'primevue/dialog'
import Skeleton from 'primevue/skeleton'
import KpiCard from '@/components/ui/KpiCard.vue'
import Panel from '@/components/ui/Panel.vue'
import StatusDot from '@/components/ui/StatusDot.vue'
import AnimatedBar from '@/components/ui/AnimatedBar.vue'
import ReturnHeatmap from '@/components/charts/ReturnHeatmap.vue'
import DrawdownCompareChart from '@/components/charts/DrawdownCompareChart.vue'
import RollingReturnsChart from '@/components/charts/RollingReturnsChart.vue'
import AnnualReturnsList from '@/components/portfolio/AnnualReturnsList.vue'
import DrawdownDetailDialog from '@/components/portfolio/DrawdownDetailDialog.vue'
import AnnualReturnDetailDialog from '@/components/portfolio/AnnualReturnDetailDialog.vue'
import SecurityFilter from '@/components/portfolio/SecurityFilter.vue'
import ContributionBySecurity from '@/components/portfolio/ContributionBySecurity.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import type { DrawdownRange } from '@/util/chart'
import { formatSignedPercent, formatPercent, formatDate } from '@/util/format'
import { useMounted } from '@/util/motion'
import { usePortfolio } from '@/composables/usePortfolio'
import { usePortfolioMeasurements } from '@/composables/usePortfolioMeasurements'
import { usePortfolioReturns } from '@/composables/usePortfolioReturns'
import { usePortfolioSummary } from '@/composables/usePortfolioSummary'
import { usePortfolioDrawdowns } from '@/composables/usePortfolioDrawdowns'
import { usePortfolioSecurities } from '@/composables/usePortfolioSecurities'
import { usePortfolioHoldingsImpact } from '@/composables/usePortfolioHoldingsImpact'
import type { GetPerformanceParams } from '@/api/endpoints/portfolios'
import { withSelectedIndex, type AnnualReturn, type SelectionMeasure } from '@/util/returns'
import { securityLabel } from '@/util/securities'

const route = useRoute()
const router = useRouter()
const portfolioId = computed(() => {
  const id = route.params.id
  return typeof id === 'string' ? id : null
})

const { data: securitiesData } = usePortfolioSecurities(portfolioId)
const { data: impactData } = usePortfolioHoldingsImpact(portfolioId, { top: 'all' })
const securityList = computed(() => securitiesData.value?.securities ?? [])

// The security filter lives in the URL (?securities=id,id) so it survives a
// refresh and can be shared. Empty means every security.
const selectedSecurities = computed<string[]>(() => {
  const raw = route.query.securities
  const str = Array.isArray(raw) ? raw.join(',') : (raw ?? '')
  const ids = [...new Set(str.split(',').filter(Boolean))]
  const list = securityList.value
  if (list.length === 0) return ids
  // Keep the server's order and drop ids this portfolio never held.
  const wanted = new Set(ids)
  const known = list.filter((s) => wanted.has(s.id)).map((s) => s.id)
  return known.length === list.length ? [] : known
})
const isFiltered = computed(() => selectedSecurities.value.length > 0)

function setSecurities(ids: string[]): void {
  const query = { ...route.query }
  if (ids.length) query.securities = ids.join(',')
  else delete query.securities
  router.replace({ query })
}

function toggleSecurity(id: string): void {
  const cur = selectedSecurities.value
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
  const order = new Map(securityList.value.map((s, i) => [s.id, i]))
  next.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
  setSecurities(next.length === securityList.value.length ? [] : next)
}

// Normalize the URL once the list is known (unknown ids, or every id).
watch(
  [selectedSecurities, securityList],
  ([ids, list]) => {
    if (list.length === 0) return
    const current = typeof route.query.securities === 'string' ? route.query.securities : ''
    if (current !== ids.join(',')) setSecurities(ids)
  },
  { immediate: true }
)

const selectedLabels = computed(() => {
  const byId = new Map(securityList.value.map((s) => [s.id, s]))
  return selectedSecurities.value
    .map((id) => byId.get(id))
    .filter((s) => !!s)
    .map((s) => securityLabel(s))
})

const seriesLabel = computed(() => (isFiltered.value ? 'Selected' : 'Portfolio'))

// Return (default): the selection's own return, as if held on its own.
// Contribution: its share of the portfolio's return. Kept in the URL
// (?view=contribution) alongside the filter.
const measure = computed<SelectionMeasure>(() =>
  route.query.view === 'contribution' ? 'contribution' : 'return'
)
const measureOptions = [
  { key: 'return', label: 'Return' },
  { key: 'contribution', label: 'Contribution' }
] as const
function setMeasure(m: string): void {
  const query = { ...route.query }
  if (m === 'contribution') query.view = 'contribution'
  else delete query.view
  router.replace({ query })
}

const filterNote = computed(() => {
  const labels = selectedLabels.value
  const list =
    labels.length <= 1
      ? (labels[0] ?? '')
      : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
  if (measure.value === 'contribution') {
    return `Showing how much ${list} contributed to the portfolio's return.`
  }
  return labels.length > 1
    ? `Showing the combined return of ${list}.`
    : `Showing the return of ${list}.`
})

const measurementsParams = computed<GetPerformanceParams>(() =>
  isFiltered.value ? { securities: selectedSecurities.value } : {}
)
const { data: portfolio } = usePortfolio(portfolioId)
const { data: summary } = usePortfolioSummary(portfolioId)
const {
  data: measurements,
  isLoading,
  isFetching,
  error
} = usePortfolioMeasurements(portfolioId, measurementsParams, { keepPreviousOnParamChange: true })
const derived = usePortfolioReturns(measurements, measure)
// The same points the page's figures come from, for the detail dialogs.
const viewPoints = computed(() => {
  const pts = measurements.value?.points ?? []
  return isFiltered.value && measure.value === 'return' ? withSelectedIndex(pts) : pts
})
const { data: drawdownsData, isFetching: drawdownsFetching } = usePortfolioDrawdowns(
  portfolioId,
  selectedSecurities,
  measure
)
const mounted = useMounted(60)

const historyStart = computed(() => measurements.value?.points[0]?.date ?? '')
const historyEnd = computed(() => securitiesData.value?.asOf ?? '')

// Replace the current-year row's portfolio return with the server's
// authoritative YTD value so this page agrees with the overview's YTD KPI.
// The benchmark and anything older come from the daily-series-derived
// calculation. Skipped while filtered: the summary YTD is whole-portfolio.
const annualReconciled = computed<AnnualReturn[]>(() => {
  const annual = derived.value?.annual ?? []
  const s = summary.value
  if (!s || annual.length === 0 || isFiltered.value) return annual
  const currentYear = new Date().getUTCFullYear()
  return annual.map((a) => {
    if (a.year !== currentYear) return a
    const portfolio = s.ytdReturn ?? a.portfolio
    return { ...a, portfolio, delta: portfolio - a.benchmark }
  })
})

const highlightedYear = ref<number | null>(null)
const heatmapHelpOpen = ref(false)
const ddHelpOpen = ref(false)
const heatmapLogScale = ref(false)
const drawdownDetailOpen = ref(false)
const selectedDrawdown = ref<DrawdownRange | null>(null)

function openDrawdownDetail(d: DrawdownRange): void {
  selectedDrawdown.value = d
  drawdownDetailOpen.value = true
}

const annualDetailOpen = ref(false)
const selectedAnnualYear = ref<number | null>(null)

const selectedAnnual = computed(() => {
  const year = selectedAnnualYear.value
  if (year == null) return null
  return annualReconciled.value.find((a) => a.year === year) ?? null
})

function openAnnualDetail(year: number): void {
  selectedAnnualYear.value = year
  annualDetailOpen.value = true
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function fmtMonth(year: number, month: number): string {
  return `${MONTHS[month - 1] ?? ''} ${year}`
}
</script>

<template>
  <main class="pr-main">
    <div v-if="securityList.length > 0 && historyEnd" class="pr-toolbar">
      <SecurityFilter
        :securities="securityList"
        :model-value="selectedSecurities"
        :history-start="historyStart || securityList[0]!.firstHeld"
        :history-end="historyEnd"
        :busy="isFetching || drawdownsFetching"
        @update:model-value="setSecurities"
      />
      <SegmentedControl
        :options="measureOptions"
        :model-value="measure"
        @update:model-value="setMeasure"
      />
      <p v-if="isFiltered" class="pr-filter-note">
        {{ filterNote }}
        <button type="button" class="pr-filter-clear" @click="setSecurities([])">
          Show all securities
        </button>
      </p>
    </div>

    <div v-if="isLoading" class="pr-loading">
      <Skeleton width="100%" height="92px" />
      <Skeleton width="100%" height="480px" />
    </div>
    <div v-else-if="error" class="error-banner" role="alert">
      Could not load returns. {{ (error as Error).message }}
    </div>

    <template v-else-if="derived">
      <section class="pr-kpis">
        <KpiCard label="% positive months">
          <div class="kpi-value small">{{ formatPercent(derived.stats.pctPositiveMonths) }}</div>
        </KpiCard>
        <KpiCard label="Longest positive streak">
          <div class="kpi-value small">
            {{ derived.stats.longestPositiveStreak }}
            <span class="muted">mo</span>
          </div>
        </KpiCard>
        <KpiCard label="Best year">
          <div class="kpi-value small up" v-if="derived.stats.bestYear">
            {{ formatSignedPercent(derived.stats.bestYear.return) }}
          </div>
          <div class="kpi-sub muted" v-if="derived.stats.bestYear">
            {{ derived.stats.bestYear.year }}
          </div>
        </KpiCard>
        <KpiCard label="Worst year">
          <div class="kpi-value small down" v-if="derived.stats.worstYear">
            {{ formatSignedPercent(derived.stats.worstYear.return) }}
          </div>
          <div class="kpi-sub muted" v-if="derived.stats.worstYear">
            {{ derived.stats.worstYear.year }}
          </div>
        </KpiCard>
        <KpiCard label="Best month">
          <div class="kpi-value small up" v-if="derived.stats.bestMonth">
            {{ formatSignedPercent(derived.stats.bestMonth.return) }}
          </div>
          <div class="kpi-sub muted" v-if="derived.stats.bestMonth">
            {{ fmtMonth(derived.stats.bestMonth.year, derived.stats.bestMonth.month) }}
          </div>
        </KpiCard>
        <KpiCard label="Worst month">
          <div class="kpi-value small down" v-if="derived.stats.worstMonth">
            {{ formatSignedPercent(derived.stats.worstMonth.return) }}
          </div>
          <div class="kpi-sub muted" v-if="derived.stats.worstMonth">
            {{ fmtMonth(derived.stats.worstMonth.year, derived.stats.worstMonth.month) }}
          </div>
        </KpiCard>
      </section>

      <div class="pr-grid">
        <div class="pr-left">
          <Panel class="heatmap-panel">
            <template #header>
              <div>
                <h2>Monthly returns</h2>
                <p class="panel-sub">
                  Year × month · {{ heatmapLogScale ? 'log' : 'diverging' }} scale
                </p>
              </div>
              <div class="header-actions">
                <button
                  type="button"
                  class="scale-btn"
                  :class="{ active: heatmapLogScale }"
                  :aria-pressed="heatmapLogScale"
                  @click="heatmapLogScale = !heatmapLogScale"
                >
                  Log scale
                </button>
                <button
                  type="button"
                  class="help-btn"
                  aria-label="How to read this chart"
                  @click="heatmapHelpOpen = true"
                >
                  <span class="help-icon">ⓘ</span>
                  How to read this
                </button>
              </div>
            </template>
            <ReturnHeatmap
              :monthly="derived.monthly"
              :highlighted-year="highlightedYear"
              :log-scale="heatmapLogScale"
              @year-hover="(y) => (highlightedYear = y)"
            />
          </Panel>

          <Panel class="rolling-panel">
            <template #header>
              <div>
                <h2>Rolling returns</h2>
                <p class="panel-sub">
                  <template v-if="isFiltered && measure === 'contribution'">
                    Contribution of the selected securities over trailing 1-, 3-, and 5-year windows
                  </template>
                  <template v-else-if="isFiltered">
                    Annualized return of the selected securities across 1-, 3-, and 5-year trailing
                    windows
                  </template>
                  <template v-else>
                    Annualized portfolio return across 1-, 3-, and 5-year trailing windows
                  </template>
                </p>
              </div>
            </template>
            <RollingReturnsChart
              :one-year="derived.rolling.oneYear"
              :three-year="derived.rolling.threeYear"
              :five-year="derived.rolling.fiveYear"
              :benchmark-label="portfolio?.benchmark ?? 'Benchmark'"
            />
          </Panel>

          <Panel class="dd-panel">
            <template #header>
              <div>
                <h2>Drawdown comparison</h2>
                <p class="panel-sub">
                  {{ seriesLabel }} drawdown minus
                  {{ portfolio?.benchmark ?? 'benchmark' }} drawdown · above zero = held up better
                </p>
              </div>
              <button
                type="button"
                class="help-btn"
                aria-label="How to read this chart"
                @click="ddHelpOpen = true"
              >
                <span class="help-icon">ⓘ</span>
                How to read this
              </button>
            </template>
            <DrawdownCompareChart
              :drawdowns="derived.drawdowns"
              :benchmark-label="portfolio?.benchmark ?? 'Benchmark'"
              :filtered="isFiltered"
            />
          </Panel>
        </div>
        <div class="pr-right">
          <Panel
            title="Annual returns"
            :subtitle="`${seriesLabel} vs. benchmark · click for details`"
          >
            <AnnualReturnsList
              :annual="annualReconciled"
              :highlighted-year="highlightedYear"
              @year-hover="(y) => (highlightedYear = y)"
              @year-select="openAnnualDetail"
            />
          </Panel>

          <Panel
            v-if="impactData && impactData.periods.length > 0"
            :title="measure === 'contribution' ? 'Contribution by security' : 'Return by security'"
            subtitle="Click a security to filter"
          >
            <ContributionBySecurity
              :impact="impactData"
              :measure="measure"
              :selected="selectedSecurities"
              @toggle="toggleSecurity"
            />
          </Panel>

          <Panel title="Deepest drawdowns" subtitle="Peak to trough events · click for details">
            <ul v-if="(drawdownsData ?? []).length > 0" class="dd-list">
              <li
                v-for="(d, i) in (drawdownsData ?? []).slice(0, 10)"
                :key="`${d.start}-${d.trough}`"
                :style="{ '--i': i }"
                class="dd-row"
                role="button"
                tabindex="0"
                :aria-label="`View details for ${formatPercent(d.depth)} drawdown starting ${formatDate(d.start, { month: 'short', day: 'numeric', year: 'numeric' })}`"
                @click="openDrawdownDetail(d)"
                @keydown.enter.prevent="openDrawdownDetail(d)"
                @keydown.space.prevent="openDrawdownDetail(d)"
              >
                <span class="dd-rank">{{ String(i + 1).padStart(2, '0') }}</span>
                <span class="dd-dot" />
                <div class="dd-body">
                  <div class="dd-top">
                    <span class="dd-depth num">{{ formatPercent(d.depth) }}</span>
                    <span class="dd-status" :class="d.recovery ? 'ok' : 'warn'">
                      <StatusDot :tone="d.recovery ? 'ok' : 'warn'" :pulse="!d.recovery" />
                      {{ d.recovery ? 'Recovered' : 'Active' }}
                    </span>
                  </div>
                  <div class="dd-meta">
                    {{ formatDate(d.start, { month: 'short', day: 'numeric', year: 'numeric' }) }}
                    <span class="arr">→</span>
                    {{
                      d.recovery
                        ? formatDate(d.recovery, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          })
                        : 'ongoing'
                    }}
                  </div>
                  <AnimatedBar
                    :value="Math.min(1, Math.abs(d.depth) / 0.35)"
                    :gradient="'var(--grad-gain-to-warn)'"
                    :delay="120 + i * 80"
                    :animate="mounted"
                    style="margin-top: 8px"
                  />
                </div>
              </li>
            </ul>
            <div v-else class="dd-empty">
              {{
                !isFiltered
                  ? 'No drawdowns recorded.'
                  : measure === 'contribution'
                    ? 'The selected securities never lost 5% or more of the portfolio’s value.'
                    : 'The selected securities never fell 5% or more.'
              }}
            </div>
          </Panel>
        </div>
      </div>

      <Dialog
        v-model:visible="heatmapHelpOpen"
        modal
        header="How to read the monthly returns heatmap"
        :style="{ width: '520px' }"
        :closable="true"
      >
        <ul class="help-body">
          <li>
            <strong>Each cell is one month's return.</strong> Rows are months Jan–Dec, columns are
            years left to right.
          </li>
          <li>
            <strong>Green = positive, red = negative.</strong> The color always matches the sign, so
            a bad month stays clearly red no matter its magnitude.
          </li>
          <li>
            <strong>Color intensity scales with magnitude.</strong> A big gain is vibrant green; a
            small gain is faint green. Near-zero months are faintly tinted (not invisible) so the
            grid always reads as a full checkerboard.
          </li>
          <li>
            <strong>Hover any cell</strong> for the exact month, year, and percentage. Hover a row
            in the Annual returns rail to highlight that year's column.
          </li>
        </ul>
      </Dialog>

      <DrawdownDetailDialog
        v-model:visible="drawdownDetailOpen"
        :drawdown="selectedDrawdown"
        :points="viewPoints"
        :benchmark-label="portfolio?.benchmark ?? 'Benchmark'"
        :filtered="isFiltered"
        :measure="measure"
      />

      <AnnualReturnDetailDialog
        v-model:visible="annualDetailOpen"
        :annual="selectedAnnual"
        :points="viewPoints"
        :monthly="derived?.monthly ?? []"
        :benchmark-label="portfolio?.benchmark ?? 'Benchmark'"
        :filtered="isFiltered"
        :measure="measure"
      />

      <Dialog
        v-model:visible="ddHelpOpen"
        modal
        header="How to read the drawdown comparison"
        :style="{ width: '520px' }"
        :closable="true"
      >
        <ul class="help-body">
          <li>
            <strong>Drawdown</strong> is how far a series sits below its running peak. Always zero
            or negative. A −20% drawdown means the portfolio is 20% below its highest value to date.
          </li>
          <li>
            This chart plots the <strong>delta</strong>: portfolio drawdown minus
            {{ portfolio?.benchmark ?? 'benchmark' }} drawdown, evaluated at every date.
          </li>
          <li>
            <strong>Above zero (green fill) = portfolio held up better</strong> — it was either
            drawn down less than the benchmark, or it was at a peak while the benchmark was falling.
          </li>
          <li>
            <strong>Below zero (red fill) = portfolio fell harder</strong> than the benchmark at
            that moment. Big red stretches are exactly the episodes where holding the index would
            have hurt you less.
          </li>
        </ul>
      </Dialog>
    </template>
  </main>
</template>

<style scoped>
.pr-main {
  padding: 8px 0 40px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.pr-toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.pr-filter-note {
  margin: 0;
  flex: 1;
  min-width: 240px;
  font-size: 12.5px;
  color: var(--text-3);
  line-height: 1.5;
}
.pr-filter-clear {
  appearance: none;
  background: transparent;
  border: none;
  padding: 0;
  margin-left: 6px;
  color: var(--primary);
  font: inherit;
  cursor: pointer;
}
.pr-filter-clear:hover {
  text-decoration: underline;
}
.pr-filter-clear:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.pr-loading {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pr-kpis {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 1px;
  background: var(--border);
  border: 1px solid var(--border);
  border-radius: 2px;
}
.pr-grid {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 16px;
}
.pr-left {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pr-right {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.kpi-value {
  font-size: 22px;
  font-weight: 400;
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.kpi-value.small {
  font-size: 20px;
}
.kpi-value.up {
  color: var(--gain);
}
.kpi-value.down {
  color: var(--loss);
}
.kpi-value .muted {
  color: var(--text-3);
  font-size: 12px;
  margin-left: 4px;
}
.kpi-sub {
  font-size: 12px;
}
.kpi-sub.muted {
  color: var(--text-3);
}

.heatmap-panel :deep(header),
.dd-panel :deep(header) {
  align-items: center;
}
.header-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}
.scale-btn {
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-3);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  padding: 4px 10px;
  border-radius: 2px;
  cursor: pointer;
  transition:
    color 180ms ease,
    border-color 180ms ease,
    background 180ms ease;
}
.scale-btn:hover {
  color: var(--text-1);
  border-color: var(--text-3);
}
.scale-btn.active {
  color: var(--primary);
  border-color: var(--primary-border);
  background: var(--primary-soft-07);
}
.scale-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.help-btn {
  background: transparent;
  border: none;
  color: var(--text-3);
  font-size: 12px;
  padding: 2px 4px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: color 180ms ease;
}
.help-btn:hover {
  color: var(--text-1);
}
.help-icon {
  font-size: 12px;
  opacity: 0.75;
}
.help-body {
  margin: 0;
  padding: 0 0 0 20px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-2);
}
.help-body li + li {
  margin-top: 10px;
}
.help-body strong,
.help-body em {
  color: var(--text-1);
  font-style: normal;
  font-weight: 500;
}
.error-banner {
  margin: 16px 0;
  padding: 12px 16px;
  background: var(--loss-soft-15);
  border: 1px solid var(--loss);
  border-radius: 6px;
  font-size: 13px;
}

.dd-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
}
.dd-list li {
  display: grid;
  grid-template-columns: 28px 1px 1fr;
  gap: 12px;
  padding: 10px 8px;
  margin: 0 -8px;
  border-bottom: 1px solid var(--border);
  border-radius: 2px;
}
.dd-list li:last-child {
  border-bottom: none;
}
.dd-row {
  cursor: pointer;
  transition:
    background 180ms ease,
    border-color 180ms ease;
  outline: none;
}
.dd-row:hover {
  background: var(--primary-soft-04);
}
.dd-row:focus-visible {
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.dd-rank {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11.5px;
  color: var(--text-3);
  letter-spacing: 0.08em;
  padding-top: 2px;
}
.dd-dot {
  background: var(--border);
  width: 1px;
  height: 100%;
}
.dd-body {
  min-width: 0;
}
.dd-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.dd-depth {
  font-size: 14px;
  font-weight: 600;
  color: var(--loss);
  font-variant-numeric: tabular-nums;
}
.dd-status {
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.dd-status.ok {
  color: var(--gain);
}
.dd-status.warn {
  color: var(--secondary);
}
.dd-meta {
  font-size: 12px;
  color: var(--text-3);
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dd-meta .arr {
  color: var(--text-5);
  margin: 0 4px;
}
.dd-empty {
  font-size: 12.5px;
  color: var(--text-3);
  padding: 20px 4px;
  text-align: center;
}
@media (max-width: 1024px) {
  .pr-kpis {
    grid-template-columns: repeat(3, 1fr);
  }
  .pr-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 720px) {
  .pr-kpis {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
