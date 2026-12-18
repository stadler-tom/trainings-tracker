<script setup lang="ts">
// Window "Übungen verwalten": every exercise with search and filter, edit inline, add new ones. No deleting:
// an exercise is switched off with "Aktiv", so the log keeps its history.
import { computed, ref } from 'vue';
import type { AnalysisData } from './analysis';
import ExerciseForm from './ExerciseForm.vue';
import PlanDialog from './PlanDialog.vue';

const props = defineProps<{ data: AnalysisData }>();
const emit = defineEmits<{ close: [] }>();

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
    .filter((e) => !text || e.name.toLowerCase().includes(text) || e.muscleGroup.toLowerCase().includes(text))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
});

function open(id: string) {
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
  <PlanDialog title="Übungen verwalten" wide @close="requestClose">
    <template #head>
      <button type="button" class="a-small-button" @click="requestClose">Schließen</button>
    </template>

    <div class="ex-bar">
      <input v-model="search" class="a-input ex-search" placeholder="Suchen nach Name oder Muskelgruppe …" aria-label="Übungen suchen" />
      <div v-glide class="a-segments" role="group" aria-label="Filter">
        <button v-for="f in FILTERS" :key="f.id" type="button" :aria-pressed="filter === f.id" @click="filter = f.id">{{ f.label }}</button>
      </div>
      <button type="button" class="a-small-button primary" @click="open('new')">+ Neue Übung</button>
    </div>
    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>

    <ExerciseForm v-if="editing === 'new'" :data="data" @close="closeForm" @dirty="formDirty = $event" />

    <div class="a-scroll">
      <table class="a-table ex-table">
        <thead>
          <tr><th>Übung</th><th>Muskelgruppe</th><th>Typ</th><th class="num">Wdh</th><th class="num">Sprung</th><th>Im Plan</th><th></th></tr>
        </thead>
        <tbody>
          <template v-for="e in list" :key="e.id">
            <tr :class="{ off: !e.active }">
              <td><strong>{{ e.name }}</strong><span v-if="!e.active" class="a-muted"> · inaktiv</span></td>
              <td>{{ e.muscleGroup }}</td>
              <td><span :class="{ 'plan-tag': e.type === 'Grundübung', 'plan-tag muted': e.type === 'Aufwärmen' }">{{ typeShort(e.type) }}</span></td>
              <td class="num">{{ e.type === 'Aufwärmen' ? '–' : `${e.repsMin}–${e.repsMax}` }}</td>
              <td class="num">{{ show(e.increment) }}</td>
              <td class="a-muted">{{ planned.get(e.id)?.join(', ') ?? '–' }}</td>
              <td class="num">
                <button type="button" class="a-icon-button" :aria-label="`${e.name} bearbeiten`" :title="`${e.name} bearbeiten`" @click="open(e.id)">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" /></svg>
                </button>
              </td>
            </tr>
            <tr v-if="editing === e.id" class="ex-edit-row">
              <td colspan="7"><ExerciseForm :data="data" :exercise="e" @close="closeForm" @dirty="formDirty = $event" /></td>
            </tr>
          </template>
          <tr v-if="!list.length"><td colspan="7" class="a-muted">Keine Übung gefunden.</td></tr>
        </tbody>
      </table>
    </div>
    <p class="a-note">Löschen gibt es nicht: Eine Übung, die du nicht mehr machst, auf „Aktiv“ aus. So bleibt ihr Verlauf im Log erhalten.</p>
  </PlanDialog>
</template>

<style scoped>
.ex-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.ex-search { flex: 1 1 220px; }
.ex-table tr.off td { color: var(--a-muted); }
.ex-edit-row td { border-top: 0; padding: 0 0 12px; }
.plan-tag { padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; color: var(--a-accent); background: color-mix(in srgb, var(--a-accent) 14%, var(--a-surface)); }
.plan-tag.muted { color: var(--a-muted); background: var(--a-line); }
</style>
