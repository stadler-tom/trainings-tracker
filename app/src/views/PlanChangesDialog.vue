<script setup lang="ts">
// Asked when saving a training whose exercises differ from the day sheet: keep them for today only
// (default) or take them over into the plan. Set counts are never taken over.
defineProps<{ changes: string[]; day: string }>();
const emit = defineEmits<{ answer: [permanent: boolean] }>();
</script>

<template>
  <div class="backdrop">
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="plan-changes-title">
      <h2 id="plan-changes-title">Planänderungen heute</h2>
      <p class="muted">Du hast die Übungen von „{{ day }}“ in diesem Training geändert:</p>
      <ul>
        <li v-for="line in changes" :key="line">{{ line }}</li>
      </ul>
      <p class="muted small">„Nur heute“ lässt dein Tag-Blatt, wie es ist. „Dauerhaft“ übernimmt die Änderungen in den Plan, die Satzzahlen bleiben wie im Tag-Blatt.</p>
      <button class="big primary" @click="emit('answer', false)">Nur heute</button>
      <button class="big" @click="emit('answer', true)">Dauerhaft übernehmen</button>
    </section>
  </div>
</template>

<style scoped>
.backdrop { animation: backdrop-in 220ms ease-out; }
.sheet { animation: sheet-up 560ms var(--spring); box-shadow: 0 80px 0 var(--bg); }
@media (prefers-reduced-motion: reduce) { .sheet { animation: fade-in-only 200ms; } }
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 25;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgb(0 0 0 / 45%);
}
.sheet {
  width: 100%;
  max-width: 560px;
  max-height: 92vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 20px calc(env(safe-area-inset-bottom) + 20px);
  border-radius: 20px 20px 0 0;
  background: var(--bg);
}
h2 { margin: 0; font-size: 1.15rem; }
ul { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 4px; font-size: 1.05rem; }
</style>
