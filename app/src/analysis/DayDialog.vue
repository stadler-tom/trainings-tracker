<script setup lang="ts">
// Window "Neuer Trainingstag", also used to edit a day (pencil on the day card). Saves through script 1.12.0;
// with an older script it shows a notice and changes nothing.
import { computed, nextTick, ref, watch } from 'vue';
import type { AnalysisData } from './analysis';
import { deleteDay, errorMessage, saveDay } from '../api';
import { showToast } from './toast';
import { useRowDrag } from './rowDrag';
import type { Settings } from '../storage';
import { moveItem } from '../draft';
import { byMuscleGroup, dayNameError, planMinutes, NEW_SLOT_SETS, scriptTooOld, SETS_MAX, SETS_MIN, SLOTS_MAX, WEEKDAYS_MAX } from './planEdit';
import ActionMenu from './ActionMenu.vue';
import HoldButton from './HoldButton.vue';
import PlanDialog from './PlanDialog.vue';
import SearchExpand from './SearchExpand.vue';
import { normalize, searchItems } from './search';

const props = defineProps<{ data: AnalysisData; settings: Settings; day?: string; origin?: { x: number; y: number } }>();
const emit = defineEmits<{ close: []; saved: [data: AnalysisData] }>();

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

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
const busy = ref(false);
const saveState = ref<'idle' | 'busy' | 'done'>('idle');
const DONE_MS = 550;   // the green tick stays this long before the window closes

const exercises = computed(() => new Map(props.data.exercises.map((e) => [e.id, e])));
const nameError = computed(() => dayNameError(name.value, props.data.days.map((d) => d.name), existing?.name));
const dirty = computed(() => name.value !== start.name || JSON.stringify([...weekdays.value].sort()) !== JSON.stringify(start.weekdays)
  || JSON.stringify(rows.value) !== JSON.stringify(start.rows));
const workingSets = computed(() => rows.value.filter((r) => exercises.value.get(r.id)?.type !== 'Aufwärmen').reduce((s, r) => s + r.sets, 0));
const minutes = computed(() => planMinutes(rows.value.reduce((s, r) => s + r.sets, 0)));

// exercise picker: the unrolled search shows a dropdown with all active exercises that are not in the day yet,
// grouped by muscle group; typing filters by name or muscle group
const pickerOpen = ref(false);
const active = ref(0);
const pickerList = ref<HTMLElement | null>(null);
const pill = ref<{ top: number; height: number } | null>(null);
const candidates = computed(() => {
  const pool = props.data.exercises
    .filter((e) => e.active && !rows.value.some((r) => r.id === e.id));
  return searchItems(pool, search.value, (e) => [e.name, e.muscleGroup]);   // forgiving, best match first
});
// index: position among the exercises (keyboard); order: position among all rows incl. headings (stagger)
const groups = computed(() => {
  let index = 0;
  let order = 0;
  return byMuscleGroup(candidates.value, normalize(search.value) !== '').map(([group, list]) => ({
    group, order: order++, items: list.map((e) => ({ e, index: index++, order: order++ })),
  }));
});
// right after opening, headings and exercises come in one after another (50 ms apart) once the list is there;
// later changes (typing, adding) show at once
const STAGGER_MAX = 20;
const fresh = ref(false);
let freshTimer = 0;
watch(pickerOpen, (open) => {
  window.clearTimeout(freshTimer);
  fresh.value = open;
  if (open) freshTimer = window.setTimeout(() => { fresh.value = false; }, 720 + STAGGER_MAX * 50 + 400);
});
watch(search, () => { fresh.value = false; });   // typing shows the filtered list at once
const stagger = (order: number) => ({ '--i': Math.min(order, STAGGER_MAX) });
const flat = computed(() => groups.value.flatMap((g) => g.items.map((i) => i.e)));

async function highlight(index: number, scroll = false) {
  active.value = Math.max(0, Math.min(index, flat.value.length - 1));
  await nextTick();
  const item = pickerList.value?.querySelector<HTMLElement>(`[data-index="${active.value}"]`);
  pill.value = item ? { top: item.offsetTop, height: item.offsetHeight } : null;
  if (scroll) item?.scrollIntoView({ block: 'nearest' });
}
watch([search, pickerOpen, () => rows.value.length], () => highlight(0, true));

