<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import KeyCaps from '@/components/ui/KeyCaps.vue'
import { usePortfolioList } from '@/composables/usePortfolioList'
import { useStrategyList } from '@/composables/useStrategyList'
import { scoreItem, scorePair, tokenize } from '@/util/commandSearch'
import { formatCurrency, formatSignedPercent } from '@/util/format'
import { PORTFOLIO_VIEWS } from '@/util/portfolioViews'
import type { Command } from './types'

const props = defineProps<{ actions: Command[] }>()
const emit = defineEmits<{ run: [command: Command] }>()

const MAX_PER_GROUP = 8

const route = useRoute()
const router = useRouter()
const {
  data: portfolios,
  isLoading: portfoliosLoading,
  error: portfoliosError
} = usePortfolioList()
const { data: strategies, isLoading: strategiesLoading, error: strategiesError } = useStrategyList()

const query = ref('')
const inputEl = ref<HTMLInputElement | null>(null)
const listEl = ref<HTMLElement | null>(null)

const currentId = computed(() => (typeof route.params.id === 'string' ? route.params.id : null))

const viewCommands = computed<Command[]>(() => {
  const id = currentId.value
  if (!id) return []
  const group = portfolios.value?.find((p) => p.slug === id)?.name ?? 'This portfolio'
  return PORTFOLIO_VIEWS.map((v, i) => ({
    id: `view:${v.name}`,
    group,
    label: v.label,
    keys: String(i + 1),
    run: () => router.push({ name: v.name, params: { id } })
  }))
})

const portfolioCommands = computed<Command[]>(() =>
  (portfolios.value ?? []).map((p) => ({
    id: `portfolio:${p.slug}`,
    group: 'Portfolios',
    label: p.name,
    keywords: `${p.benchmark} ${p.strategyCode}`,
    value: formatCurrency(p.currentValue),
    ytd: p.ytdReturn ?? null,
    run: () => router.push({ name: 'portfolio-summary', params: { id: p.slug } })
  }))
)

const strategyCommands = computed<Command[]>(() =>
  (strategies.value ?? [])
    .filter((s) => s.installState === 'ready')
    .map((s) => ({
      id: `strategy:${s.shortCode}`,
      group: 'New portfolio from a strategy',
      label: s.describe?.name ?? s.repoName ?? s.shortCode,
      detail: s.shortCode,
      keywords: [s.shortCode, s.repoOwner, s.repoName, ...(s.categories ?? [])].join(' '),
      run: () => router.push({ name: 'portfolio-create', query: { strategy: s.shortCode } })
    }))
)

interface Scored {
  command: Command
  score: number
}

const pairCommands = computed<Scored[]>(() => {
  const tokens = tokenize(query.value)
  const found: Scored[] = []
  for (const p of portfolios.value ?? []) {
    const target = { label: p.name, keywords: `${p.benchmark} ${p.strategyCode}` }
    for (const view of PORTFOLIO_VIEWS) {
      // With no portfolio open, a view name alone offers that view of each one.
      const score =
        scorePair(tokens, target, view) || (currentId.value ? 0 : scoreItem(tokens, view) / 2)
      if (!score) continue
      found.push({
        score,
        command: {
          id: `pair:${p.slug}:${view.name}`,
          group: 'Portfolio views',
          label: view.label,
          detail: p.name,
          run: () => router.push({ name: view.name, params: { id: p.slug } })
        }
      })
    }
  }
  return found
})

const groups = computed<{ title: string; commands: Command[] }[]>(() => {
  const tokens = tokenize(query.value)
  if (!query.value.trim()) {
    const otherViews = viewCommands.value.filter((c) => c.id !== `view:${String(route.name)}`)
    return groupUp([...otherViews, ...portfolioCommands.value, ...props.actions])
  }
  const scored = [
    ...viewCommands.value,
    ...portfolioCommands.value,
    ...props.actions,
    ...strategyCommands.value
  ]
    .map((command) => ({ command, score: scoreItem(tokens, command) }))
    .concat(pairCommands.value)
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
  return groupUp(scored.map((s) => s.command))
})

/** Groups keep the order of their first (best) command. */
function groupUp(commands: Command[]) {
  const byTitle = new Map<string, Command[]>()
  for (const c of commands) {
    const list = byTitle.get(c.group) ?? []
    if (list.length < MAX_PER_GROUP) list.push(c)
    byTitle.set(c.group, list)
  }
  return [...byTitle].map(([title, list]) => ({ title, commands: list }))
}

const flat = computed(() => groups.value.flatMap((g) => g.commands))

// Tracked by id so results that load late don't move the highlight.
const pickedId = ref<string | null>(null)
const active = computed(() => flat.value.find((c) => c.id === pickedId.value) ?? flat.value[0])

watch(query, () => {
  pickedId.value = null
  nextTick(() => listEl.value?.scrollTo({ top: 0 }))
})

