<script setup lang="ts">
// Training input (requirements spec sections 4.2–4.8).
import { computed, nextTick, ref } from 'vue';
import ProgressButton from '../ProgressButton.vue';
import type { ProgressState } from '../progress';
import { errorMessage, isOlderVersion, saveTraining, SUPERSET_DROP_VERSION, updateDaySlots, updateExerciseNote, type Exercise, type State } from '../api';
import { deloadStatus } from '../deload';
import { buildPayload, MAX_EXERCISES, moveBlock, moveItem, moveSingle, newDraft, newItem, parseKg, refreshForDeload, planDecision, planOfItems, supersetBlocks, type Draft, type InvalidField, openSets, type OpenExercise } from '../draft';
import type { Settings } from '../storage';
import { buildSummary, type Summary } from '../summary';
import { targetToday } from '../training';
import { latestBodyWeight } from '../body';
import { loadDayView } from '../storage';
import ExerciseCard from './ExerciseCard.vue';
import ExerciseList from './ExerciseList.vue';
import SkeletonView from './SkeletonView.vue';
import PlanChangesDialog from './PlanChangesDialog.vue';
import OpenSetsDialog from './OpenSetsDialog.vue';
import SummaryOverlay from './SummaryOverlay.vue';
import ToolsOverlay from './ToolsOverlay.vue';

const props = defineProps<{
  draft: Draft;
  state: State | null;
  settings: Settings;
  loadError: string;
  reload: () => Promise<void>;
  applyState: (state: State) => void;
  today: string;                                // yyyy-MM-dd, follows midnight
  holdIntro?: boolean;                          // the quote of the day covers the screen: the cards come in after it
}>();
const emit = defineEmits<{ back: []; discard: []; saved: [draft: Draft] }>();

const message = ref('');
const messageIsError = ref(false);
const saving = ref(false);
const saveState = ref<ProgressState>('idle');   // the save button turns into a loading bar
const settleSave = (next: 'done' | 'error') => {
  saveState.value = next;
  window.setTimeout(() => { if (saveState.value === next) saveState.value = 'idle'; }, next === 'done' ? 1100 : 1600);
};
// messages of the save button are shown right above it (where the user looks when saving)
const saveMessage = ref('');
const saveIsError = ref(false);
const summary = ref<Summary | null>(null);     // shown after a successful save
// input marked after a failed check: the date, or a field of one exercise
const invalid = ref<{ itemIndex: number | null; field: InvalidField } | null>(null);
const toolsFor = ref<number | null>(null);

const exercisesById = computed(() => {
  const map: Record<string, Exercise> = {};
  props.state?.exercises.forEach((e) => (map[e.id] = e));
  return map;
});

// active exercises not yet in today's training, grouped by muscle group
const addable = computed(() => {
  const used = new Set(props.draft.items.map((i) => i.id));
  const groups: Record<string, Exercise[]> = {};
  for (const exercise of props.state?.exercises ?? []) {
    if (!exercise.active || used.has(exercise.id)) continue;
    (groups[exercise.muscleGroup || 'Sonstige'] ??= []).push(exercise);
  }
  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b, 'de'));
});
const toAdd = ref('');

// supersets and drop sets need script 1.10.0; with an older script the app hides them
const extras = computed(() => props.state != null && !isOlderVersion(props.state.apiVersion, SUPERSET_DROP_VERSION));
// latest weighing: the e1RM of added-weight exercises (pull-ups) includes the body weight
const bodyWeight = computed(() => latestBodyWeight(props.state?.body));

/** Exercises in blocks: a superset joins an exercise with the next ones as long as they are linked. */
const blocks = computed(() => supersetBlocks(props.draft.items));
const LETTERS = 'ABCDEFGHIJKLMNO';

