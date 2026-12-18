<script setup lang="ts">
// Hold to confirm: the button fills from left to right while it is held; let go early and it drains back.
// For actions that throw away unsaved work. Works with mouse, touch and Space/Enter.
import { onBeforeUnmount, ref } from 'vue';

const props = withDefaults(defineProps<{ label: string; hint: string; holdMs?: number }>(), { holdMs: 1000 });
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
function press(event: Event) {
  event.preventDefault();
  run(1);
}
function release() {
  if (direction > 0) run(-1);
}
function key(event: KeyboardEvent, down: boolean) {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  event.preventDefault();
  if (down && !event.repeat) run(1);
  if (!down) release();
}
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <button
    type="button"
    class="a-hold"
    :title="hint"
    :aria-label="`${label}: ${hint}`"
    @pointerdown="press"
    @pointerup="release"
    @pointerleave="release"
    @pointercancel="release"
    @keydown="key($event, true)"
    @keyup="key($event, false)"
    @click.prevent
    @contextmenu.prevent
  >
    <span class="a-hold-fill" :style="{ transform: `scaleX(${progress})` }" aria-hidden="true"></span>
    <span class="a-hold-label">{{ label }}</span>
  </button>
</template>
