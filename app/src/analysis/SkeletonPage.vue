<script setup lang="ts">
// Grey placeholders in the shape of the page that is loading, so the layout does not jump on the handoff.
import TopProgress from '../TopProgress.vue';

defineProps<{ page: string }>();
</script>

<template>
  <div class="a-skeleton" aria-busy="true" aria-label="Daten werden aus dem Sheet geladen">
    <TopProgress action="getAnalysis" />
    <div class="sk sk-title"></div>

    <template v-if="page === 'plan'">
      <div class="sk-grid">
        <div v-for="card in 4" :key="card" class="a-card">
          <div class="sk sk-heading"></div>
          <div class="sk sk-line short"></div>
          <div v-for="row in 5" :key="row" class="sk sk-row"></div>
        </div>
      </div>
    </template>

    <template v-else-if="page === 'exercise'">
      <div class="sk sk-select"></div>
      <div class="sk-tiles"><div v-for="t in 4" :key="t" class="sk sk-tile"></div></div>
      <div class="a-card"><div class="sk sk-heading"></div><div class="sk sk-chart"></div></div>
    </template>

    <template v-else-if="page === 'body' || page === 'recap'">
      <div class="sk-tiles"><div v-for="t in 4" :key="t" class="sk sk-tile"></div></div>
      <div class="a-card"><div class="sk sk-heading"></div><div class="sk sk-chart"></div></div>
    </template>

    <template v-else>
      <div class="sk sk-segments"></div>
      <div class="a-card">
        <div class="sk sk-heading"></div>
        <div v-for="row in 8" :key="row" class="sk sk-row"></div>
      </div>
    </template>
    <span class="a-sr-only">Daten werden aus dem Sheet geladen …</span>
  </div>
</template>

<style scoped>
.a-skeleton { display: flex; flex-direction: column; gap: 20px; }
.sk { border-radius: 8px; background: linear-gradient(90deg, var(--a-line) 0%, var(--a-line) 40%,
  color-mix(in srgb, var(--a-line) 50%, var(--a-surface)) 50%, var(--a-line) 60%, var(--a-line) 100%);
  background-size: 300% 100%; animation: sk-shimmer 1.6s ease-in-out infinite; }
.sk-title { width: 180px; height: 34px; }
.sk-heading { width: 40%; height: 20px; }
.sk-line { height: 14px; }
.sk-line.short { width: 60%; }
.sk-row { height: 36px; }
.sk-select { width: 320px; height: 44px; }
.sk-segments { width: 340px; height: 44px; border-radius: 10px; }
.sk-chart { height: 260px; }
.sk-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.sk-tile { height: 104px; border-radius: 12px; }
.sk-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; }
@keyframes sk-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
</style>
