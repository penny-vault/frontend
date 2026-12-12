<script setup lang="ts">
import { computed } from 'vue'
import { keyCaps } from '@/util/shortcuts'

const props = defineProps<{ keys: string }>()
const caps = computed(() => keyCaps(props.keys))
</script>

<template>
  <span class="key-caps">
    <kbd v-for="(cap, i) in caps" :key="i">{{ cap }}</kbd>
  </span>
</template>

<style scoped>
.key-caps {
  display: inline-flex;
  gap: 3px;
  flex-shrink: 0;
}
kbd {
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--bg);
  color: var(--text-3);
  font-family: 'IBM Plex Sans', 'Inter', sans-serif;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
}
</style>
