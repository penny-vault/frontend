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
  formatTickers,
  paramError,
  paramKind,
  paramLabel,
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
const describedBy = computed(() => {
  if (error.value) return `${id.value}-error`
  return props.param.description ? `${id.value}-hint` : undefined
})

/** Lists and allocations take the full row of a two-column form. */
const wide = computed(() => kind.value === 'weights' || kind.value === 'universe')

const choiceOptions = computed(() =>
  (props.param.choices ?? []).map((c) => ({ key: c, label: c }))
)
const useSegments = computed(
  () =>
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

function set(v: string) {
  emit('update:modelValue', v)
}
</script>

<template>
  <div class="spf" :class="{ 'spf--wide': wide }">
    <label class="spf-label" :for="kind === 'weights' ? `${id}-0` : id">
      {{ paramLabel(param) }}
    </label>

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
        <option v-for="c in choiceOptions" :key="c.key" :value="c.key">{{ c.label }}</option>
      </select>
    </template>

    <input
      v-else
      :id="id"
      class="spf-input"
      :class="{ 'spf-input--num': kind === 'int' || kind === 'float' }"
      :type="kind === 'int' || kind === 'float' ? 'number' : 'text'"
      :step="kind === 'float' ? 'any' : kind === 'int' ? '1' : undefined"
      :inputmode="kind === 'int' ? 'numeric' : kind === 'float' ? 'decimal' : undefined"
      :value="modelValue"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      @input="set(($event.target as HTMLInputElement).value)"
    />

    <span v-if="param.description" :id="`${id}-hint`" class="spf-hint">
      {{ param.description }}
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
  .spf-switch,
  .spf-switch-thumb {
    transition: none;
  }
}
</style>
