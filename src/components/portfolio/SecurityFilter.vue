<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Popover from 'primevue/popover'
import type { PortfolioSecurity } from '@/api/endpoints/portfolios'
import { formatDate } from '@/util/format'
import { securityLabel } from '@/util/securities'

const props = defineProps<{
  securities: PortfolioSecurity[]
  /** Selected security ids; empty means every security (no filter). */
  modelValue: string[]
  /** First and last dates of the portfolio's history, for the tenure strips. */
  historyStart: string
  historyEnd: string
  busy?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
}>()

const TOP_COUNT = 8

const popRef = ref<InstanceType<typeof Popover> | null>(null)
const searchEl = ref<HTMLInputElement | null>(null)
const search = ref('')
const expanded = ref(false)
const draft = ref<Set<string>>(new Set())

const byId = computed(() => new Map(props.securities.map((s) => [s.id, s])))

const triggerLabel = computed(() => {
  const picked = props.modelValue
    .map((id) => byId.value.get(id))
    .filter((s): s is PortfolioSecurity => !!s)
    .map(securityLabel)
  if (picked.length === 0) return 'All securities'
  if (picked.length <= 2) return picked.join(', ')
  return `${picked.slice(0, 2).join(', ')} +${picked.length - 2}`
})

const query = computed(() => search.value.trim().toUpperCase())

const matches = computed<PortfolioSecurity[]>(() => {
  const q = query.value
  if (!q) return props.securities
  const prefix: PortfolioSecurity[] = []
  const contains: PortfolioSecurity[] = []
  for (const s of props.securities) {
    const t = securityLabel(s).toUpperCase()
    const raw = s.ticker.toUpperCase()
    if (t.startsWith(q) || raw.startsWith(q)) prefix.push(s)
    else if (t.includes(q) || raw.includes(q)) contains.push(s)
  }
  return [...prefix, ...contains]
})

// Collapsed view: the most-held securities plus anything already selected,
// so a selection never disappears behind "Show more".
const visible = computed<PortfolioSecurity[]>(() => {
  if (query.value || expanded.value) return matches.value
  return props.securities.filter((s, i) => i < TOP_COUNT || draft.value.has(s.id))
})

const hiddenCount = computed(() =>
  query.value || expanded.value ? 0 : props.securities.length - visible.value.length
)

function toggle(event: Event) {
  popRef.value?.toggle(event)
}

function onShow() {
  draft.value = new Set(props.modelValue)
  search.value = ''
  expanded.value = false
  nextTick(() => searchEl.value?.focus())
}

function onHide() {
  // Selecting every security is the same as no filter.
  const ids = props.securities.filter((s) => draft.value.has(s.id)).map((s) => s.id)
  const next = ids.length === props.securities.length ? [] : ids
  const same =
    next.length === props.modelValue.length && next.every((id, i) => id === props.modelValue[i])
  if (!same) emit('update:modelValue', next)
}

