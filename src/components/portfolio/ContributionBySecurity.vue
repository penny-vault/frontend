<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import type {
  HoldingsImpactItem,
  HoldingsImpactPeriodKey,
  HoldingsImpactResponse
} from '@/api/endpoints/portfolios'
import { formatDate, formatSignedPercent } from '@/util/format'
import { CASH_SECURITY_ID, securityLabel } from '@/util/securities'
import type { SelectionMeasure } from '@/util/returns'

const props = defineProps<{
  impact: HoldingsImpactResponse
  /** Ids in the page's security filter; highlighted here. */
  selected: string[]
  /** Which figure leads (bar, colour, sort): own return or contribution. */
  measure: SelectionMeasure
}>()

const emit = defineEmits<{
  toggle: [id: string]
}>()

const TOP_COUNT = 8
const RETURN_TITLE = "The security's own return while it was held during the period."
const CONTRIBUTION_TITLE =
  "Profit from this security as a share of the portfolio's value at the start of the period. These add up to the portfolio's return."

const SHORT_LABEL: Record<HoldingsImpactPeriodKey, string> = {
  inception: 'Max',
  '5y': '5Y',
  '3y': '3Y',
  '1y': '1Y',
  ytd: 'YTD'
}

const periodOptions = computed(() =>
  props.impact.periods.map((p) => ({ key: p.period, label: SHORT_LABEL[p.period] }))
)

const periodKey = ref<HoldingsImpactPeriodKey>('inception')
const expanded = ref(false)

watch(
  () => props.impact.periods,
  (periods) => {
    if (!periods.some((p) => p.period === periodKey.value)) {
      periodKey.value = periods[0]?.period ?? 'inception'
    }
  },
  { immediate: true }
)
watch(periodKey, () => (expanded.value = false))

const period = computed(
  () => props.impact.periods.find((p) => p.period === periodKey.value) ?? null
)

/** Filter id for a holdings-impact item: its FIGI, or $CASH for cash. */
function itemId(it: HoldingsImpactItem): string {
  if (it.figi) return it.figi
  return it.ticker === CASH_SECURITY_ID ? CASH_SECURITY_ID : it.ticker
}

interface Row {
  id: string
  label: string
  /** The leading figure for the current measure. */
  primary: number | null
  /** The other figure, shown muted. */
  secondary: number | null
}

const isReturn = computed(() => props.measure === 'return')

const rows = computed<Row[]>(() => {
  const out = (period.value?.items ?? []).map((it) => {
    const id = itemId(it)
    const own = it.holdingReturn ?? null
    return {
      id,
      label: securityLabel({ id, ticker: it.ticker }),
      primary: isReturn.value ? own : it.contribution,
      secondary: isReturn.value ? it.contribution : own
    }
  })
  // Contribution keeps the server's order (largest impact first); returns
  // read best to worst.
  if (isReturn.value) out.sort((a, b) => (b.primary ?? -Infinity) - (a.primary ?? -Infinity))
  return out
})

const selectedSet = computed(() => new Set(props.selected))

const visibleRows = computed(() => {
  if (expanded.value) return rows.value
  return rows.value.filter((r, i) => i < TOP_COUNT || selectedSet.value.has(r.id))
})

const hiddenCount = computed(() => rows.value.length - visibleRows.value.length)

const scale = computed(() => Math.max(1e-9, ...rows.value.map((r) => Math.abs(r.primary ?? 0))))

function barStyle(v: number | null) {
  if (v == null) return { width: '0' }
  const w = (Math.abs(v) / scale.value) * 50
  return v >= 0 ? { left: '50%', width: `${w}%` } : { left: `${50 - w}%`, width: `${w}%` }
}

const windowText = computed(() => {
  const p = period.value
  if (!p) return ''
  const opts = { month: 'short', day: 'numeric', year: 'numeric' } as const
  return `${formatDate(p.startDate, opts)} to ${formatDate(p.endDate, opts)}`
})

function tone(v: number | null): string {
  if (v == null) return ''
  return v >= 0 ? 'up' : 'down'
}
</script>

