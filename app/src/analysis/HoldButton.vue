<script setup lang="ts">
// Hold to confirm: the button fills from left to right while it is held; let go early and it drains back.
// For actions that throw away unsaved work (red) and for saving (primary). Works with mouse, touch and Space/Enter.
// state: 'busy' while the sheet is written ("Speichert …"), 'done' shows a green tick before the window closes.
import { onBeforeUnmount, ref } from 'vue';

const props = withDefaults(defineProps<{ label: string; hint: string; holdMs?: number; primary?: boolean; state?: 'idle' | 'busy' | 'done' }>(),
  { holdMs: 600, primary: false, state: 'idle' });
const emit = defineEmits<{ confirm: [] }>();

const DRAIN_MS = 350;
const progress = ref(0);
let direction = 0;
let last = 0;
let frame = 0;

function step(now: number) {
  const elapsed = now - last;
  last = now;
  progress.value = Math.min(1, Math.max(0, progress.value + (direction > 0 ? elapsed / props.holdMs : -elapsed / DRAIN_MS)));
  if (progress.value >= 1 && direction > 0) {
    direction = 0;
    emit('confirm');
    progress.value = 0;
    return;
  }
  if (progress.value <= 0 && direction < 0) { direction = 0; return; }
  frame = requestAnimationFrame(step);
}
function run(next: number) {
  direction = next;
  last = performance.now();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(step);
}
function press(event: PointerEvent) {
  event.preventDefault();
  if (props.state !== 'idle') return;
  // keep the pointer on the button while held: a closing dropdown above can move the button away under the mouse
  try {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  } catch {
    // no real pointer (e.g. a synthetic event): holding still works, only without capture
  }
  run(1);
}
function release() {
  if (direction > 0) run(-1);
}
function key(event: KeyboardEvent, down: boolean) {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  event.preventDefault();
  if (down && !event.repeat && props.state === 'idle') run(1);
  if (!down) release();
}
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <button
    type="button"
    class="a-hold"
    :class="{ primary, busy: state === 'busy', done: state === 'done' }"
    :aria-busy="state === 'busy'"
    :title="hint"
    :aria-label="`${label}: ${hint}`"
    @pointerdown="press"
    @pointerup="release"
    @lostpointercapture="release"
    @pointercancel="release"
    @keydown="key($event, true)"
    @keyup="key($event, false)"
    @click.prevent
    @contextmenu.prevent
  >
    <span class="a-hold-fill" :style="{ transform: `scaleX(${progress})` }" aria-hidden="true"></span>
    <span class="a-hold-label">{{ state === 'busy' ? 'Speichert …' : state === 'done' ? '✓ Gespeichert' : label }}</span>
  </button>
</template>