function toggleWeekday(n: number) {
  if (weekdays.value.includes(n)) weekdays.value = weekdays.value.filter((w) => w !== n);
  else if (weekdays.value.length < WEEKDAYS_MAX) weekdays.value = [...weekdays.value, n];
}
function add(id: string) {
  rows.value.push({ id, sets: NEW_SLOT_SETS, superset: false });
  search.value = '';
}
function addActive() {
  const exercise = flat.value[active.value];
  if (exercise) add(exercise.id);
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
// drag and drop: the whole row except its buttons; the ⋯ menu keeps "Nach oben" / "Nach unten" for the keyboard
const rowList = ref<HTMLElement | null>(null);
const drag = useRowDrag(rowList, () => rows.value.map((r) => r.id), (index, direction) => {
  moveItem(rows.value, index, direction);
  if (rows.value.length) rows.value[rows.value.length - 1].superset = false;
});
const inSuperset = (index: number) => rows.value[index].superset || (index > 0 && rows.value[index - 1].superset);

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
function save() {
  nameTouched.value = true;
  if (nameError.value || busy.value) return;
  run(() => saveDay(props.settings, {
    oldName: existing?.name ?? '',
    name: name.value.trim(),
    weekdays: [...weekdays.value].sort(),
    slots: rows.value.map((r, i) => ({ id: r.id, sets: r.sets, superset: r.superset && i < rows.value.length - 1 })),
  }), existing ? 'Tag gespeichert' : 'Tag angelegt', true);
}
function remove() {
  if (existing && !busy.value) run(() => deleteDay(props.settings, existing.name), 'Tag gelöscht', false);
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
        <button v-for="(w, i) in WEEKDAYS" :key="w" type="button" :aria-pressed="weekdays.includes(i + 1)"
          :disabled="!weekdays.includes(i + 1) && weekdays.length >= WEEKDAYS_MAX" @click="toggleWeekday(i + 1)">{{ w }}</button>
      </div>
      <span class="a-note">Höchstens zwei Tage, so viele Felder hat das Tag-Blatt.</span>
    </div>

    <div class="a-field">
      <span class="a-label">Übungen</span>
      <p v-if="!rows.length" class="a-note">Noch keine Übung. Unten über die Lupe auswählen.</p>
      <div ref="rowList" class="day-rows">
      <div v-for="(row, index) in rows" :key="row.id" class="day-row" :class="{ superset: inSuperset(index) }" :data-row="row.id"
        @pointerdown="drag.onPointerDown($event, row.id)">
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
      </div>
      <p v-if="rows.length >= SLOTS_MAX" class="a-note">{{ SLOTS_MAX }} Übungen, mehr passen nicht in ein Tag-Blatt.</p>
      <div v-else class="day-search">
        <div class="day-search-row">
          <SearchExpand v-model="search" v-model:open="pickerOpen" reset-on-blur label="Übung suchen"
            placeholder="Übung wählen oder suchen …" @enter="addActive" @navigate="highlight(active + $event, true)" />
          <span v-if="!pickerOpen" class="a-muted day-search-hint">Übung hinzufügen</span>
        </div>
        <Transition name="a-grow">
          <div v-if="pickerOpen" ref="pickerList" class="day-picker" :class="{ fresh }" role="listbox" aria-label="Übungen zum Hinzufügen" @mousedown.prevent>
            <span v-if="pill && flat.length" class="day-picker-pill" aria-hidden="true" :style="{ transform: `translateY(${pill.top}px)`, height: `${pill.height}px` }" />
            <!-- one block per group, so its sticky heading is pushed out by the next one instead of piling up -->
            <div v-for="g in groups" :key="g.group" class="day-picker-section">
              <div class="day-picker-group" role="presentation" :style="stagger(g.order)">{{ g.group }}</div>
              <button v-for="item in g.items" :key="item.e.id" type="button" role="option" :data-index="item.index" :style="stagger(item.order)"
                :aria-selected="item.index === active" tabindex="-1" @mousemove="item.index !== active && highlight(item.index)" @click="add(item.e.id)">
                {{ item.e.name }}
              </button>
            </div>
            <p v-if="!flat.length" class="a-note day-picker-empty">
              {{ search.trim() ? 'Keine passende aktive Übung. Über „Übungen verwalten“ neu anlegen.' : 'Alle aktiven Übungen sind schon im Tag.' }}
            </p>
          </div>
        </Transition>
      </div>
    </div>

    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>

    <template #foot>
      <span class="day-foot-left">
        <HoldButton v-if="existing" label="Tag löschen" hint="Gedrückt halten, um den Reiter zu löschen. Die Trainings im Log bleiben." @confirm="remove" />
        <span class="a-muted">{{ rows.length }} Übungen · {{ workingSets }} Sätze · ca. {{ minutes }} min</span>
      </span>
      <span class="a-dialog-buttons">
        <HoldButton v-if="dirty" label="Abbrechen" hint="Gedrückt halten, um die Änderungen zu verwerfen" @confirm="emit('close')" />
        <button v-else type="button" class="a-small-button" @click="emit('close')">Abbrechen</button>
        <HoldButton primary :state="saveState" action="saveDay" :label="existing ? 'Tag speichern' : 'Tag anlegen'" hint="Gedrückt halten zum Speichern" @confirm="save" />
      </span>
    </template>
  </PlanDialog>
</template>

<style scoped>
.day-weekdays { display: flex; gap: 6px; flex-wrap: wrap; }
.day-weekdays button { min-width: 44px; min-height: 36px; border-radius: 999px; border: 1px solid var(--a-line2); background: var(--a-surface); font-size: 14px; cursor: pointer; }
.day-weekdays button[aria-pressed='true'] { background: var(--a-accent); border-color: var(--a-accent); color: var(--a-surface); font-weight: 700; }
.day-row { cursor: grab; transition: transform 380ms var(--a-spring-bouncy), box-shadow 200ms; display: grid; grid-template-columns: 22px minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 6px 8px; border-top: 1px solid var(--a-line); border-radius: 6px; }
.day-row.superset { background: color-mix(in srgb, var(--a-record) 10%, var(--a-surface)); box-shadow: inset 3px 0 0 var(--a-record); }
.day-name { font-weight: 600; }
.day-sets { display: flex; align-items: center; gap: 6px; }
.day-sets strong { min-width: 28px; text-align: center; }
.day-search { position: relative; margin-top: 8px; }
.day-row.dragging { position: relative; z-index: 5; cursor: grabbing; transition: box-shadow 200ms; background: var(--a-surface); box-shadow: 0 10px 26px rgb(0 0 0 / 20%); }
.day-row button { cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .day-row { transition: none; } }
.day-foot-left { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.day-weekdays button:disabled { opacity: 0.4; cursor: default; }
.day-weekdays button:not(:disabled):not([aria-pressed='true']):hover { border-color: var(--a-muted); background: color-mix(in srgb, var(--a-text) 5%, var(--a-surface)); }
.day-search-row { display: flex; align-items: center; gap: 10px; }
.day-search-hint { font-size: 14px; pointer-events: none; }
.day-picker { position: relative; margin-top: 6px; max-height: 300px; overflow-y: auto; padding: 4px 6px 6px; border: 1px solid var(--a-line2); border-radius: 10px;
  background: var(--a-surface); box-shadow: 0 10px 28px rgb(0 0 0 / 12%); transform-origin: 22px 0; }
.day-picker-group { position: sticky; top: -4px; z-index: 2; margin: 6px -6px 2px; padding: 6px 16px; font-size: 12px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.04em; color: var(--a-muted); background: var(--a-bg); border-top: 1px solid var(--a-line); border-bottom: 1px solid var(--a-line); cursor: default; }
.day-picker-section:first-of-type .day-picker-group { margin-top: -4px; border-top: 0; border-radius: 9px 9px 0 0; }
.day-picker button { position: relative; z-index: 1; display: block; width: 100%; min-height: 38px; padding: 0 10px; border: 0; border-radius: 8px; background: none;
  text-align: left; font-size: 14px; color: var(--a-text); cursor: pointer; }
.day-picker-pill { position: absolute; left: 6px; right: 6px; top: 0; border-radius: 8px; background: var(--a-line); pointer-events: none;
  transition: transform 340ms var(--a-spring-bouncy) 40ms, height 340ms var(--a-spring) 40ms; }
.day-picker-empty { padding: 8px 10px; }
/* stagger right after opening: starts when the list itself has appeared (720 ms) */
.day-picker.fresh .day-picker-group, .day-picker.fresh button { animation: day-picker-in 280ms ease-out both; animation-delay: calc(720ms + var(--i) * 50ms); }
.day-picker.fresh .day-picker-pill { animation: day-picker-in 280ms ease-out 720ms both; }
@keyframes day-picker-in { from { opacity: 0; translate: 0 6px; } }
@media (prefers-reduced-motion: reduce) { .day-picker.fresh .day-picker-group, .day-picker.fresh button, .day-picker.fresh .day-picker-pill { animation: none; } }
/* the list opens once the search field has rolled out (640 ms) and a short pause */
.day-picker.a-grow-enter-active { transition-delay: 720ms; }
@media (prefers-reduced-motion: reduce) { .day-picker.a-grow-enter-active { transition-delay: 0s; } }
@media (prefers-reduced-motion: reduce) { .day-picker-pill { transition: none; } }
</style>
