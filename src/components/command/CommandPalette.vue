<script setup lang="ts">
import { nextTick, ref } from 'vue'
import Dialog from 'primevue/dialog'
import CommandPaletteBody from './CommandPaletteBody.vue'
import type { Command } from './types'

defineProps<{ actions: Command[] }>()
const visible = defineModel<boolean>('visible', { required: true })

const body = ref<InstanceType<typeof CommandPaletteBody> | null>(null)
let afterHide: (() => void) | null = null

function onRun(command: Command) {
  visible.value = false
  // Let this dialog finish closing before another one opens over it.
  if (command.opensDialog) afterHide = command.run
  else command.run()
}

function onAfterHide() {
  const run = afterHide
  afterHide = null
  run?.()
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    dismissable-mask
    position="top"
    :pt="{ root: { class: 'command-palette', 'aria-label': 'Search' } }"
    @show="nextTick(() => body?.focus())"
    @after-hide="onAfterHide"
  >
    <template #container>
      <CommandPaletteBody ref="body" :actions="actions" @run="onRun" />
    </template>
  </Dialog>
</template>

<style>
.p-dialog.command-palette {
  width: min(620px, calc(100vw - 24px));
  overflow: hidden;
  background: var(--panel);
  color: var(--text-1);
  border: 1px solid var(--border);
  border-radius: 6px;
  box-shadow: 0 24px 64px -16px rgba(0, 0, 0, 0.55);
  font-family: 'IBM Plex Sans', 'Inter', sans-serif;
}
</style>
