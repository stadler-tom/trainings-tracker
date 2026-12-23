<script setup lang="ts">
// Placeholder while the first data loads: grey blocks in the shape of the coming content,
// a light sheen runs across them so a longer wait (cold start of the web API) never looks stuck.
import TopProgress from '../TopProgress.vue';

defineProps<{ kind: 'days' | 'history' | 'training'; label: string }>();
</script>

<template>
  <div class="skeleton" role="status" aria-live="polite">
    <span class="sr-only">{{ label }}</span>
    <TopProgress action="getState" />
    <template v-if="kind === 'days'">
      <div class="block line" style="width: 62%" />
      <div v-for="n in 4" :key="n" class="block day" />
      <div class="pair"><div class="block day" /><div class="block day" /></div>
    </template>
    <template v-else-if="kind === 'history'">
      <div class="block line short" style="width: 30%" />
      <div v-for="n in 6" :key="n" class="block row" />
    </template>
    <template v-else>
      <div v-for="n in 3" :key="n" class="card-ghost">
        <div class="block line" style="width: 55%" />
        <div class="block line short" style="width: 35%" />
        <div class="sets"><div v-for="s in 3" :key="s" class="block set" /></div>
      </div>
    </template>
    <p class="muted hint">{{ label }}</p>
  </div>
</template>

<style scoped>
.skeleton { display: flex; flex-direction: column; gap: 12px; }
.block {
  border-radius: var(--radius);
  background: linear-gradient(100deg, var(--surface) 30%, color-mix(in srgb, var(--surface) 55%, var(--bg)) 50%, var(--surface) 70%) var(--surface);
  background-size: 300% 100%;
  animation: sheen 1.4s ease-in-out infinite;
}
.line { height: 18px; border-radius: 6px; }
.line.short { height: 14px; }
.day { height: 64px; }
.row { height: 58px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.card-ghost { display: flex; flex-direction: column; gap: 10px; padding: 16px; border: 1px solid var(--surface); border-radius: var(--radius); }
.sets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 4px; }
.set { height: 48px; }
.hint { text-align: center; margin: 4px 0 0; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@keyframes sheen { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .block { animation: pulse 1.6s ease-in-out infinite; background: var(--surface); }
}
@keyframes pulse { 50% { opacity: 0.55; } }
</style>