function move(step: number) {
  const n = flat.value.length
  if (!n) return
  const from = flat.value.findIndex((c) => c.id === active.value?.id)
  const to = (from + step + n) % n
  pickedId.value = flat.value[to]!.id
  nextTick(() => {
    // The first row brings its group title back into view.
    if (to === 0) listEl.value?.scrollTo({ top: 0 })
    else listEl.value?.querySelector('.cp-row.active')?.scrollIntoView({ block: 'nearest' })
  })
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  const mod = e.metaKey || e.ctrlKey
  if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) move(1)
  else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) move(-1)
  else if (e.key === 'Enter' && !mod) {
    if (active.value) emit('run', active.value)
  } else return
  e.preventDefault()
}

const example = computed(() => {
  const word = portfolios.value?.[0] && tokenize(portfolios.value[0].name)[0]
  return word ? `${word} risk` : null
})

const isLoading = computed(
  () => portfoliosLoading.value || (!!query.value.trim() && strategiesLoading.value)
)

function ytdClass(ytd: number) {
  return ytd >= 0 ? 'up' : 'down'
}

defineExpose({ focus: () => inputEl.value?.focus() })
</script>

<template>
  <div class="cp">
    <div class="cp-input-row">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4.35-4.35" />
      </svg>
      <input
        ref="inputEl"
        v-model="query"
        class="cp-input"
        type="text"
        role="combobox"
        aria-label="Search"
        aria-expanded="true"
        aria-controls="cp-list"
        aria-autocomplete="list"
        :aria-activedescendant="active ? `cp-${active.id}` : undefined"
        autocomplete="off"
        spellcheck="false"
        placeholder="Search portfolios, views and strategies"
        @keydown="onKeydown"
      />
    </div>

    <div id="cp-list" ref="listEl" class="cp-list" role="listbox" aria-label="Results">
      <div
        v-for="(group, gi) in groups"
        :key="group.title"
        role="group"
        :aria-labelledby="`cp-group-${gi}`"
      >
        <div :id="`cp-group-${gi}`" class="cp-group">{{ group.title }}</div>
        <div
          v-for="c in group.commands"
          :id="`cp-${c.id}`"
          :key="c.id"
          class="cp-row"
          :class="{ active: c.id === active?.id }"
          role="option"
          :aria-selected="c.id === active?.id"
          @mousemove="pickedId = c.id"
          @mousedown.prevent
          @click="emit('run', c)"
        >
          <span class="cp-label">{{ c.label }}</span>
          <span v-if="c.detail" class="cp-detail">{{ c.detail }}</span>
          <span class="cp-right">
            <span v-if="c.value" class="cp-value num">{{ c.value }}</span>
            <span v-if="c.ytd != null" class="cp-ytd num" :class="ytdClass(c.ytd)">
              {{ formatSignedPercent(c.ytd) }} YTD
            </span>
            <KeyCaps v-if="c.keys" :keys="c.keys" />
          </span>
        </div>
      </div>

      <div v-if="isLoading" class="cp-note">Loading…</div>
      <div v-else-if="!flat.length" class="cp-note">Nothing matches "{{ query.trim() }}".</div>
      <div v-if="portfoliosError" class="cp-note cp-error" role="alert">
        Could not load portfolios. {{ portfoliosError.message }}
      </div>
      <div v-if="strategiesError" class="cp-note cp-error" role="alert">
        Could not load strategies. {{ strategiesError.message }}
      </div>
    </div>

    <div v-if="example" class="cp-foot">
      Name a portfolio and a view to go straight there, like "{{ example }}".
    </div>
  </div>
</template>

<style scoped>
.cp {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.cp-input-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  border-bottom: 1px solid var(--border);
  color: var(--text-3);
}
.cp-input {
  flex: 1;
  min-width: 0;
  height: 52px;
  padding: 0;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-1);
  font: inherit;
  font-size: 16px;
}
.cp-input::placeholder {
  color: var(--text-4);
}
.cp-list {
  max-height: min(440px, 60vh);
  overflow-y: auto;
  padding: 4px 0 8px;
}
.cp-group {
  padding: 12px 16px 4px;
  font-size: 12px;
  color: var(--text-3);
}
.cp-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 0 16px;
  font-size: 13.5px;
  color: var(--text-2);
  cursor: pointer;
}
.cp-row.active {
  background: var(--primary-soft-15);
  color: var(--text-1);
}
.cp-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cp-detail {
  flex-shrink: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--text-3);
}
.cp-right {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin-left: auto;
  flex-shrink: 0;
  font-size: 12px;
}
.cp-value {
  color: var(--text-3);
}
.cp-ytd {
  min-width: 92px;
  text-align: right;
}
.cp-ytd.up {
  color: var(--gain);
}
.cp-ytd.down {
  color: var(--loss);
}
.cp-note {
  padding: 14px 16px;
  font-size: 13px;
  color: var(--text-3);
}
.cp-error {
  color: var(--loss);
}
.cp-foot {
  padding: 9px 16px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-3);
}
@media (max-width: 600px) {
  .cp-value,
  .cp-row .key-caps {
    display: none;
  }
  .cp-row {
    min-height: 44px;
  }
}
</style>
