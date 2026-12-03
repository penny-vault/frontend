<script setup lang="ts">
// One strategy parameter, rendered by its pvbt type. The value is always the
// text pvbt parses; see util/strategyParams.ts.
import { computed } from 'vue'
import TickerPicker from '@/components/ui/TickerPicker.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import AllocationEditor from '@/components/portfolio/AllocationEditor.vue'
import type { StrategyParameter } from '@/api/endpoints/strategies'
import type { SecurityResult } from '@/api/endpoints/securities'
import {
  formatChoices,
  formatTickers,
  isOptional,
  paramError,
  paramKind,
  paramLabel,
  paramRange,
  parseList,
  parseTickers
} from '@/util/strategyParams'

const props = defineProps<{
  param: StrategyParameter
  modelValue: string
  /** Prefix for element ids, unique per form. */
  idPrefix: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const kind = computed(() => paramKind(props.param))
const id = computed(() => `${props.idPrefix}-${props.param.name}`)
const error = computed(() => paramError(props.param, props.modelValue))
const optional = computed(() => isOptional(props.param))
const range = computed(() => paramRange(props.param))
const hasHint = computed(() => !!props.param.description || !!range.value)
const describedBy = computed(() => {
  if (error.value) return `${id.value}-error`
  return hasHint.value ? `${id.value}-hint` : undefined
})

/** Lists and allocations take the full row of a two-column form. */
const wide = computed(
  () => kind.value === 'weights' || kind.value === 'universe' || kind.value === 'multi'
)

const choiceOptions = computed(() => (props.param.choices ?? []).map((c) => ({ key: c, label: c })))
// An optional pick-one needs a blank option, so it always uses the dropdown.
const useSegments = computed(
  () =>
    !optional.value &&
    choiceOptions.value.length > 0 &&
    choiceOptions.value.length <= 4 &&
    choiceOptions.value.every((c) => c.label.length <= 14)
)

const tickers = computed<SecurityResult[]>(() =>
  parseTickers(props.modelValue).map((t) => ({ ticker: t, name: '' }))
)

function setTickers(v: SecurityResult | SecurityResult[] | null) {
  const list = v == null ? [] : Array.isArray(v) ? v : [v]
  emit('update:modelValue', formatTickers(list.map((s) => s.ticker)))
}

const picked = computed(() => new Set(parseList(props.modelValue)))

function toggleChoice(c: string) {
  const next = new Set(picked.value)
  if (next.has(c)) next.delete(c)
  else next.add(c)
  emit('update:modelValue', formatChoices(props.param, [...next]))
}

function set(v: string) {
  emit('update:modelValue', v)
}
</script>

<template>
  <div class="spf" :class="{ 'spf--wide': wide }">
    <component
      :is="kind === 'multi' ? 'span' : 'label'"
      :id="`${id}-label`"
      class="spf-label"
      :for="kind === 'multi' ? undefined : kind === 'weights' ? `${id}-0` : id"
    >
      {{ paramLabel(param) }}
      <span v-if="optional" class="spf-optional">Optional</span>
    </component>

    <AllocationEditor
      v-if="kind === 'weights'"
      :model-value="modelValue"
      :id-prefix="id"
      :described-by="describedBy"
      @update:model-value="set"
    />

    <TickerPicker
      v-else-if="kind === 'asset'"
      :model-value="tickers[0] ?? null"
      :input-id="id"
      placeholder="Search ticker..."
      @update:model-value="setTickers"
    />

    <TickerPicker
      v-else-if="kind === 'universe'"
      multiple
      :model-value="tickers"
      :input-id="id"
      placeholder="Add tickers..."
      @update:model-value="setTickers"
    />

    <button
      v-else-if="kind === 'bool'"
      :id="id"
      type="button"
      role="switch"
      class="spf-switch"
      :class="{ on: modelValue === 'true' }"
      :aria-checked="modelValue === 'true'"
      :aria-describedby="describedBy"
      @click="set(modelValue === 'true' ? 'false' : 'true')"
    >
      <span class="spf-switch-thumb" />
    </button>

    <template v-else-if="kind === 'choice'">
      <SegmentedControl
        v-if="useSegments"
        :id="id"
        :options="choiceOptions"
        :model-value="modelValue"
        @update:model-value="set"
      />
      <select
        v-else
        :id="id"
        class="spf-input"
        :value="modelValue"
        :aria-describedby="describedBy"
        @change="set(($event.target as HTMLSelectElement).value)"
      >
        <option v-if="optional" value="">Not set</option>
        <option v-for="c in choiceOptions" :key="c.key" :value="c.key">{{ c.label }}</option>
      </select>
    </template>

    <div
      v-else-if="kind === 'multi'"
      class="spf-multi"
      role="group"
      :aria-labelledby="`${id}-label`"
      :aria-describedby="describedBy"
    >
      <button
        v-for="(c, i) in choiceOptions"
        :id="i === 0 ? id : undefined"
        :key="c.key"
        type="button"
        class="spf-pill"
        :class="{ on: picked.has(c.key) }"
        :aria-pressed="picked.has(c.key)"
        @click="toggleChoice(c.key)"
      >
        <svg
          class="spf-pill-check"
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          aria-hidden="true"
        >
          <path d="M5 12l5 5L20 7" />
        </svg>
        {{ c.label }}
      </button>
    </div>

    <input
      v-else
      :id="id"
      class="spf-input"
      :class="{ 'spf-input--num': kind === 'int' || kind === 'float' }"
      :type="kind === 'int' || kind === 'float' ? 'number' : 'text'"
      :step="kind === 'float' ? 'any' : kind === 'int' ? '1' : undefined"
      :min="param.min ?? undefined"
      :max="param.max ?? undefined"
      :placeholder="optional ? 'Not set' : undefined"
      :inputmode="kind === 'int' ? 'numeric' : kind === 'float' ? 'decimal' : undefined"
      :value="modelValue"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      @input="set(($event.target as HTMLInputElement).value)"
    />

    <span v-if="hasHint" :id="`${id}-hint`" class="spf-hint">
      {{ param.description }}
      <span v-if="range" class="spf-range">Allowed: {{ range }}.</span>
    </span>
    <span v-if="error" :id="`${id}-error`" class="spf-error" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.spf {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.spf--wide {
  grid-column: 1 / -1;
}
.spf-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-3);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.spf-optional {
  margin-left: 6px;
  font-weight: 400;
  letter-spacing: 0;
  text-transform: none;
  color: var(--text-4);
}
.spf-range {
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.spf-multi {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.spf-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 11px 0 9px;
  background: var(--bg-alt);
  border: 1px solid var(--border);
  border-radius: 14px;
  color: var(--text-2);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition:
    background 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}
.spf-pill:hover {
  border-color: var(--primary-border);
}
.spf-pill.on {
  background: var(--primary-soft-15);
  border-color: var(--primary);
  color: var(--text-1);
}
.spf-pill-check {
  opacity: 0;
  width: 0;
  margin-right: -6px;
  transition:
    opacity 140ms ease,
    width 140ms ease,
    margin 140ms ease;
}
.spf-pill.on .spf-pill-check {
  opacity: 1;
  width: 10px;
  margin-right: 0;
  color: var(--primary);
}
.spf-pill:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.spf-hint {
  font-size: 11px;
  color: var(--text-4);
  line-height: 1.4;
}
.spf-error {
  font-size: 12px;
  color: var(--loss);
  line-height: 1.4;
}
.spf-input {
  height: 34px;
  width: 100%;
  box-sizing: border-box;
  padding: 0 10px;
  background: var(--bg-alt);
  border: 1px solid var(--border);
  border-radius: 2px;
  color: var(--text-1);
  font: inherit;
  font-size: 13px;
  outline: none;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease;
}
.spf-input--num {
  font-variant-numeric: tabular-nums;
}
.spf-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
}
.spf-input[aria-invalid='true'] {
  border-color: var(--loss);
}
.spf-switch {
  position: relative;
  width: 36px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 10px;
  background: var(--border);
  cursor: pointer;
  transition: background 200ms ease;
}
.spf-switch.on {
  background: var(--primary);
}
.spf-switch:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--primary-glow);
}
.spf-switch-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  transition: transform 200ms ease;
}
.spf-switch.on .spf-switch-thumb {
  transform: translateX(16px);
}
@media (prefers-reduced-motion: reduce) {
  .spf-pill,
  .spf-pill-check,
  .spf-switch,
  .spf-switch-thumb {
    transition: none;
  }
}
</style>
