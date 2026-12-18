<script setup lang="ts">
// Window "Übungen verwalten": every exercise with search and filter, edit inline, add new ones.
// Deleting only for exercises without log entries; others are switched off with "Aktiv" and keep their history.
import { computed, ref } from 'vue';
import type { AnalysisData } from './analysis';
import type { Settings } from '../storage';
import { byMuscleGroup } from './planEdit';
import ExerciseForm from './ExerciseForm.vue';
import SearchExpand from './SearchExpand.vue';
import PlanDialog from './PlanDialog.vue';

const props = defineProps<{ data: AnalysisData; settings: Settings; origin?: { x: number; y: number } }>();
const emit = defineEmits<{ close: []; saved: [data: AnalysisData] }>();

type Filter = 'active' | 'inactive' | 'all';
const FILTERS: { id: Filter; label: string }[] = [{ id: 'active', label: 'Aktive' }, { id: 'inactive', label: 'Inaktive' }, { id: 'all', label: 'Alle' }];
const filter = ref<Filter>('active');
const search = ref('');
const editing = ref<string | null>(null);   // exercise id, 'new' for a new one
const formDirty = ref(false);
const message = ref('');

// days an exercise is planned on
const planned = computed(() => {
  const map = new Map<string, string[]>();
  for (const day of props.data.days) for (const id of day.exerciseIds) map.set(id, [...(map.get(id) ?? []), day.name]);
  return map;
});
const list = computed(() => {
  const text = search.value.trim().toLowerCase();
  return props.data.exercises
    .filter((e) => (filter.value === 'all' ? true : filter.value === 'active' ? e.active : !e.active))
    .filter((e) => !text || e.name.toLowerCase().includes(text) || e.muscleGroup.toLowerCase().includes(text));
});
// grouped by muscle group like the exercise list in the app: groups A–Z, inside a group the sheet order
const STAGGER_MAX = 20;   // rows after this one appear together, so a long list does not take seconds
const rows = computed(() => {
  const result: ({ kind: 'group'; key: string; name: string; count: number } | { kind: 'exercise' | 'edit'; key: string; exercise: typeof list.value[number] })[] = [];
  for (const [name, exercises] of byMuscleGroup(list.value)) {
    result.push({ kind: 'group', key: `g:${name}`, name, count: exercises.length });
    for (const e of exercises) {
      result.push({ kind: 'exercise', key: e.id, exercise: e });
      if (editing.value === e.id) result.push({ kind: 'edit', key: `edit:${e.id}`, exercise: e });
    }
  }
  return result;
});
const delay = (index: number) => ({ '--i': Math.min(index, STAGGER_MAX) });

function open(id: string) {
  // the pencil of the open exercise closes it again (with changes only via holding "Abbrechen")
  if (editing.value === id) {
    if (formDirty.value) message.value = 'Die Übung hat ungespeicherte Änderungen. Zum Verwerfen „Abbrechen“ gedrückt halten.';
    else closeForm();
    return;
  }
  if (editing.value && formDirty.value) {
    message.value = 'Erst die offene Übung speichern oder „Abbrechen“ gedrückt halten.';
    return;
  }
  message.value = '';
  formDirty.value = false;
  editing.value = id;
}
function closeForm() {
  editing.value = null;
  formDirty.value = false;
  message.value = '';
}
function requestClose() {
  if (formDirty.value) message.value = 'Eine Übung hat ungespeicherte Änderungen. Zum Verwerfen dort „Abbrechen“ gedrückt halten.';
  else emit('close');
}
const typeShort = (type: string) => (type === 'Grundübung' ? 'Grund' : type);
const show = (n: number) => String(n).replace('.', ',');
</script>

<template>
  <PlanDialog title="Übungen verwalten" wide :origin="origin" @close="requestClose">
    <template #head>
      <button type="button" class="a-small-button" @click="requestClose">Schließen</button>
    </template>

    <div class="ex-bar">
      <SearchExpand v-model="search" label="Übungen suchen" placeholder="Name oder Muskelgruppe …" />
      <div v-glide class="a-segments" role="group" aria-label="Filter">
        <button v-for="f in FILTERS" :key="f.id" type="button" :aria-pressed="filter === f.id" @click="filter = f.id">{{ f.label }}</button>
      </div>
      <button type="button" class="a-small-button primary" @click="open('new')">+ Neue Übung</button>
    </div>
    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>

    <Transition name="a-grow">
      <ExerciseForm v-if="editing === 'new'" class="ex-new" :data="data" :settings="settings" @close="closeForm" @dirty="formDirty = $event" @saved="emit('saved', $event)" />
    </Transition>

    <div class="a-scroll">
      <table class="a-table ex-table">
        <thead>
          <tr><th>Übung</th><th>Typ</th><th class="num">Wdh</th><th class="num">Sprung</th><th>Im Plan</th><th></th></tr>
        </thead>
        <!-- rows fade in one after the other, 50 ms apart -->
        <TransitionGroup tag="tbody" name="a-stagger" appear>
          <template v-for="(row, index) in rows" :key="row.key">
            <tr v-if="row.kind === 'group'" class="group" :style="delay(index)">
              <th colspan="6">{{ row.name }} <span class="a-muted ex-count">{{ row.count }}</span></th>
            </tr>
            <tr v-else-if="row.kind === 'exercise'" :class="{ off: !row.exercise.active }" :style="delay(index)">
              <td><strong>{{ row.exercise.name }}</strong><span v-if="!row.exercise.active" class="a-muted"> · inaktiv</span></td>
              <td><span :class="{ 'plan-tag': row.exercise.type === 'Grundübung', 'plan-tag muted': row.exercise.type === 'Aufwärmen' }">{{ typeShort(row.exercise.type) }}</span></td>
              <td class="num">{{ row.exercise.type === 'Aufwärmen' ? '–' : `${row.exercise.repsMin}–${row.exercise.repsMax}` }}</td>
              <td class="num">{{ show(row.exercise.increment) }}</td>
              <td class="a-muted">{{ planned.get(row.exercise.id)?.join(', ') ?? '–' }}</td>
              <td class="num">
                <button type="button" class="a-icon-button" :aria-expanded="editing === row.exercise.id" :aria-label="`${row.exercise.name} bearbeiten`" :title="`${row.exercise.name} bearbeiten`" @click="open(row.exercise.id)">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" /></svg>
                </button>
              </td>
            </tr>
            <tr v-else class="ex-edit-row" :style="delay(0)">
              <td colspan="6"><ExerciseForm :data="data" :settings="settings" :exercise="row.exercise" @close="closeForm" @dirty="formDirty = $event" @saved="emit('saved', $event)" /></td>
            </tr>
          </template>
          <tr v-if="!rows.length" key="empty"><td colspan="6" class="a-muted">Keine Übung gefunden.</td></tr>
        </TransitionGroup>
      </table>
    </div>
    <p class="a-note">Löschen geht nur bei Übungen ohne Einträge im Log. Eine Übung, die du nicht mehr machst, auf „Aktiv“ aus. So bleibt ihr Verlauf erhalten.</p>
  </PlanDialog>
</template>

<style scoped>
.ex-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.ex-table tr.off td { color: var(--a-muted); }
.ex-edit-row td { border-top: 0; padding: 0 0 12px; }
.ex-count { font-weight: 400; letter-spacing: 0; text-transform: none; margin-left: 6px; }
.plan-tag { padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; color: var(--a-accent); background: color-mix(in srgb, var(--a-accent) 14%, var(--a-surface)); }
.plan-tag.muted { color: var(--a-muted); background: var(--a-line); }
</style>