/** Next set in each superset, alternating A1 → B1 → A2 → B2 …: item index -> set index. */
const nextSets = computed(() => {
  const next: Record<number, number> = {};
  for (const block of blocks.value) {
    if (block.indexes.length < 2) continue;
    const rounds = Math.max(...block.indexes.map((i) => props.draft.items[i].reps.length));
    search: for (let set = 0; set < rounds; set++) {
      for (const i of block.indexes) {
        const item = props.draft.items[i];
        if (!item.test && set < item.reps.length && item.reps[set].trim() === '') {
          next[i] = set;
          break search;
        }
      }
    }
  }
  return next;
});

/** Links an exercise with the next one as a superset, or splits them; a plan change like the order. */
function toggleLink(index: number) {
  const item = props.draft.items[index];
  item.superset = !item.superset;
  touch();
  planChanged();
}

function touch() {
  props.draft.touched = true;
  if (!messageIsError.value) message.value = '';
  if (!saveIsError.value) saveMessage.value = '';
}

/** A new date re-evaluates whether a deload is due, unless "Deload" was set by hand. */
function dateChanged() {
  if (invalid.value?.field === 'date') {
    invalid.value = null;
    saveMessage.value = '';
  }
  if (!props.draft.deloadChosen && props.state && /^\d{4}-\d{2}-\d{2}$/.test(props.draft.date)) {
    const deload = deloadStatus(props.state, props.draft.date).kind !== 'none';
    if (deload !== props.draft.deload) {
      props.draft.deload = deload;
      refreshForDeload(props.draft, props.state);
    }
  }
  touch();
}

function deloadChanged() {
  props.draft.deloadChosen = true;
  if (props.state) refreshForDeload(props.draft, props.state);
  touch();
}

/** A change in the marked exercise clears the marking and its message. */
function itemChanged(index: number) {
  if (invalid.value?.itemIndex === index) {
    invalid.value = null;
    saveMessage.value = '';
  }
  touch();
}

function showSaveMessage(text: string, isError: boolean) {
  saveMessage.value = text;
  saveIsError.value = isError;
}

/** Scrolls to the marked exercise and puts the cursor into the input to fix. */
// head: date, deload, note and discard fold away; collapsed it shows the day and deload
const headOpen = ref(false);
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const dateLabel = computed(() => {
  const [year, month, day] = props.draft.date.split('-').map(Number);
  if (!year || !month || !day) return { main: 'Datum fehlt', sub: '' };
  const short = `${WEEKDAYS[new Date(year, month - 1, day).getDay()]} ${day}.${month}.`;
  return props.draft.date === props.today ? { main: 'Heute', sub: short } : { main: short, sub: '' };
});

// counter in the bottom bar: an exercise is done when every set is entered (all fields green)
const doneCount = computed(() => props.draft.items.filter((item) =>
  item.test ? parseKg(item.kg) !== null : item.reps.length > 0 && item.reps.every((r) => r.trim() !== '')).length);

async function goToInvalid() {
  const target = invalid.value;
  if (!target) return;
  if (target.field === 'date') {
    headOpen.value = true;
    await nextTick();
    const dateInput = document.querySelector<HTMLInputElement>('.head .date input');
    dateInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    dateInput?.focus({ preventScroll: true });
    return;
  }
  const card = document.getElementById(`exercise-${target.itemIndex}`);
  const field = target.field;
  const selector = field === 'kg' ? '.kg input'
    : typeof field === 'string' && field.startsWith('drop-kg-') ? `.drop:nth-child(${Number(field.slice(8)) + 1}) .drop-kg input`
    : typeof field === 'string' && field.startsWith('drop-') ? `.drop:nth-child(${Number(field.slice(5)) + 1}) .drop-reps input`
    : typeof field === 'string' ? `.set:nth-child(${Number(field.slice(3)) + 1}) .set-kg input`
    : `.set:nth-child(${field + 1}) > input`;
  const input = card?.querySelector<HTMLInputElement>(selector);
  card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  input?.focus({ preventScroll: true });
}

function showMessage(text: string, isError: boolean) {
  message.value = text;
  messageIsError.value = isError;
}


