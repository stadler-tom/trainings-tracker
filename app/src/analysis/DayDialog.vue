<script setup lang="ts">
// Window "Neuer Trainingstag", also used to edit a day (pencil on the day card).
// Saving needs script 1.12.0; until then it shows a notice and changes nothing.
import { computed, ref } from 'vue';
import type { AnalysisData } from './analysis';
import { moveItem } from '../draft';
import { dayNameError, NEW_SLOT_SETS, SETS_MAX, SETS_MIN } from './planEdit';
import ActionMenu from './ActionMenu.vue';
import HoldButton from './HoldButton.vue';
import PlanDialog from './PlanDialog.vue';
import SearchExpand from './SearchExpand.vue';

const props = defineProps<{ data: AnalysisData; day?: string; origin?: { x: number; y: number } }>();
const emit = defineEmits<{ close: [] }>();

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MINUTES_PER_SET = 2.5;
const MINUTES_EXTRA = 10;

interface Row { id: string; sets: number; superset: boolean }
const existing = props.day ? props.data.days.find((d) => d.name === props.day) : undefined;
const startRows = (): Row[] => (existing?.slots ?? existing?.exerciseIds.map((id) => ({ id, sets: NEW_SLOT_SETS })) ?? [])
  .map((s) => ({ id: s.id, sets: s.sets || NEW_SLOT_SETS, superset: Boolean((s as { superset?: boolean }).superset) }));
const start = { name: existing?.name ?? '', weekdays: [...(existing?.weekdays ?? [])].sort(), rows: startRows() };

const name = ref(start.name);
const weekdays = ref<number[]>([...start.weekdays]);
const rows = ref<Row[]>(startRows());
const search = ref('');
const message = ref('');
const nameTouched = ref(false);

const exercises = computed(() => new Map(props.data.exercises.map((e) => [e.id, e])));
const nameError = computed(() => dayNameError(name.value, props.data.days.map((d) => d.name), existing?.name));
const dirty = computed(() => name.value !== start.name || JSON.stringify([...weekdays.value].sort()) !== JSON.stringify(start.weekdays)
  || JSON.stringify(rows.value) !== JSON.stringify(start.rows));
const workingSets = computed(() => rows.value.filter((r) => exercises.value.get(r.id)?.type !== 'Aufwärmen').reduce((s, r) => s + r.sets, 0));
const minutes = computed(() => Math.round(rows.value.reduce((s, r) => s + r.sets, 0) * MINUTES_PER_SET + MINUTES_EXTRA));

// search: active exercises not yet in the day, by name or muscle group
const matches = computed(() => {
  const text = search.value.trim().toLowerCase();
  if (!text) return [];
  return props.data.exercises
    .filter((e) => e.active && !rows.value.some((r) => r.id === e.id))
    .filter((e) => e.name.toLowerCase().includes(text) || e.muscleGroup.toLowerCase().includes(text))
    .slice(0, 8);
});

function toggleWeekday(n: number) {
  weekdays.value = weekdays.value.includes(n) ? weekdays.value.filter((w) => w !== n) : [...weekdays.value, n];
}
function add(id: string) {
  rows.value.push({ id, sets: NEW_SLOT_SETS, superset: false });
  search.value = '';
}
function addFirst() {
  if (matches.value.length) add(matches.value[0].id);
}
function sets(index: number, delta: number) {
  const row = rows.value[index];
  row.sets = Math.min(SETS_MAX, Math.max(SETS_MIN, row.sets + delta));
}
function rowMenu(index: number) {
  const last = index === rows.value.length - 1;
  return [
    { label: '↑ Nach oben', disabled: index === 0 },
    { label: '↓ Nach unten', disabled: last },
    { label: rows.value[index].superset ? '🔗 Supersatz lösen' : '🔗 Mit nächster als Supersatz', disabled: last },
    { label: '✕ Aus dem Tag entfernen', danger: true },
  ];
}
function rowAction(index: number, action: number) {
  if (action === 0) moveItem(rows.value, index, -1);
  if (action === 1) moveItem(rows.value, index, 1);
  if (action === 2) rows.value[index].superset = !rows.value[index].superset;
  if (action === 3) {
    if (index > 0 && !rows.value[index].superset) rows.value[index - 1].superset = false;
    rows.value.splice(index, 1);
  }
  if (rows.value.length) rows.value[rows.value.length - 1].superset = false;
}
const inSuperset = (index: number) => rows.value[index].superset || (index > 0 && rows.value[index - 1].superset);

function save() {
  nameTouched.value = true;
  if (nameError.value) return;
  message.value = 'Speichern kommt mit Script 1.12.0. Bis dahin legst du Tage im Sheet an.';
}
function requestClose() {
  if (dirty.value) message.value = 'Du hast ungespeicherte Änderungen. Zum Verwerfen „Abbrechen“ gedrückt halten.';
  else emit('close');
}
</script>

