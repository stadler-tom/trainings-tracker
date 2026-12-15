<script setup lang="ts">
// The explanation of a long-pressed control, at the top of the screen. A tap anywhere closes it
// and does nothing else (the cover catches it before the control below).
import { currentHint, hideHint } from '../hint';
</script>

<template>
  <div v-if="currentHint" class="hint-cover" @pointerdown.prevent @click.stop.prevent="hideHint">
    <div class="hint-bar" role="status">{{ currentHint }}</div>
  </div>
</template>

<style scoped>
.hint-cover {
  position: fixed;
  inset: 0;
  z-index: 90;
}
/* glass like the info boxes of the analysis: tinted, blurred background, light rim */
.hint-bar {
  position: absolute;
  top: calc(env(safe-area-inset-top) + 8px);
  left: 12px;
  right: 12px;
  max-width: 536px;
  margin: 0 auto;
  padding: 14px 16px;
  border-radius: var(--radius);
  font-size: 0.95rem;
  line-height: 1.45;
  color: var(--text);
  background: color-mix(in srgb, var(--bg) 70%, transparent);
  -webkit-backdrop-filter: blur(12px) saturate(160%);
  backdrop-filter: blur(12px) saturate(160%);
  border: 1px solid color-mix(in srgb, var(--muted) 35%, transparent);
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.2);
  animation: hint-in 150ms ease-out;
}
@keyframes hint-in {
  from { opacity: 0; transform: translateY(-8px); }
}
</style>
