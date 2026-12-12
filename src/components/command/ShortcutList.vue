<script setup lang="ts">
import KeyCaps from '@/components/ui/KeyCaps.vue'
import { SHORTCUT_GROUPS } from '@/util/shortcuts'
</script>

<template>
  <div class="shortcut-list">
    <div v-for="group in SHORTCUT_GROUPS" :key="group.title">
      <div class="shortcut-title">{{ group.title }}</div>
      <div v-for="item in group.items" :key="item.label" class="shortcut-row">
        <span>{{ item.label }}</span>
        <span class="shortcut-keys">
          <template v-for="(keys, i) in item.keys" :key="keys">
            <span v-if="i" class="shortcut-or">or</span>
            <KeyCaps :keys="keys" />
          </template>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shortcut-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px 40px;
  align-items: start;
  font-size: 13px;
  line-height: 1.4;
  color: var(--text-2);
}
.shortcut-title {
  margin-bottom: 6px;
  font-weight: 600;
  color: var(--text-1);
}
.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 30px;
}
.shortcut-keys {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.shortcut-or {
  font-size: 11px;
  color: var(--text-4);
}
@media (max-width: 600px) {
  .shortcut-list {
    grid-template-columns: 1fr;
  }
}
</style>
