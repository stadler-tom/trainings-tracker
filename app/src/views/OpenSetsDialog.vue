<script setup lang="ts">
// Asked when saving while sets are still open (no reps): back to the training, to the first open set,
// or save anyway (open sets are not saved). Warm-up exercises are not listed.
import { openSetsText, type OpenExercise } from '../draft';

defineProps<{ open: OpenExercise[] }>();
const emit = defineEmits<{ answer: [saveAnyway: boolean] }>();
</script>

<template>
  <div class="backdrop">
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="open-sets-title">
      <h2 id="open-sets-title">Noch nicht alles eingetragen</h2>
      <ul>
        <li v-for="o in open" :key="o.index"><strong>{{ o.name }}</strong> – {{ openSetsText(o) }}</li>
      </ul>
      <p class="muted small">Offene Sätze werden nicht gespeichert. Machst du heute bewusst weniger, nimm den Satz über ⋯ → „− Satz“ weg.</p>
      <button class="big primary" @click="emit('answer', false)">Weiter trainieren</button>
      <button class="big" @click="emit('answer', true)">Trotzdem speichern</button>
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
