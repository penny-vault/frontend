<script setup lang="ts">
// Editor for a portfolio.WeightedAssetList strategy parameter: a list of
// holdings with target weights, anything left over held in cash. Edits the
// pvbt text form ("SPY:0.6,IEF:0.4") so presets and defaults load as-is.
import { computed, ref, watch } from 'vue'
import TickerPicker from '@/components/ui/TickerPicker.vue'
import type { SecurityResult } from '@/api/endpoints/securities'
import {
  formatPct,
  formatWeights,
  parseWeights,
  weightsOver,
  weightsTotal
} from '@/util/strategyParams'

const props = defineProps<{
  modelValue: string
  /** Prefix for element ids; the first ticker input gets `${idPrefix}-0`. */
  idPrefix: string
  /** Id of the element describing this field (hint or error). */
  describedBy?: string | undefined
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

interface Row {
  key: number
  ticker: string
  /** Percent as typed: "60", "12.5" or "". */
  pct: string
}

let nextKey = 0
const rows = ref<Row[]>([])
let lastEmitted: string | null = null

function pctText(weight: number | null): string {
  return weight == null ? '' : String(Number((weight * 100).toFixed(4)))
}

function load(raw: string) {
  rows.value = parseWeights(raw).map((r) => ({
    key: nextKey++,
    ticker: r.ticker,
    pct: pctText(r.weight)
  }))
  if (rows.value.length === 0) addRow(false)
}

watch(
  () => props.modelValue,
  (v) => {
    if (v !== lastEmitted) load(v)
  },
  { immediate: true }
)

const parsed = computed(() =>
  rows.value.map((r) => {
    const n = r.pct.trim() === '' ? NaN : Number(r.pct)
    return { ticker: r.ticker, weight: Number.isFinite(n) ? n / 100 : null }
  })
)

function commit() {
  // Only empty rows left: the value is blank, which an optional parameter allows.
  const blank = rows.value.every((r) => !r.ticker && r.pct.trim() === '')
  const text = blank ? '' : formatWeights(parsed.value)
  lastEmitted = text
  emit('update:modelValue', text)
}

function addRow(notify = true) {
  rows.value.push({ key: nextKey++, ticker: '', pct: '' })
  if (notify) commit()
}

function removeRow(key: number) {
  rows.value = rows.value.filter((r) => r.key !== key)
  if (rows.value.length === 0) addRow(false)
  commit()
}

function setTicker(row: Row, s: SecurityResult | SecurityResult[] | null) {
  const pick = Array.isArray(s) ? s[0] : s
  row.ticker = pick?.ticker ?? ''
  commit()
}

function setPct(row: Row, v: string) {
  row.pct = v
  commit()
}

const total = computed(() => weightsTotal(parsed.value))
const over = computed(() => weightsOver(parsed.value))
const cash = computed(() => Math.max(0, 1 - total.value))

// Strip segments. Shares are scaled to fit when the total is over 100%.
const SHADES = [100, 72, 52, 38, 28]
const scale = computed(() => Math.max(1, total.value))
const segments = computed(() =>
  parsed.value
    .map((r, i) => ({ key: rows.value[i]!.key, ticker: r.ticker, weight: r.weight ?? 0, i }))
    .filter((s) => s.weight > 0)
    .map((s) => ({ ...s, width: (s.weight / scale.value) * 100 }))
)

function shade(i: number): string {
  return `color-mix(in srgb, var(--primary) ${SHADES[i % SHADES.length]}%, var(--panel))`
}

const summary = computed(() => {
  const parts = parsed.value
    .filter((r) => r.ticker && r.weight != null)
    .map((r) => `${r.ticker} ${formatPct(r.weight!)}`)
  if (!over.value && cash.value > 0) parts.push(`cash ${formatPct(cash.value)}`)
  return parts.join(', ')
})
</script>

<template>
  <div class="ae">
    <div
      class="ae-strip"
      :class="{ 'ae-strip--over': over }"
      role="img"
      :aria-label="summary ? `Allocation: ${summary}` : 'No holdings yet'"
    >
      <span
        v-for="s in segments"
        :key="s.key"
        class="ae-seg"
        :style="{ width: `${s.width}%`, background: shade(s.i) }"
      >
        <span v-if="s.width >= 9" class="ae-seg-label" :class="{ dark: s.i % SHADES.length >= 2 }">
          {{ s.ticker || '?' }}
        </span>
      </span>
      <span
        v-if="!over && cash > 0"
        class="ae-seg ae-seg--cash"
        :style="{ width: `${cash * 100}%` }"
      >
        <span v-if="cash >= 0.09" class="ae-seg-label dark">Cash</span>
      </span>
    </div>

    <ul class="ae-rows">
      <li v-for="(r, i) in rows" :key="r.key" class="ae-row">
        <span class="ae-swatch" :style="{ background: shade(i) }" aria-hidden="true" />
        <TickerPicker
          class="ae-ticker"
          :model-value="r.ticker ? { ticker: r.ticker, name: '' } : null"
          :input-id="`${idPrefix}-${i}`"
          :aria-label="`Holding ${i + 1} ticker`"
          placeholder="Search ticker..."
          @update:model-value="(s) => setTicker(r, s)"
        />
        <span class="ae-pct-wrap">
          <input
            class="ae-pct"
            type="number"
            inputmode="decimal"
            min="0"
            max="100"
            step="any"
            placeholder="0"
            :value="r.pct"
            :aria-label="`${r.ticker || `Holding ${i + 1}`} weight, percent`"
            :aria-describedby="describedBy"
            @input="setPct(r, ($event.target as HTMLInputElement).value)"
          />
          <span class="ae-pct-suffix" aria-hidden="true">%</span>
        </span>
        <button
          type="button"
          class="ae-remove"
          :aria-label="`Remove ${r.ticker || `holding ${i + 1}`}`"
          @click="removeRow(r.key)"
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </li>
    </ul>

    <div class="ae-foot">
      <button type="button" class="ae-add" @click="addRow()">Add holding</button>
      <span class="ae-total num" :class="{ 'ae-total--over': over }">
        <template v-if="over">Total {{ formatPct(total) }}</template>
        <template v-else>
          Invested {{ formatPct(total) }}<span class="ae-cash">, cash {{ formatPct(cash) }}</span>
        </template>
      </span>
    </div>
  </div>
</template>

<style scoped>
.ae {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* The allocation at a glance: each holding's share, cash hatched. */
.ae-strip {
  display: flex;
  gap: 2px;
  height: 22px;
  padding: 2px;
  background: var(--bg-alt);
  border: 1px solid var(--border);
  border-radius: 2px;
  overflow: hidden;
}
.ae-strip--over {
  border-color: var(--loss);
}
.ae-seg {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  border-radius: 1px;
  transition: width 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.ae-seg--cash {
  background: repeating-linear-gradient(
    -45deg,
    transparent 0 4px,
    color-mix(in srgb, var(--text-4) 35%, transparent) 4px 5px
  );
}
.ae-seg-label {
  padding: 0 6px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 10.5px;
  font-weight: 500;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ae-seg-label.dark {
  color: var(--text-1);
}

.ae-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ae-row {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) 92px 28px;
  align-items: center;
  gap: 8px;
}
.ae-swatch {
  width: 8px;
  height: 8px;
  border-radius: 1px;
}
.ae-pct-wrap {
  position: relative;
}
.ae-pct {
  width: 100%;
  height: 34px;
  box-sizing: border-box;
  padding: 0 24px 0 10px;
  background: var(--bg-alt);
  border: 1px solid var(--border);
  border-radius: 2px;
  color: var(--text-1);
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  text-align: right;
  outline: none;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease;
}
.ae-pct:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
}
.ae-pct-suffix {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--text-4);
  pointer-events: none;
}
.ae-remove {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 2px;
  color: var(--text-4);
  cursor: pointer;
}
.ae-remove:hover {
  color: var(--loss);
  background: var(--hover-surface);
}
.ae-remove:focus-visible,
.ae-add:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}

.ae-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.ae-add {
  padding: 2px 0;
  background: transparent;
  border: none;
  color: var(--primary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.ae-total {
  font-size: 12px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.ae-cash {
  color: var(--text-4);
}
.ae-total--over {
  color: var(--loss);
  font-weight: 500;
}

@media (prefers-reduced-motion: reduce) {
  .ae-seg {
    transition: none;
  }
}
</style>
