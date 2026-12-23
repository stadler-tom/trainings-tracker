<script setup lang="ts">
// All columns of sheet "Übungen" for one exercise; empty for a new one. Saves through script 1.12.0.
// Switching off an exercise that is still planned asks first and then takes it out of those days.
// Deleting is only offered for an exercise without entries in the log; the log is never changed.
import { computed, ref } from 'vue';
import { deleteExercise, errorMessage, saveExercise, type Exercise } from '../api';
import type { Settings } from '../storage';
import type { AnalysisData } from './analysis';
import { EXERCISE_TYPES, exerciseErrors, exerciseInput, formOf, sameForm, scriptTooOld, WEIGHT_TYPES } from './planEdit';
import HoldButton from './HoldButton.vue';
import ToggleSwitch from './ToggleSwitch.vue';
import { showToast } from './toast';

const props = defineProps<{ data: AnalysisData; settings: Settings; exercise?: Exercise }>();
const emit = defineEmits<{ close: []; dirty: [value: boolean]; saved: [data: AnalysisData] }>();

const start = formOf(props.exercise, props.data.muscleGroups[0]?.name ?? '');
const form = ref({ ...start });
const tried = ref(false);
const message = ref('');
const busy = ref(false);
const saveState = ref<'idle' | 'busy' | 'done'>('idle');
const DONE_MS = 550;
const confirmRemove = ref<string[] | null>(null);   // days to take it out of, shown before switching off

const plannedOn = computed(() => (props.exercise ? props.data.days.filter((d) => d.exerciseIds.includes(props.exercise!.id)).map((d) => d.name) : []));
const loggedSets = computed(() => (props.exercise ? props.data.log.filter((r) => r[2] === props.exercise!.id).length : 0));

const errors = computed(() => exerciseErrors(form.value, props.data.exercises, props.exercise?.id));
const dirty = computed(() => !sameForm(form.value, start));
const show = (field: keyof typeof errors.value) => (tried.value ? errors.value[field] : '');

async function run(action: () => Promise<AnalysisData>, done: string, tick: boolean) {
  const old = scriptTooOld(props.data.apiVersion);
  if (old) { message.value = old; return; }
  busy.value = true;
  if (tick) saveState.value = 'busy';
  message.value = '';
  try {
    const data = await action();
    if (tick) {
      saveState.value = 'done';
      await new Promise((resolve) => setTimeout(resolve, DONE_MS));
    }
    emit('saved', data);
    showToast(done);
    emit('close');
  } catch (error) {
    message.value = errorMessage(error);
    saveState.value = 'idle';
  } finally {
    busy.value = false;
  }
}
function save(removeFromDays = false) {
  tried.value = true;
  if (Object.keys(errors.value).length || busy.value) return;
  if (!removeFromDays && props.exercise?.active && !form.value.active && plannedOn.value.length) {
    confirmRemove.value = plannedOn.value;
    return;
  }
  confirmRemove.value = null;
  run(() => saveExercise(props.settings, { ...exerciseInput(form.value, props.exercise?.id), removeFromDays }),
    props.exercise ? 'Übung gespeichert' : 'Übung angelegt', true);
}
function remove() {
  if (props.exercise && !busy.value) run(() => deleteExercise(props.settings, props.exercise!.id), 'Übung gelöscht', false);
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
      <ToggleSwitch v-model="form.active" label="Aktiv (in Auswahllisten)" />
    </div>
    <p v-if="form.type === 'Aufwärmen'" class="a-note">Aufwärmen hat kein Steigerungsziel und zählt nicht bei Wochensätzen.</p>
    <div v-if="confirmRemove" class="plan-message ex-confirm" role="alert">
      <span><strong>{{ form.name }}</strong> steht noch in {{ confirmRemove.join(', ') }}. Beim Deaktivieren wird sie dort entfernt.</span>
      <span class="a-dialog-buttons">
        <button type="button" class="a-small-button" @click="confirmRemove = null">Zurück</button>
        <button type="button" class="a-small-button primary" :disabled="busy" @click="save(true)">Deaktivieren und entfernen</button>
      </span>
    </div>
    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>
    <div class="ex-foot">
      <span class="ex-foot-left">
        <template v-if="exercise">
          <HoldButton v-if="!loggedSets" label="Übung löschen" hint="Gedrückt halten, um die Übung zu löschen. Sie wird auch aus allen Tagen genommen." @confirm="remove" />
          <span v-else class="a-note">{{ loggedSets }} Sätze im Log: nicht löschbar. Deaktivieren behält den Verlauf.</span>
        </template>
      </span>
      <span class="a-dialog-buttons">
        <HoldButton v-if="dirty" label="Abbrechen" hint="Gedrückt halten, um die Änderungen zu verwerfen" @confirm="emit('close')" />
        <button v-else type="button" class="a-small-button" @click="emit('close')">Abbrechen</button>
        <HoldButton primary :state="saveState" action="saveExercise" label="Speichern" hint="Gedrückt halten zum Speichern" @confirm="save()" />
      </span>
    </div>
  </div>
</template>

<style scoped>
.ex-form { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-radius: 12px; background: var(--a-bg); }
.ex-title { font-weight: 700; }
.ex-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.ex-foot-left { display: flex; align-items: center; gap: 10px; }
.ex-confirm { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.ex-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 12px; align-items: start; }
.wide2 { grid-column: span 2; }
.wide3 { grid-column: span 3; }
@media (max-width: 700px) { .ex-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wide3 { grid-column: span 2; } }
</style>