<template>
  <div class="cbs">
    <div class="cbs-controls">
      <SegmentedControl
        :options="periodOptions"
        :model-value="periodKey"
        @update:model-value="(k) => (periodKey = k as HoldingsImpactPeriodKey)"
      />
      <span class="cbs-window">{{ windowText }}</span>
    </div>

    <div class="cbs-head" aria-hidden="true">
      <span />
      <span />
      <span :title="isReturn ? RETURN_TITLE : CONTRIBUTION_TITLE">
        {{ isReturn ? 'Return' : 'Contribution' }}
      </span>
      <span :title="isReturn ? CONTRIBUTION_TITLE : RETURN_TITLE">
        {{ isReturn ? 'Contribution' : 'Return' }}
      </span>
    </div>

    <ul class="cbs-list">
      <li v-for="r in visibleRows" :key="r.id">
        <button
          type="button"
          class="cbs-row"
          :class="{ on: selectedSet.has(r.id) }"
          :aria-pressed="selectedSet.has(r.id)"
          :title="
            selectedSet.has(r.id)
              ? `Remove ${r.label} from the filter`
              : `Add ${r.label} to the filter`
          "
          @click="emit('toggle', r.id)"
        >
          <span class="cbs-ticker">{{ r.label }}</span>
          <span class="cbs-track">
            <span class="cbs-zero" />
            <span class="cbs-bar" :class="tone(r.primary)" :style="barStyle(r.primary)" />
          </span>
          <span class="cbs-val num" :class="tone(r.primary)">
            {{ formatSignedPercent(r.primary) }}
          </span>
          <span class="cbs-own num">{{ formatSignedPercent(r.secondary) }}</span>
        </button>
      </li>
      <li v-if="period && period.rest.count > 0" class="cbs-rest">
        <span class="cbs-ticker">{{ period.rest.count }} others</span>
        <span />
        <span v-if="isReturn" />
        <span
          class="cbs-val num"
          :class="[tone(period.rest.contribution), { 'cbs-own': isReturn }]"
        >
          {{ formatSignedPercent(period.rest.contribution) }}
        </span>
        <span v-if="!isReturn" />
      </li>
    </ul>

    <button v-if="hiddenCount > 0" type="button" class="cbs-more" @click="expanded = true">
      Show {{ hiddenCount }} more
    </button>
    <button
      v-else-if="expanded && rows.length > TOP_COUNT"
      type="button"
      class="cbs-more"
      @click="expanded = false"
    >
      Show fewer
    </button>

    <div v-if="period" class="cbs-total">
      <span class="cbs-total-k">Portfolio</span>
      <span />
      <span class="cbs-val num" :class="tone(period.cumulativeReturn)">
        {{ formatSignedPercent(period.cumulativeReturn) }}
      </span>
      <span />
    </div>
  </div>
</template>

<style scoped>
.cbs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.cbs-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}
.cbs-window {
  font-size: 11.5px;
  color: var(--text-4);
  font-variant-numeric: tabular-nums;
}

/* Shared columns: ticker, contribution bar, contribution, own return. */
.cbs-head,
.cbs-row,
.cbs-rest,
.cbs-total {
  display: grid;
  grid-template-columns: 48px 1fr 60px 58px;
  align-items: center;
  column-gap: 10px;
}
.cbs-head {
  font-size: 10.5px;
  color: var(--text-4);
  text-align: right;
  padding-right: 0;
}
.cbs-list {
  list-style: none;
  margin: 0 -8px;
  padding: 0;
}
.cbs-row {
  appearance: none;
  width: 100%;
  padding: 6px 8px 6px 6px;
  background: transparent;
  border: none;
  border-left: 2px solid transparent;
  border-radius: 2px;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background 120ms ease,
    border-color 120ms ease;
}
.cbs-row:hover {
  background: var(--primary-soft-04);
}
.cbs-row.on {
  background: var(--primary-soft-08);
  border-left-color: var(--primary);
}
.cbs-row:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.cbs-rest {
  padding: 6px 8px 6px 8px;
  color: var(--text-3);
}
.cbs-ticker {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 12px;
  color: var(--text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cbs-rest .cbs-ticker {
  font-family: inherit;
  color: var(--text-3);
}
.cbs-track {
  position: relative;
  height: 10px;
}
.cbs-zero {
  position: absolute;
  left: 50%;
  top: -2px;
  bottom: -2px;
  width: 1px;
  background: var(--text-5);
}
.cbs-bar {
  position: absolute;
  top: 2px;
  bottom: 2px;
  border-radius: 1px;
  transition:
    left 320ms cubic-bezier(0.2, 0.8, 0.2, 1),
    width 320ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.cbs-bar.up {
  background: var(--gain);
}
.cbs-bar.down {
  background: var(--loss);
}
.cbs-val,
.cbs-own {
  text-align: right;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}
.cbs-val.up {
  color: var(--gain);
}
.cbs-val.down {
  color: var(--loss);
}
.cbs-own {
  color: var(--text-3);
  font-size: 12px;
}
.cbs-more {
  appearance: none;
  align-self: flex-start;
  background: transparent;
  border: none;
  padding: 2px 0;
  color: var(--primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.cbs-more:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.cbs-total {
  padding-top: 8px;
  border-top: 1px solid var(--border);
}
.cbs-total-k {
  font-size: 12.5px;
  color: var(--text-1);
  font-weight: 500;
}
.cbs-total .cbs-val {
  font-weight: 500;
}
@media (prefers-reduced-motion: reduce) {
  .cbs-bar {
    transition: none;
  }
}
</style>
