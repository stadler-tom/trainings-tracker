<script setup lang="ts">
// Plate calculator (section 4.7) and warm-up sets (section 4.8) as an overlay in the training.
import { computed } from 'vue';
import type { Exercise } from '../api';
import { formatNumber, platesPerSide, warmUpSets } from '../training';
import PlateDiagram from './PlateDiagram.vue';

const props = defineProps<{ exercise: Exercise; kg: number | null; targetKg: number | null; plates: number[] }>();
const emit = defineEmits<{ close: [] }>();

const bar = computed(() => props.exercise.barWeight);

/** Plates of one side as text, e.g. "25 + 15 + 2,5". */
function sideText(total: number): string {
  if (bar.value == null) return '';
  const load = platesPerSide(total, bar.value, props.plates);
  if (load.missing < 0) return `leichter als die Stange (${formatNumber(bar.value)} kg)`;
  const side = load.perSide.length ? load.perSide.map(formatNumber).join(' + ') : 'keine Scheiben';
  return load.missing === 0 ? side : `${side} · ${formatNumber(load.missing)} kg fehlen`;
}

/** Plates of one side for the diagram; null without a bar or below the bar weight. */
function sidePlates(total: number): number[] | null {
  if (bar.value == null) return null;
  const load = platesPerSide(total, bar.value, props.plates);
  return load.missing < 0 ? null : load.perSide;
}

const warmUp = computed(() => warmUpSets(props.exercise, props.targetKg));
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <section class="sheet card" role="dialog" aria-modal="true">
      <div class="bar">
        <h2>{{ exercise.name }}</h2>
        <button class="ghost" @click="emit('close')">Schließen</button>
      </div>

      <p v-if="bar != null" class="muted small">{{ bar > 0 ? `${formatNumber(bar)}-kg-Stange` : 'Ohne Stange' }} · Scheiben je Seite</p>

      <!-- in the order of the gym: warm-up sets first, the working set last and highlighted -->
      <template v-if="exercise.type === 'Grundübung'">
        <p v-if="!warmUp.length" class="muted">Erst nach der ersten Einheit gibt es ein Ziel-Gewicht und damit Aufwärmsätze.</p>
        <div v-for="(set, index) in warmUp" :key="index" class="set-row">
          <div>
            <strong>{{ formatNumber(set.kg) }} kg × {{ set.reps }}</strong>
            <span v-if="bar != null" class="muted small side">{{ sideText(set.kg) }}</span>
          </div>
          <PlateDiagram v-if="sidePlates(set.kg)" :plates="sidePlates(set.kg)!" :bar-kg="bar!" :height="64" />
        </div>
      </template>

      <div v-if="kg != null" class="work set-row">
        <div>
          <span class="work-label">Arbeitssatz</span>
          <strong class="work-kg">{{ formatNumber(kg) }} kg</strong>
          <span v-if="bar != null" class="muted small side">{{ sideText(kg) }}</span>
        </div>
        <PlateDiagram v-if="sidePlates(kg)" :plates="sidePlates(kg)!" :bar-kg="bar!" :height="86" />
      </div>
      <p v-else-if="bar != null" class="muted">Zuerst ein Gewicht eintragen.</p>

      <p v-if="exercise.type === 'Grundübung' && warmUp.length" class="muted small">Aufwärmen ist nur ein Vorschlag, wird nicht gespeichert.</p>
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
  background: rgb(0 0 0 / 45%);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  z-index: 10;
}
.sheet {
  width: 100%;
  max-width: 560px;
  max-height: 85vh;
  overscroll-behavior: contain;   /* the page behind does not scroll along */
  overflow-y: auto;
  border-radius: var(--radius) var(--radius) 0 0;
  padding-bottom: calc(env(safe-area-inset-bottom) + 16px);
  background: var(--bg);
}
p { margin: 0; }
.set-row { display: grid; grid-template-columns: 108px minmax(0, 1fr); gap: 10px; align-items: center;
  padding: 8px 0; border-top: 1px solid var(--surface); }
.set-row > div:first-child { display: flex; flex-direction: column; }
.side { margin-top: 2px; }
.work { border: 1px solid var(--done); border-radius: var(--radius); padding: 10px;
  background: color-mix(in srgb, var(--done) 14%, var(--bg)); }
.work-label { font-size: 0.8rem; font-weight: 600; color: var(--done); }
.work-kg { font-size: 1.2rem; }
</style>