// ----- exercise selection: the day sheet stays untouched during the training -----
// Adding, removing, moving and linking only mark the plan as changed. When saving, the app asks
// whether the changes hold for today only or go into the day sheet (a new, empty day: always).
function planChanged() {
  props.draft.planChanged = true;
}

function addExercise() {
  if (!toAdd.value || !props.state) return;
  if (props.draft.items.length >= MAX_EXERCISES) {
    showMessage(`Ein Trainingstag hat höchstens ${MAX_EXERCISES} Übungen.`, true);
  } else {
    props.draft.items.push(newItem(props.state, toAdd.value, props.draft.deload));
    touch();
    planChanged();
  }
  toAdd.value = '';
}

function removeExercise(index: number) {
  const item = props.draft.items[index];
  const hasInput = item.reps.some((r) => r.trim() !== '');
  if (hasInput && !confirm(`„${item.name}“ mit den eingetragenen Sätzen entfernen?`)) return;
  props.draft.items.splice(index, 1);
  touch();
  planChanged();
}

function moveExercise(index: number, direction: -1 | 1) {
  if (!moveItem(props.draft.items, index, direction)) return;
  touch();
  planChanged();
}

// ----- list view: names only, sorted by dragging; a day opens as set in the settings -----
const listView = ref(loadDayView() === 'list');   // as chosen in the settings, cards by default

function dragged(move: typeof moveBlock, index: number, direction: -1 | 1) {
  if (!move(props.draft.items, index, direction)) return;
  touch();
  planChanged();
}