function toggleId(id: string) {
  const next = new Set(draft.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  draft.value = next
}

function clearDraft() {
  draft.value = new Set()
}

function onSearchEnter() {
  if (matches.value.length === 1) {
    toggleId(matches.value[0]!.id)
    search.value = ''
  }
}

function done() {
  popRef.value?.hide()
}

// --- Tenure strip -------------------------------------------------------
function toTime(d: string): number {
  return new Date(`${d}T00:00:00Z`).getTime()
}
const span = computed(() => {
  const a = toTime(props.historyStart)
  const b = toTime(props.historyEnd)
  return { a, len: Math.max(1, b - a) }
})
function tenureStyle(s: PortfolioSecurity) {
  const { a, len } = span.value
  const left = Math.max(0, (toTime(s.firstHeld) - a) / len)
  const right = Math.min(1, (toTime(s.lastHeld) - a) / len)
  return { left: `${left * 100}%`, width: `${Math.max(0.012, right - left) * 100}%` }
}
function heldUntilEnd(s: PortfolioSecurity): boolean {
  return s.lastHeld >= props.historyEnd
}
function fmtShort(d: string): string {
  return formatDate(d, { month: 'short', year: 'numeric' })
}
function tenureText(s: PortfolioSecurity): string {
  const end = heldUntilEnd(s) ? 'now' : fmtShort(s.lastHeld)
  return `${fmtShort(s.firstHeld)} – ${end}`
}
function fmtWeight(w: number): string {
  return `${(w * 100).toFixed(w < 0.1 ? 1 : 0)}%`
}
</script>

<template>
  <div class="sf">
    <button
      type="button"
      class="sf-trigger"
      :class="{ filtered: modelValue.length > 0 }"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <span class="sf-trigger-k">Securities</span>
      <span class="sf-trigger-v">{{ triggerLabel }}</span>
      <span v-if="busy" class="sf-busy" aria-label="Updating" />
      <i v-else class="pi pi-chevron-down sf-caret" aria-hidden="true" />
    </button>

    <Popover ref="popRef" :pt="{ root: { class: 'sf-pop' } }" @show="onShow" @hide="onHide">
      <div class="sf-panel" role="dialog" aria-label="Choose securities">
        <div class="sf-search-outer">
          <label class="sf-search-wrap">
            <i class="pi pi-search sf-search-icon" aria-hidden="true" />
            <input
              ref="searchEl"
              v-model="search"
              class="sf-search"
              type="text"
              placeholder="Search tickers"
              aria-label="Search tickers"
              autocomplete="off"
              spellcheck="false"
              @keydown.enter.prevent="onSearchEnter"
            />
          </label>
        </div>

        <div class="sf-colhead" aria-hidden="true">
          <span />
          <span>{{ query ? `${matches.length} found` : 'Ticker' }}</span>
          <span>When held, {{ formatDate(historyStart, { year: 'numeric' }) }} to today</span>
          <span class="sf-colhead-w">Avg weight</span>
        </div>

        <ul class="sf-list">
          <li v-for="s in visible" :key="s.id">
            <label class="sf-row" :class="{ on: draft.has(s.id) }" :title="tenureText(s)">
              <input
                type="checkbox"
                class="sf-check"
                :checked="draft.has(s.id)"
                @change="toggleId(s.id)"
              />
              <span class="sf-ticker">{{ securityLabel(s) }}</span>
              <span class="sf-track" :aria-label="`Held ${tenureText(s)}`">
                <span
                  class="sf-tenure"
                  :class="{ live: heldUntilEnd(s) }"
                  :style="tenureStyle(s)"
                />
              </span>
              <span class="sf-weight num">{{ fmtWeight(s.avgWeightHeld) }}</span>
            </label>
          </li>
          <li v-if="!visible.length" class="sf-empty">No tickers match “{{ search.trim() }}”.</li>
        </ul>

        <button
          v-if="hiddenCount > 0"
          type="button"
          class="sf-more"
          @click="expanded = true"
        >
          Show {{ hiddenCount }} more
        </button>

        <div class="sf-foot">
          <span class="sf-count">
            {{ draft.size === 0 ? 'All securities' : `${draft.size} selected` }}
          </span>
          <button v-if="draft.size > 0" type="button" class="sf-clear" @click="clearDraft">
            Clear
          </button>
          <button type="button" class="sf-done" @click="done">Done</button>
        </div>
      </div>
    </Popover>
  </div>
</template>

<style scoped>
.sf {
  display: inline-flex;
}
.sf-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  background: var(--bg-alt);
  border: 1px solid var(--border);
  border-radius: 2px;
  color: var(--text-1);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background 140ms ease;
}
.sf-trigger:hover {
  border-color: var(--text-4);
  background: var(--panel-hover);
}
.sf-trigger:focus-visible {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
}
.sf-trigger.filtered {
  border-color: var(--primary-border);
  background: var(--primary-soft-07);
}
.sf-trigger-k {
  color: var(--text-3);
}
.sf-trigger-v {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11.5px;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sf-trigger:not(.filtered) .sf-trigger-v {
  font-family: inherit;
  font-size: 12px;
}
.sf-caret {
  font-size: 10px;
  color: var(--text-4);
  margin-left: 2px;
}
.sf-busy {
  width: 10px;
  height: 10px;
  border: 1.5px solid var(--text-4);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: sf-spin 700ms linear infinite;
}
@keyframes sf-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sf-busy {
    animation: none;
  }
}
</style>

