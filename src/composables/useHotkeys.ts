import { onBeforeUnmount, onMounted } from 'vue'
import { isMac } from '@/util/shortcuts'

const SEQUENCE_TIMEOUT_MS = 1000

const OPEN_MODAL = '[aria-modal="true"]:not(.p-dialog-leave-active):not(.p-drawer-leave-active)'

/** True when plain keys belong to the focused control rather than to the page. */
function ownsKeys(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return !!target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="menu"], [role="listbox"], [role="dialog"]'
  )
}

/**
 * Page-wide keyboard shortcuts. Keys use the format described in
 * util/shortcuts. `bindings` is read on every key press, so it can depend on
 * the current route. Plain keys are ignored while typing, and everything is
 * ignored while a modal is open.
 */
export function useHotkeys(bindings: () => Record<string, () => void>) {
  let pending = ''
  let pendingAt = 0

  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey) return
    if (e.key === 'Shift') return

    const previous = e.timeStamp - pendingAt < SEQUENCE_TIMEOUT_MS ? pending : ''
    pending = ''

    const mod = isMac ? e.metaKey : e.ctrlKey
    if ((e.metaKey || e.ctrlKey) && !(mod && e.metaKey !== e.ctrlKey && !e.shiftKey)) return
    if (!mod && ownsKeys(e.target)) return

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    const pressed = mod ? `mod+${key}` : key
    const map = bindings()
    const sequence = previous ? `${previous} ${pressed}` : ''
    const run = map[sequence] ?? map[pressed]

    if (run) {
      // Also stops the browser's own action for the key, even when a modal
      // means ours is skipped.
      e.preventDefault()
      if (!document.querySelector(OPEN_MODAL)) run()
      return
    }
    if (!mod && Object.keys(map).some((k) => k.startsWith(`${pressed} `))) {
      pending = pressed
      pendingAt = e.timeStamp
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