/** A tap on a name in the list: back to the cards, right at that exercise. */
async function openFromList(index: number) {
  listView.value = false;
  await nextTick();
  document.getElementById(`exercise-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ----- equipment note (section 4.6) -----
async function saveNote(id: string, note: string) {
  const exercise = exercisesById.value[id];
  const previous = exercise?.note ?? '';
  if (exercise) exercise.note = note;
  try {
    await updateExerciseNote(props.settings, id, note);
  } catch (error) {
    if (exercise) exercise.note = previous;
    showMessage(`Gerätenotiz nicht gespeichert. ${errorMessage(error)}`, true);
  }
}

// ----- tools overlay -----
const toolsExercise = computed(() =>
  toolsFor.value === null ? undefined : exercisesById.value[props.draft.items[toolsFor.value]?.id]);
const toolsKg = computed(() => {
  if (toolsFor.value === null) return null;
  const item = props.draft.items[toolsFor.value];
  return parseKg(props.draft.perSet && !item.test ? item.kgs?.[0] ?? '' : item.kg);   // per set: the weight of set 1
});
const toolsTargetKg = computed(() => {
  const exercise = toolsExercise.value;
  if (!exercise || !props.state) return null;
  return targetToday(exercise, props.state.history[exercise.id], props.draft.deload, bodyWeight.value).kg;
});

// ----- open sets: asked when saving before the plan question -----
const openQuestion = ref<OpenExercise[] | null>(null);
let answerOpen: ((saveAnyway: boolean) => void) | null = null;
function askOpen(open: OpenExercise[]): Promise<boolean> {
  openQuestion.value = open;
  return new Promise((resolve) => { answerOpen = resolve; });
}
function openAnswered(saveAnyway: boolean) {
  openQuestion.value = null;
  answerOpen?.(saveAnyway);
  answerOpen = null;
}
/** Back to training: scroll to the first open set and let it light up briefly. */
async function showFirstOpen(open: OpenExercise) {
  listView.value = false;
  await nextTick();
  const card = document.getElementById(`exercise-${open.index}`);
  const set = card?.querySelectorAll<HTMLElement>('.set')[open.missing[0] - 1] ?? card;
  set?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  set?.classList.remove('flash');
  void set?.offsetWidth;
  set?.classList.add('flash');
  setTimeout(() => set?.classList.remove('flash'), 1700);
}

// ----- plan changes: asked when saving -----
const planQuestion = ref<string[] | null>(null);
let answerPlan: ((permanent: boolean) => void) | null = null;
function askPlan(changes: string[]): Promise<boolean> {
  planQuestion.value = changes;
  return new Promise((resolve) => { answerPlan = resolve; });
}
function planAnswered(permanent: boolean) {
  planQuestion.value = null;
  answerPlan?.(permanent);
  answerPlan = null;
}

/**
 * Whether to write the training's exercises into the day sheet after saving. Never in a deload;
 * without a question for a day that had no exercises yet; else the user chooses (default "nur heute").
 */
async function decidePlan(): Promise<boolean> {
  if (!props.state) return false;
  const decision = planDecision(props.draft, props.state, (id) => exercisesById.value[id]?.name ?? id);
  if (decision.kind === 'ask') return askPlan(decision.changes);
  return decision.kind === 'write';
}

/** Writes the exercises and supersets into the day sheet; the set counts stay as they are there. */
async function writePlan(state: State): Promise<boolean> {
  const plan = planOfItems(props.draft.items);
  try {
    const result = await updateDaySlots(props.settings, props.draft.day, plan.ids, plan.supersets);
    const day = state.days.find((d) => d.name === props.draft.day);
    if (day) {
      day.exerciseIds = [...result.exerciseIds];
      if (result.slots) day.slots = result.slots;
    }
    return true;
  } catch (error) {
    showSaveMessage(`Training gespeichert, aber der Plan wurde nicht übernommen. ${errorMessage(error)}`, true);
    return false;
  }
}

// ----- save (section 4.3) -----
async function save() {
  if (planQuestion.value || openQuestion.value || saving.value) return;
  const result = buildPayload(props.draft);
  if ('error' in result) {
    invalid.value = result.field !== undefined ? { itemIndex: result.itemIndex ?? null, field: result.field } : null;
    showSaveMessage(result.error, true);
    return;
  }
  invalid.value = null;
  const open = openSets(props.draft, (id) => exercisesById.value[id]?.type === 'Aufwärmen');
  if (open.length && !(await askOpen(open))) {
    showFirstOpen(open[0]);
    return;
  }
  const permanent = await decidePlan();
  saving.value = true;
  saveState.value = 'busy';
  saveMessage.value = '';
  const finished = buildSummary(result.payload, props.state);   // records against the trainings before this one
  let saved: Awaited<ReturnType<typeof saveTraining>>;
  try {
    saved = await saveTraining(props.settings, result.payload);
  } catch (error) {
    showSaveMessage(errorMessage(error), true);
    saving.value = false;
    settleSave('error');
    return;
  }
  // "zuletzt" and "Ziel heute" must include this training: the web API (1.4.0+) sends the
  // new state with the answer; older versions need a second request
  let fresh: State | null = props.state;
  if (saved.state) {
    props.applyState(saved.state);
    fresh = saved.state;
  } else {
    await props.reload();
    await nextTick();                            // props.state follows the parent after its update
    fresh = props.state;
  }
  const planWritten = permanent && fresh ? await writePlan(fresh) : true;
  saving.value = false;
  settleSave('done');
  if (fresh) emit('saved', newDraft(fresh, props.draft.day, props.draft.date));
  if (planWritten) showSaveMessage(`Training gespeichert: ${result.sets} ${result.sets === 1 ? 'Satz' : 'Sätze'}.${permanent ? ' Plan übernommen.' : ''}`, false);
  summary.value = finished;
}

function discard() {
  if (props.draft.touched && !confirm('Alle Eingaben dieses Trainings verwerfen?')) return;
  emit('discard');
}
</script>

<template>
  <main class="screen training">
    <header class="bar">
      <button v-hint="'Zurück zur Startseite. Deine Eingaben bleiben auf diesem Handy erhalten, du kannst später weitermachen.'" class="ghost" @click="emit('back')">‹ Start</button>
      <h1>{{ draft.day }}</h1>
    </header>

    <p v-if="message" class="message" :class="messageIsError ? 'error' : 'success'" role="status">{{ message }}</p>
    <p v-if="loadError" class="message error">{{ loadError }}</p>

    <section class="card head">
      <button class="head-toggle" :aria-expanded="headOpen" @click="headOpen = !headOpen">
        <span><strong>{{ dateLabel.main }}</strong><span v-if="dateLabel.sub" class="muted"> · {{ dateLabel.sub }}</span>
          <span v-if="draft.deload" class="deload-tag"> · Deload</span><span v-if="draft.note" class="muted"> · Notiz</span></span>
        <span class="muted" aria-hidden="true">{{ headOpen ? '▴' : '▾' }}</span>
      </button>
      <template v-if="headOpen">
      <div class="row">
        <label class="date" :class="{ invalid: invalid?.field === 'date' }">Datum
          <input v-model="draft.date" type="date" required :max="today" @change="dateChanged" />
        </label>
        <label v-hint="'Deload-Woche: halbe Sätze, 10 % weniger Gewicht und so viele Wiederholungen, dass etwa 45 % des letzten Volumens herauskommen. Die Einheit zählt nicht für Rekorde und Progression.'" class="check">
          <input v-model="draft.deload" type="checkbox" @change="deloadChanged" />
          Deload
        </label>
      </div>
      <label>Notiz zum Training
        <input v-model="draft.note" type="text" placeholder="optional" enterkeyhint="done" @input="touch" />
      </label>
      <button v-hint="'Löscht alle Eingaben dieses Trainings auf dem Handy. Im Sheet wird nichts geändert.'" class="ghost discard" @click="discard">Training verwerfen</button>
      </template>
    </section>

    <SkeletonView v-if="!state && !draft.items.length" kind="training" label="Lade Übungen und letzte Werte …" />
    <p v-else-if="!state" class="muted" role="status">Lade letzte Werte …</p>

    <div v-if="state && draft.items.length > 1" v-glide class="view-switch" role="group" aria-label="Ansicht">
      <button :aria-pressed="!listView" @click="listView = false">Karten</button>
      <button v-hint="'Zeigt nur die Übungsnamen in ihrer Reihenfolge. Mit ⠿ verschiebst du eine Übung oder einen ganzen Supersatz, Antippen öffnet die Übung.'" :aria-pressed="listView" @click="listView = true">Liste</button>
    </div>

    <ExerciseList v-if="listView" :items="draft.items" :blocks="blocks" @open="openFromList"
      @move-block="(index, direction) => dragged(moveBlock, index, direction)"
      @move-single="(index, direction) => dragged(moveSingle, index, direction)" />

    <template v-else>
    <div v-for="(block, blockIndex) in blocks" :key="draft.items[block.start].id" class="stagger"
      :class="[block.indexes.length > 1 ? 'superset' : 'single', { held: holdIntro }]" :style="{ '--i': Math.min(blockIndex, 8) }">
      <p v-if="block.indexes.length > 1" class="superset-head">
        🔗 Supersatz · abwechselnd {{ block.indexes.map((_, k) => LETTERS[k]).join(' → ') }}
      </p>
      <ExerciseCard
        v-for="(index, position) in block.indexes"
        :id="`exercise-${index}`"
        :key="draft.items[index].id"
        :item="draft.items[index]"
        :invalid-field="invalid?.itemIndex === index && invalid.field !== 'date' ? invalid.field : null"
        :exercise="exercisesById[draft.items[index].id]"
        :history="state?.history[draft.items[index].id]"
        :deload="draft.deload"
        :per-set="draft.perSet === true"
        :is-first="index === 0"
        :is-last="index === draft.items.length - 1"
        :letter="block.indexes.length > 1 ? LETTERS[position] : undefined"
        :next-set="nextSets[index] ?? null"
        :extras="extras"
        :body-weight="bodyWeight"
        @changed="itemChanged(index)"
        @move="moveExercise(index, $event)"
        @remove="removeExercise(index)"
        @save-note="saveNote(draft.items[index].id, $event)"
        @show-tools="toolsFor = index"
        @toggle-link="toggleLink(index)"
      />
    </div>

    </template>

    <section v-if="state" class="card">
      <label><span v-hint="'Fügt eine Übung zu diesem Training hinzu. Beim Speichern fragt die App, ob die Änderung nur heute gilt oder in den Plan übernommen wird.'">Übung hinzufügen</span>
        <select v-model="toAdd" @change="addExercise">
          <option value="">Übung auswählen …</option>
          <optgroup v-for="[group, exercises] in addable" :key="group" :label="group">
            <option v-for="exercise in exercises" :key="exercise.id" :value="exercise.id">{{ exercise.name }}</option>
          </optgroup>
        </select>
      </label>
    </section>

    <!-- fixed to the screen edge: progress and saving are always one tap away -->
    <footer class="save-bar">
      <p v-if="saveMessage" class="message" :class="saveIsError ? 'error' : 'success'" role="alert">
        {{ saveMessage }}
        <button v-if="invalid" class="link" @click="goToInvalid">{{ invalid.field === 'date' ? 'Zum Datum' : 'Zur Übung' }}</button>
      </p>
      <div class="save-row">
        <span v-hint="'Erledigt sind Übungen, bei denen alle Sätze eingetragen (grün) sind.'" class="muted progress">{{ doneCount }}/{{ draft.items.length }} Übungen</span>
        <ProgressButton class="primary big save" :state="saveState" action="saveTraining" busy-text="Speichert …" done-text="✓ Gespeichert"
          error-text="Nicht gespeichert" @click="save">
          Training speichern
        </ProgressButton>
      </div>
    </footer>

    <SummaryOverlay v-if="summary" :summary="summary" @close="summary = null; emit('back')" />

    <ToolsOverlay
      v-if="toolsExercise"
      :exercise="toolsExercise"
      :kg="toolsKg"
      :target-kg="toolsTargetKg"
      :plates="settings.plates"
      @close="toolsFor = null"
    />
    <OpenSetsDialog v-if="openQuestion" :open="openQuestion" @answer="openAnswered" />
    <PlanChangesDialog v-if="planQuestion" :changes="planQuestion" :day="draft.day" @answer="planAnswered" />
  </main>
</template>

<style scoped>
.training { padding-bottom: calc(env(safe-area-inset-bottom) + 110px); }
.head-toggle { display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%;
  padding: 0; min-height: 44px; background: none; border: none; color: var(--text); font: inherit; text-align: left; }
.deload-tag { color: var(--today); font-weight: 600; }
.discard { align-self: flex-start; color: var(--error); }
.head .row { display: flex; gap: 12px; align-items: flex-end; }
.date { flex: 1; }
.date input { width: 100%; }
.date.invalid input { border-color: var(--error); border-width: 2px; }
.check { flex-direction: row; align-items: center; gap: 10px; min-height: 44px; color: var(--text); font-size: 1rem; }
.check input { width: 24px; height: 24px; min-height: 0; }
select { font: inherit; font-size: 16px; min-height: 44px; border-radius: 10px; padding: 0 8px; color: var(--text); background: var(--bg); }
.save-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9;
  max-width: 560px;
  margin: 0 auto;
  padding: 8px 16px calc(env(safe-area-inset-bottom) + 8px);
  background: var(--bg);
  border-top: 1px solid var(--surface);
}
.save-bar .message { margin: 0 0 8px; }
.save-row { display: flex; align-items: center; gap: 12px; }
.progress { white-space: nowrap; }
.save { flex: 1; text-align: center; }
.single { display: contents; }
.superset { display: flex; flex-direction: column; gap: 10px; padding: 10px 10px 10px 14px; border: 2px solid var(--today);
  border-left-width: 6px; border-radius: 16px; }
.superset-head { margin: 0; font-weight: 600; color: var(--today); }
.link { display: block; margin-top: 6px; padding: 0; min-height: 44px; background: none; border: none;
  color: inherit; font: inherit; font-weight: 600; text-decoration: underline; text-align: left; }
</style>
