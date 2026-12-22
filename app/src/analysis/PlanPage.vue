<script setup lang="ts">
// The training plan as set in the day sheets: one card per day, and the planned weekly sets per muscle group.
// In edit mode the windows change days, exercises and muscle groups in the sheet (script 1.12.0).
import { computed, ref } from 'vue';
import type { AnalysisData } from './analysis';
import { plannedSets } from './recap';
import DayDialog from './DayDialog.vue';
import { planMinutes } from './planEdit';
import ExercisesDialog from './ExercisesDialog.vue';
import MuscleGroupsDialog from './MuscleGroupsDialog.vue';
import type { Settings } from '../storage';
import { errorMessage, updateSettings } from '../api';
import ActionMenu from './ActionMenu.vue';
import { showToast } from './toast';

const props = defineProps<{ data: AnalysisData; settings: Settings }>();
const emit = defineEmits<{ open: [id: string]; updated: [data: AnalysisData] }>();

// edit mode: buttons for the windows
const editing = ref(false);
const dayDialog = ref<{ day?: string } | null>(null);   // open with day: edit that day, without: new day
const exercisesOpen = ref(false);
const groupsOpen = ref(false);
// the windows grow out of the button that opened them and shrink back into it
const origin = ref<{ x: number; y: number } | undefined>();
function from(event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  origin.value = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// progression for all exercises: sheet "Einstellungen", row "Gewicht pro Satz" (ja = dynamic double progression)
const PROGRESSIONS = [
  { label: 'Doppelte Progression', perSet: false, hint: 'Ein Gewicht für alle Sätze. Schafft der beste Satz das Wdh-Maximum und liegt keiner unter dem Minimum, wird es schwerer.' },
  { label: 'Dynamische doppelte Progression', perSet: true, hint: 'Jeder Satz hat sein eigenes Gewicht. Nur der Satz am Wdh-Maximum wird schwerer.' },
];
const perSet = computed(() => props.data.settings.perSetWeight === 'ja');
const progressionItems = computed(() => PROGRESSIONS.map((p) => ({ label: p.label, hint: p.hint, checked: p.perSet === perSet.value })));
const savingProgression = ref(false);
async function chooseProgression(index: number) {
  const choice = PROGRESSIONS[index];
  if (choice.perSet === perSet.value || savingProgression.value) return;
  savingProgression.value = true;
  try {
    await updateSettings(props.settings, { perSetWeight: choice.perSet ? 'ja' : 'nein' });
    emit('updated', { ...props.data, settings: { ...props.data.settings, perSetWeight: choice.perSet ? 'ja' : 'nein' } });
    showToast(`${choice.label} gespeichert`);
  } catch (error) {
    showToast(`Nicht gespeichert: ${errorMessage(error)}`);
  } finally {
    savingProgression.value = false;
  }
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const exercises = computed(() => new Map(props.data.exercises.map((e) => [e.id, e])));
const firstWeekday = (weekdays?: number[]) => Math.min(8, ...(weekdays ?? []).filter((n) => n >= 1 && n <= 7));

// days in week order (earliest weekday from the day sheet), days without a weekday last in tab order
const days = computed(() => [...props.data.days]
  .sort((a, b) => firstWeekday(a.weekdays) - firstWeekday(b.weekdays))
  .map((day) => {
    const slots = day.slots ?? day.exerciseIds.map((id) => ({ id, sets: 0, superset: false }));
    const rows = slots.map((slot, index) => {
      const exercise = exercises.value.get(slot.id);
      // a superset links a slot with the next one; both rows are marked
      const inSuperset = Boolean(slot.superset && index < slots.length - 1) || Boolean(index > 0 && slots[index - 1].superset);
      return {
        id: slot.id,
        name: exercise?.name ?? slot.id,
        group: exercise?.muscleGroup ?? '',
        type: exercise?.type ?? '',
        reps: exercise && exercise.type !== 'Aufwärmen' ? `${exercise.repsMin}–${exercise.repsMax}` : '',
        sets: slot.sets,
        inSuperset,
      };
    });
    const workingSets = rows.filter((r) => r.type !== 'Aufwärmen').reduce((sum, r) => sum + r.sets, 0);
    const allSets = rows.reduce((sum, r) => sum + r.sets, 0);
    const weekdays = (day.weekdays ?? []).filter((n) => n >= 1 && n <= 7).map((n) => WEEKDAYS[n - 1]).join(', ');
    return { name: day.name, weekdays, rows, workingSets, minutes: planMinutes(allSets) };
  }));

const hasSets = computed(() => props.data.days.some((d) => d.slots?.length));

// planned working sets per muscle group and day (warm-up does not count), against Min–Max from the sheet
const matrix = computed(() => {
  const plan = plannedSets(props.data);
  const groups = props.data.muscleGroups.map((g) => g.name);
  for (const name of plan.keys()) if (!groups.includes(name)) groups.push(name);
  return groups.map((name) => {
    const target = props.data.muscleGroups.find((g) => g.name === name);
    const perDay = days.value.map((day) => day.rows.filter((r) => r.group === name && r.type !== 'Aufwärmen').reduce((s, r) => s + r.sets, 0));
    const total = plan.get(name) ?? 0;
    const min = target?.setsMin ?? null;
    const max = target?.setsMax ?? null;
    const state = min === null ? '' : total < min ? 'low' : max !== null && total > max ? 'high' : 'ok';
    return { name, perDay, total, min, max, state };
  });
});
</script>

<template>
  <div class="plan-title">
    <h1>Plan</h1>
    <div class="plan-actions">
      <template v-if="editing">
        <ActionMenu label="Progression" :text="PROGRESSIONS.find((p) => p.perSet === perSet)!.label" :items="progressionItems" @select="chooseProgression" />
        <button type="button" class="a-small-button" @click="from($event); dayDialog = {}">+ Neuer Trainingstag</button>
        <button type="button" class="a-small-button" @click="from($event); exercisesOpen = true">Übungen verwalten</button>
        <button type="button" class="a-small-button" @click="from($event); groupsOpen = true">Muskelgruppen verwalten</button>
        <button type="button" class="a-small-button primary" @click="editing = false">Bearbeiten beenden</button>
      </template>
      <button v-else type="button" class="a-icon-button" aria-label="Plan bearbeiten" @click="editing = true">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" /></svg>
      </button>
    </div>
  </div>
  <p v-if="!hasSets" class="a-note">Satzzahlen gibt es erst mit Script 1.8.0 oder neuer.</p>

  <div class="plan-days">
    <section v-for="day in days" :key="day.name" class="a-card">
      <div class="plan-head">
        <div>
          <h2>{{ day.name }}</h2>
          <span class="a-muted plan-meta">
            <template v-if="day.weekdays">{{ day.weekdays }} · </template>{{ day.rows.length }} Übungen · {{ day.workingSets }} Sätze · ca. {{ day.minutes }} min
          </span>
        </div>
        <button type="button" class="a-icon-button" :aria-label="`${day.name} bearbeiten`" @click="from($event); dayDialog = { day: day.name }">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" /></svg>
        </button>
      </div>
      <p v-if="!day.rows.length" class="a-note">Noch keine Übungen eingetragen.</p>
      <table v-else class="a-table plan-table">
        <tbody>
          <tr v-for="(row, index) in day.rows" :key="index" :class="{ superset: row.inSuperset }">
            <td class="plan-index a-muted">{{ index + 1 }}</td>
            <td>
              <button type="button" class="a-link" @click="emit('open', row.id)">{{ row.name }}</button>
              <span v-if="row.type === 'Grundübung'" class="plan-tag">Grund</span>
              <span v-else-if="row.type === 'Aufwärmen'" class="plan-tag muted">Aufwärmen</span>
              <div class="a-note">{{ row.group }}<template v-if="row.inSuperset"> · Supersatz</template></div>
            </td>
            <td class="num a-muted plan-reps">{{ row.reps }}</td>
            <td class="num plan-sets">{{ row.sets ? `${row.sets}×` : '' }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>

  <section v-if="hasSets" class="a-card">
    <h2>Wochensätze laut Plan</h2>
    <div class="a-scroll">
      <table class="a-table">
        <thead>
          <tr>
            <th>Muskelgruppe</th>
            <th v-for="day in days" :key="day.name" class="num">{{ day.name }}</th>
            <th class="num">Woche</th>
            <th class="num">Ziel</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in matrix" :key="g.name">
            <td>{{ g.name }}</td>
            <td v-for="(sets, i) in g.perDay" :key="i" class="num" :class="{ 'a-muted': !sets }">{{ sets || '·' }}</td>
            <td class="num plan-total">{{ g.total }}</td>
            <td class="num a-muted">{{ g.min !== null && g.max !== null ? `${g.min}–${g.max}` : '–' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="a-note">Ziel aus dem Blatt Muskelgruppen. Aufwärmen zählt nicht. Jeder Tag zählt einmal pro Woche.</p>
  </section>
  <Transition name="a-pop">
    <DayDialog v-if="dayDialog" :data="data" :settings="settings" :day="dayDialog.day" :origin="origin" @close="dayDialog = null" @saved="emit('updated', $event)" />
  </Transition>
  <Transition name="a-pop">
    <ExercisesDialog v-if="exercisesOpen" :data="data" :settings="settings" :origin="origin" @close="exercisesOpen = false" @saved="emit('updated', $event)" />
  </Transition>
  <Transition name="a-pop">
    <MuscleGroupsDialog v-if="groupsOpen" :data="data" :settings="settings" :origin="origin" @close="groupsOpen = false" @saved="emit('updated', $event)" />
  </Transition>
</template>

<style scoped>
h1, h2 { margin: 0; }
.plan-days { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; }
.plan-title { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.plan-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.plan-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.plan-head h2 { margin-bottom: 2px; }
.plan-meta { font-size: 13px; }
.a-icon-button { flex-shrink: 0; cursor: pointer; color: var(--a-text); }
.plan-table { table-layout: fixed; }
.plan-index { width: 22px; }
.plan-reps { width: 64px; }
.plan-sets { width: 40px; font-weight: 700; }
.plan-tag { margin-left: 6px; padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600;
  color: var(--a-accent); background: color-mix(in srgb, var(--a-accent) 14%, var(--a-surface)); }
.plan-tag.muted { color: var(--a-muted); background: var(--a-line); }
tr.superset td { background: color-mix(in srgb, var(--a-record) 10%, var(--a-surface)); }
tr.superset td:first-child { box-shadow: inset 3px 0 0 var(--a-record); }
.plan-total { font-weight: 700; }
</style>