<template>
  <PlanDialog :origin="origin" :title="existing ? `${existing.name} bearbeiten` : 'Neuer Trainingstag'" @close="requestClose">
    <label class="a-field">
      <span class="a-label">Name (wird der Reiter im Sheet)</span>
      <input v-model="name" class="a-input" maxlength="50" placeholder="z. B. Arme" @blur="nameTouched = true" />
      <span v-if="nameTouched && nameError" class="a-field-error">{{ nameError }}</span>
    </label>

    <div class="a-field">
      <span class="a-label">Wochentage</span>
      <div class="day-weekdays" role="group" aria-label="Wochentage">
        <button v-for="(w, i) in WEEKDAYS" :key="w" type="button" :aria-pressed="weekdays.includes(i + 1)" @click="toggleWeekday(i + 1)">{{ w }}</button>
      </div>
    </div>

    <div class="a-field">
      <span class="a-label">Übungen</span>
      <p v-if="!rows.length" class="a-note">Noch keine Übung. Unten suchen und hinzufügen.</p>
      <div v-for="(row, index) in rows" :key="row.id" class="day-row" :class="{ superset: inSuperset(index) }">
        <span class="a-muted">{{ index + 1 }}</span>
        <div>
          <div class="day-name">{{ exercises.get(row.id)?.name ?? row.id }}</div>
          <div class="a-note">{{ exercises.get(row.id)?.muscleGroup }}<template v-if="inSuperset(index)"> · Supersatz</template></div>
        </div>
        <div class="day-sets">
          <button type="button" class="a-icon-button small" :aria-label="`Weniger Sätze: ${exercises.get(row.id)?.name}`" :disabled="row.sets <= SETS_MIN" @click="sets(index, -1)">−</button>
          <strong>{{ row.sets }}×</strong>
          <button type="button" class="a-icon-button small" :aria-label="`Mehr Sätze: ${exercises.get(row.id)?.name}`" :disabled="row.sets >= SETS_MAX" @click="sets(index, 1)">+</button>
        </div>
        <ActionMenu :label="`${exercises.get(row.id)?.name}: mehr`" :items="rowMenu(index)" @select="rowAction(index, $event)" />
      </div>
      <div class="day-search">
        <div class="day-search-row">
          <SearchExpand v-model="search" label="Übung suchen" placeholder="Übung suchen und hinzufügen …" @enter="addFirst" />
          <span v-if="!search" class="a-muted day-search-hint">Übung hinzufügen</span>
        </div>
        <ul v-if="matches.length" class="day-matches" role="listbox">
          <li v-for="e in matches" :key="e.id"><button type="button" @click="add(e.id)">{{ e.name }} <span class="a-muted">· {{ e.muscleGroup }}</span></button></li>
        </ul>
        <p v-else-if="search.trim()" class="a-note">Keine passende aktive Übung. Über „Übungen verwalten“ neu anlegen.</p>
      </div>
    </div>

    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>

    <template #foot>
      <span class="a-muted">{{ rows.length }} Übungen · {{ workingSets }} Sätze · ca. {{ minutes }} min</span>
      <span class="a-dialog-buttons">
        <HoldButton v-if="dirty" label="Abbrechen" hint="Gedrückt halten, um die Änderungen zu verwerfen" @confirm="emit('close')" />
        <button v-else type="button" class="a-small-button" @click="emit('close')">Abbrechen</button>
        <button type="button" class="a-small-button primary" @click="save">{{ existing ? 'Tag speichern' : 'Tag anlegen' }}</button>
      </span>
    </template>
  </PlanDialog>
</template>

<style scoped>
.day-weekdays { display: flex; gap: 6px; flex-wrap: wrap; }
.day-weekdays button { min-width: 44px; min-height: 36px; border-radius: 999px; border: 1px solid var(--a-line2); background: var(--a-surface); font-size: 14px; cursor: pointer; }
.day-weekdays button[aria-pressed='true'] { background: var(--a-accent); border-color: var(--a-accent); color: var(--a-surface); font-weight: 700; }
.day-row { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 6px 8px; border-top: 1px solid var(--a-line); border-radius: 6px; }
.day-row.superset { background: color-mix(in srgb, var(--a-record) 10%, var(--a-surface)); box-shadow: inset 3px 0 0 var(--a-record); }
.day-name { font-weight: 600; }
.day-sets { display: flex; align-items: center; gap: 6px; }
.day-sets strong { min-width: 28px; text-align: center; }
.day-search { position: relative; margin-top: 8px; }
.day-search-row { display: flex; align-items: center; gap: 10px; }
.day-search-hint { font-size: 14px; pointer-events: none; }
.day-matches { list-style: none; margin: 4px 0 0; padding: 4px; border: 1px solid var(--a-line2); border-radius: 10px; background: var(--a-surface); }
.day-matches button { width: 100%; min-height: 38px; padding: 0 10px; border: 0; border-radius: 8px; background: none; text-align: left; font-size: 14px; cursor: pointer; }
.day-matches button:hover, .day-matches button:focus-visible { background: var(--a-line); outline: none; }
</style>
