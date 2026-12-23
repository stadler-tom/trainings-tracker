<script setup lang="ts">
// Window "Muskelgruppen verwalten": rename groups, set the weekly set target (Min/Max), add and delete groups.
// Saved as a whole through script 1.12.0. A group can only be deleted while no exercise uses it.
import { computed, nextTick, ref } from 'vue';
import { errorMessage, saveMuscleGroups } from '../api';
import type { Settings } from '../storage';
import type { AnalysisData } from './analysis';
import { groupErrors, groupTarget, scriptTooOld, type GroupRow } from './planEdit';
import ActionMenu from './ActionMenu.vue';
import HoldButton from './HoldButton.vue';
import PlanDialog from './PlanDialog.vue';
import { showToast } from './toast';

const props = defineProps<{ data: AnalysisData; settings: Settings; origin?: { x: number; y: number } }>();
const emit = defineEmits<{ close: []; saved: [data: AnalysisData] }>();

const text = (n: number | null) => (n === null ? '' : String(n));
let nextKey = 0;
const startRows = (): GroupRow[] => props.data.muscleGroups.map((g) => ({ key: `k${nextKey++}`, original: g.name, name: g.name, min: text(g.setsMin), max: text(g.setsMax) }));
const start = JSON.stringify(startRows().map(({ key, ...rest }) => rest));
const rows = ref<GroupRow[]>(startRows());
const tried = ref(false);
const busy = ref(false);
const saveState = ref<'idle' | 'busy' | 'done'>('idle');
const message = ref('');
const table = ref<HTMLElement | null>(null);

// exercises per group, inactive ones included: a group with exercises cannot be deleted
const counts = computed(() => {
  const map = new Map<string, number>();
  for (const e of props.data.exercises) map.set(e.muscleGroup, (map.get(e.muscleGroup) ?? 0) + 1);
  return map;
});
const count = (row: GroupRow) => (row.original ? counts.value.get(row.original) ?? 0 : 0);
const errors = computed(() => groupErrors(rows.value));
const dirty = computed(() => JSON.stringify(rows.value.map(({ key, ...rest }) => rest)) !== start);

function menu(row: GroupRow) {
  const n = count(row);
  return [{ label: n ? `✕ Löschen (noch ${n} ${n === 1 ? 'Übung' : 'Übungen'})` : '✕ Löschen', danger: true, disabled: n > 0 }];
}
function remove(row: GroupRow) {
  rows.value = rows.value.filter((r) => r.key !== row.key);
}
async function add() {
  rows.value.push({ key: `k${nextKey++}`, original: '', name: '', min: '', max: '' });
  await nextTick();
  table.value?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus();
}

async function save() {
  tried.value = true;
  if (Object.keys(errors.value).length || busy.value) return;
  const old = scriptTooOld(props.data.apiVersion);
  if (old) { message.value = old; return; }
  busy.value = true;
  saveState.value = 'busy';
  message.value = '';
  try {
    const data = await saveMuscleGroups(props.settings, rows.value.map((r) => ({
      original: r.original, name: r.name.trim(), setsMin: groupTarget(r.min), setsMax: groupTarget(r.max),
    })));
    saveState.value = 'done';
    await new Promise((resolve) => setTimeout(resolve, 550));
    emit('saved', data);
    showToast('Muskelgruppen gespeichert');
    emit('close');
  } catch (error) {
    message.value = errorMessage(error);
    saveState.value = 'idle';
  } finally {
    busy.value = false;
  }
}
function requestClose() {
  if (dirty.value) message.value = 'Du hast ungespeicherte Änderungen. Zum Verwerfen „Abbrechen“ gedrückt halten.';
  else emit('close');
}
</script>

<template>
  <PlanDialog title="Muskelgruppen verwalten" :origin="origin" @close="requestClose">
    <template #head>
      <button type="button" class="a-small-button" @click="add">+ Neue Muskelgruppe</button>
    </template>

    <div ref="table">
      <table class="a-table mg-table">
        <thead><tr><th>Name</th><th class="num">Min</th><th class="num">Max</th><th class="num">Übungen</th><th></th></tr></thead>
        <TransitionGroup tag="tbody" name="a-stagger" appear>
          <tr v-for="(row, index) in rows" :key="row.key" :style="{ '--i': Math.min(index, 20) }">
            <td>
              <input v-model="row.name" class="a-input" maxlength="40" :aria-label="`Name der Muskelgruppe ${index + 1}`" placeholder="z. B. Waden" />
              <span v-if="tried && errors[row.key]" class="a-field-error">{{ errors[row.key] }}</span>
              <span v-else-if="row.original && row.name.trim() !== row.original" class="a-note">vorher {{ row.original }}</span>
            </td>
            <td class="num"><input v-model="row.min" class="a-input mg-num" inputmode="numeric" :aria-label="`Min ${row.name}`" placeholder="–" /></td>
            <td class="num"><input v-model="row.max" class="a-input mg-num" inputmode="numeric" :aria-label="`Max ${row.name}`" placeholder="–" /></td>
            <td class="num a-muted mg-count">{{ row.original ? count(row) : 'neu' }}</td>
            <td class="num"><ActionMenu :label="`${row.name || 'Neue Gruppe'}: mehr`" :items="menu(row)" @select="remove(row)" /></td>
          </tr>
        </TransitionGroup>
      </table>
    </div>
    <p class="a-note">Min und Max sind die Arbeitssätze pro Woche, leer = kein Ziel. Umbenennen zieht die Übungen mit, das Log behält den alten Namen.
      Löschen geht nur bei Gruppen ohne Übungen.</p>
    <p v-if="message" class="a-note plan-message" role="status">{{ message }}</p>

    <template #foot>
      <span class="a-muted">{{ rows.length }} Muskelgruppen</span>
      <span class="a-dialog-buttons">
        <HoldButton v-if="dirty" label="Abbrechen" hint="Gedrückt halten, um die Änderungen zu verwerfen" @confirm="emit('close')" />
        <button v-else type="button" class="a-small-button" @click="emit('close')">Abbrechen</button>
        <HoldButton primary :state="saveState" action="saveMuscleGroups" label="Speichern" hint="Gedrückt halten zum Speichern" @confirm="save" />
      </span>
    </template>
  </PlanDialog>
</template>

<style scoped>
.mg-table td { vertical-align: top; }
.mg-table td:first-child { width: 55%; }
.mg-num { width: 72px; text-align: right; }
.mg-count { line-height: 40px; }
.mg-table .a-field-error, .mg-table .a-note { display: block; margin-top: 4px; }
</style>