<style>
/* Unscoped: PrimeVue Popover teleports to document.body. */
.sf-pop.p-popover {
  background: var(--panel) !important;
  color: var(--text-1) !important;
  border: 1px solid var(--border) !important;
  border-radius: 6px !important;
  box-shadow:
    0 1px 0 0 rgba(0, 0, 0, 0.04),
    0 10px 30px -8px rgba(0, 0, 0, 0.55),
    0 2px 8px -2px rgba(0, 0, 0, 0.25) !important;
  margin-top: 6px !important;
}
.sf-pop .p-popover-content {
  padding: 0 !important;
  background: transparent !important;
  color: inherit !important;
}
.sf-pop.p-popover::before {
  border-bottom-color: var(--border) !important;
}
.sf-pop.p-popover::after {
  border-bottom-color: var(--panel) !important;
}

.sf-panel {
  width: min(380px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
}
.sf-search-outer {
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}
.sf-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.sf-search-icon {
  position: absolute;
  left: 10px;
  font-size: 12px;
  color: var(--text-4);
  pointer-events: none;
}
.sf-search {
  width: 100%;
  height: 32px;
  padding: 0 10px 0 30px;
  background: var(--bg-alt);
  border: 1px solid var(--border);
  border-radius: 2px;
  color: var(--text-1);
  font: inherit;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 12px;
  outline: none;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}
.sf-search:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
}
.sf-search::placeholder {
  color: var(--text-4);
  font-family: inherit;
}

/* Shared grid for header and rows: check, ticker, tenure strip, weight. */
.sf-colhead,
.sf-row {
  display: grid;
  grid-template-columns: 14px 56px 1fr 62px;
  align-items: center;
  column-gap: 10px;
}
.sf-colhead {
  padding: 10px 14px 4px;
  font-size: 10.5px;
  color: var(--text-4);
}
.sf-colhead-w {
  text-align: right;
}

.sf-list {
  list-style: none;
  margin: 0;
  padding: 2px 0 6px;
  max-height: 336px;
  overflow-y: auto;
}
.sf-row {
  padding: 6px 14px 6px 12px;
  border-left: 2px solid transparent;
  cursor: pointer;
  transition:
    background 120ms ease,
    border-color 120ms ease;
}
.sf-row:hover {
  background: var(--hover-surface);
}
.sf-row.on {
  background: var(--primary-soft-08);
  border-left-color: var(--primary);
}
.sf-row:focus-within {
  box-shadow: inset 0 0 0 1px var(--primary-border);
}
.sf-check {
  appearance: none;
  width: 13px;
  height: 13px;
  margin: 0;
  border: 1px solid var(--text-4);
  border-radius: 2px;
  background: transparent;
  display: grid;
  place-content: center;
  cursor: pointer;
  outline: none;
}
.sf-check:checked {
  background: var(--primary);
  border-color: var(--primary);
}
.sf-check:checked::after {
  content: '';
  width: 6px;
  height: 3px;
  border-left: 1.5px solid var(--primary-fg);
  border-bottom: 1.5px solid var(--primary-fg);
  transform: translateY(-1px) rotate(-45deg);
}
.sf-ticker {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 12px;
  color: var(--text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sf-track {
  position: relative;
  height: 6px;
  background: var(--border);
  border-radius: 1px;
  overflow: hidden;
}
.sf-tenure {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--text-4);
  border-radius: 1px;
}
.sf-tenure.live {
  background: var(--text-3);
}
.sf-row.on .sf-tenure {
  background: var(--primary);
}
.sf-weight {
  text-align: right;
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.sf-empty {
  padding: 18px 14px;
  font-size: 12px;
  color: var(--text-4);
  text-align: center;
}
.sf-more {
  appearance: none;
  background: transparent;
  border: none;
  border-top: 1px solid var(--border);
  color: var(--primary);
  font: inherit;
  font-size: 12px;
  text-align: left;
  padding: 9px 14px;
  cursor: pointer;
}
.sf-more:hover {
  background: var(--hover-surface);
}
.sf-more:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--primary);
}
.sf-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-top: 1px solid var(--border);
}
.sf-count {
  flex: 1;
  font-size: 12px;
  color: var(--text-3);
}
.sf-clear {
  appearance: none;
  background: transparent;
  border: none;
  color: var(--text-3);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  padding: 4px 2px;
}
.sf-clear:hover {
  color: var(--text-1);
}
.sf-done {
  appearance: none;
  background: var(--primary);
  color: var(--primary-fg);
  border: 1px solid var(--primary);
  border-radius: 3px;
  padding: 6px 14px;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.sf-done:hover {
  filter: brightness(1.08);
}
.sf-clear:focus-visible,
.sf-done:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-soft-25);
}
</style>
