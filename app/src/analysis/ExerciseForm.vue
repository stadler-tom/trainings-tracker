<script setup lang="ts">
// All columns of sheet "Übungen" for one exercise; empty for a new one. Saving needs script 1.12.0.
import { computed, ref } from 'vue';
import type { Exercise } from '../api';
import type { AnalysisData } from './analysis';
import { EXERCISE_TYPES, exerciseErrors, formOf, sameForm, WEIGHT_TYPES } from './planEdit';
import HoldButton from './HoldButton.vue';

const props = defineProps<{ data: AnalysisData; exercise?: Exercise }>();
const emit = defineEmits<{ close: []; dirty: [value: boolean] }>();

const start = formOf(props.exercise, props.data.muscleGroups[0]?.name ?? '');
const form = ref({ ...start });
const tried = ref(false);
const message = ref('');

const errors = computed(() => exerciseErrors(form.value, props.data.exercises, props.exercise?.id));
const dirty = computed(() => !sameForm(form.value, start));
const show = (field: keyof typeof errors.value) => (tried.value ? errors.value[field] : '');

function save() {
  tried.value = true;
  if (Object.keys(errors.value).length) return;
  message.value = 'Speichern kommt mit Script 1.12.0. Bis dahin änderst du Übungen im Blatt „Übungen“.';
}
</script>

<template>
  <div class="ex-form" @input="emit('dirty', dirty)" @change="emit('dirty', dirty)">
    <div class="ex-title">{{ exercise ? `${exercise.name} bearbeiten` : 'Neue Übung' }}</div>
    <div class="ex-grid">
      <label class="a-field wide2"><span class="a-label">Name</span><input v-model="form.name" class="a-input" maxlength="60" />
        <span v-if="show('name')" class="a-field-error">{{ show('name') }}</span></label>
      <label class="a-field"><span class="a-label">Muskelgruppe</span>
        <select v-model="form.muscleGroup" class="a-input"><option v-for="g in data.muscleGroups" :key="g.name">{{ g.name }}</option></select>
        <span v-if="show('muscleGroup')" class="a-field-error">{{ show('muscleGroup') }}</span></label>
      <label class="a-field"><span class="a-label">Typ</span>
        <select v-model="form.type" class="a-input"><option v-for="t in EXERCISE_TYPES" :key="t">{{ t }}</option></select></label>
      <label class="a-field"><span class="a-label">Wdh-Min</span><input v-model="form.repsMin" class="a-input" inputmode="numeric" :disabled="form.type === 'Aufwärmen'" />
        <span v-if="show('repsMin')" class="a-field-error">{{ show('repsMin') }}</span></label>
      <label class="a-field"><span class="a-label">Wdh-Max</span><input v-model="form.repsMax" class="a-input" inputmode="numeric" :disabled="form.type === 'Aufwärmen'" />
        <span v-if="show('repsMax')" class="a-field-error">{{ show('repsMax') }}</span></label>
      <label class="a-field"><span class="a-label">Gewichtssprung kg</span><input v-model="form.increment" class="a-input" inputmode="decimal" />
        <span v-if="show('increment')" class="a-field-error">{{ show('increment') }}</span></label>
      <label class="a-field"><span class="a-label">Gewichtsart</span>
        <select v-model="form.weightType" class="a-input"><option v-for="t in WEIGHT_TYPES" :key="t">{{ t }}</option></select></label>
      <label class="a-field"><span class="a-label">Stangengewicht kg</span><input v-model="form.barWeight" class="a-input" inputmode="decimal" placeholder="leer = ohne" />
        <span v-if="show('barWeight')" class="a-field-error">{{ show('barWeight') }}</span></label>
      <label class="a-field wide3"><span class="a-label">Gerätenotiz</span><input v-model="form.note" class="a-input" placeholder="z. B. Sitz 4" /></label>
      <label class="a-check"><input v-model="form.active" type="checkbox" /> Aktiv (in Auswahllisten)</label>
    </div>
    <p v-if="form.type === 'Aufwärmen'" class="a-note">Aufwärmen hat kein Steigerungsziel und zählt nicht bei Wochensätzen.</p>
    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>
    <div class="a-dialog-buttons end">
      <HoldButton v-if="dirty" label="Abbrechen" hint="Gedrückt halten, um die Änderungen zu verwerfen" @confirm="emit('close')" />
      <button v-else type="button" class="a-small-button" @click="emit('close')">Abbrechen</button>
      <button type="button" class="a-small-button primary" @click="save">Speichern</button>
    </div>
  </div>
</template>

<style scoped>
.ex-form { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-radius: 12px; background: var(--a-bg); }
.ex-title { font-weight: 700; }
.ex-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 12px; align-items: start; }
.wide2 { grid-column: span 2; }
.wide3 { grid-column: span 3; }
@media (max-width: 700px) { .ex-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wide3 { grid-column: span 2; } }
</style>
