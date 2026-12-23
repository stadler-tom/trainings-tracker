<script setup lang="ts">
// Thin loading bar at the top of the screen while a page shows its skeleton. Runs over the usual
// duration of the call (progress.ts) and waits near the end until the data is there.
import { ref } from 'vue';
import { useEstimatedBar } from './progress';

const props = defineProps<{ action: string }>();
const { value, late } = useEstimatedBar(ref('busy'), () => props.action);
</script>

<template>
  <div class="top-progress" :class="{ late }" aria-hidden="true"><span :style="{ transform: `scaleX(${value})` }"></span></div>
</template>

<style>
.top-progress { position: fixed; top: 0; left: 0; right: 0; z-index: 70; height: 3px; pointer-events: none; }
.top-progress span { display: block; height: 100%; transform-origin: left; background: var(--a-accent, var(--accent, #1e3a8a));
  border-radius: 0 2px 2px 0; transition: transform 120ms linear; }
.top-progress.late span { animation: top-progress-pulse 1.2s ease-in-out infinite; }
@keyframes top-progress-pulse { 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .top-progress.late span { animation: none; } }
</style>
