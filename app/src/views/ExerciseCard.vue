<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { Exercise, ExerciseHistory } from '../api';
import { signedKg } from '../body';
import { dropKg, MAX_DROPS, MAX_SETS, parseKg, type DraftItem, type InvalidField } from '../draft';
import { randomRecordPicture } from '../recordPictures';
import { checkRecord, checkTestRecord, formatNumber, lastText, perSetText, stepValue, targetPerSet, targetToday } from '../training';

// long-press explanations (v-hint)
const HINTS = {
  'link': 'Supersatz: Verbindet diese Übung mit der nächsten. Du machst die Sätze abwechselnd, A1 → B1 → A2 … Beim Speichern fragt die App, ob das nur heute gilt oder in den Plan übernommen wird.',
  'move': 'Verschieben: Ändert die Reihenfolge. Beim Speichern fragt die App, ob das nur heute gilt oder in den Plan übernommen wird. Ein Supersatz bewegt sich als Ganzes, innerhalb eines Supersatzes tauschen die Übungen die Plätze.',
  'setAdd': 'Satz hinzufügen: Hängt für dieses Training einen Satz an, mit dem Gewicht des letzten Satzes. Höchstens 5 Sätze. Der Plan bleibt unverändert.',
  'setRemove': 'Satz weglassen: Nimmt für dieses Training den letzten Satz weg, zum Beispiel wenn du heute nur 3 statt 4 machst. Der Plan bleibt unverändert, die Satzzahl im Plan änderst du in der Auswertung.',
  'remove': 'Übung entfernen: Nimmt die Übung aus diesem Training. Beim Speichern fragt die App, ob das nur heute gilt oder in den Plan übernommen wird.',
  'note': 'Gerätenotiz: Merkzettel für diese Übung, z. B. Sitzhöhe, Lehne oder Kabelhöhe. Wird im Blatt Übungen gespeichert und bei jedem Training angezeigt.',
  'kg': 'Gewicht: Ändert das Gewicht um die Steigerung der Übung aus dem Blatt Übungen.',
  'reps': 'Wiederholungen: Zählt die Wiederholungen dieses Satzes um 1 hoch oder runter. Ein leerer Satz wird nicht gespeichert.',
  'repsDone': 'Eingetragener Satz: Antippen setzt ihn zurück auf grau, dann zählt er nicht. Zum Korrigieren + und − nutzen.',
  'menu': 'Mehr: Verlauf, Gerätenotiz, Scheiben, Drop, Eingeschränkt, 1RM-Test, Supersatz, Reihenfolge und Entfernen.',
  'tools': 'Scheibenrechner und Aufwärmen: Zeigt, welche Scheiben pro Seite auf die Stange gehören, und schlägt Aufwärmsätze zum Arbeitsgewicht vor.',
  'drop': 'Drop-Satz: Direkt nach dem letzten Satz mit etwa 20 % weniger Gewicht weitermachen, höchstens 3 Drops. Zählt zum Volumen, aber nicht für Wochensätze, Rekorde und Progression.',
  'dropx': 'Drop entfernen: Löscht diesen Drop-Satz aus dem aktuellen Training.',
  'limited': 'Eingeschränkt: Für Einheiten mit Schmerzen, Abbruch oder falscher Technik. Zählt nicht für Ziel, Rekorde und Progression, aber zum Volumen. Optional mit Grund.',
  'test': '1RM-Test: Ein einzelner Maximalversuch. Wird als getestetes 1RM gespeichert und zählt nicht für Progression und Wochensätze.'
};
import RecordBanner from './RecordBanner.vue';

const props = defineProps<{
  item: DraftItem;
  exercise: Exercise | undefined;
  history: ExerciseHistory | undefined;
  deload: boolean;
  isFirst: boolean;
  isLast: boolean;
  invalidField?: Exclude<InvalidField, 'date'> | null;   // input marked after a failed save
  perSet?: boolean;                      // mode "Gewicht pro Satz": one weight field per set (API 1.8.0+)
  letter?: string;                       // position in a superset: A, B, C
  nextSet?: number | null;               // in a superset: the set to do next in this exercise
  extras?: boolean;                      // script 1.10.0+: superset link and drop sets available
  bodyWeight?: number | null;            // latest weighing, for the e1RM of added-weight exercises
}>();
const emit = defineEmits<{ changed: []; move: [direction: -1 | 1]; remove: []; saveNote: [note: string]; showTools: []; toggleLink: [] }>();

const target = computed(() => (props.exercise ? targetToday(props.exercise, props.history, props.deload, props.bodyWeight ?? null) : null));
// mode "Gewicht pro Satz": every set has its own target (double progression per set)
const setTargets = computed(() =>
  props.perSet && props.exercise ? targetPerSet(props.exercise, props.history, props.item.reps.length, props.deload, props.bodyWeight ?? null) : null);
const targetText = computed(() => {
  if (props.item.test || !target.value) return '';
  const t = target.value;
  if (setTargets.value && t.kind === 'deload' && setTargets.value.some((s) => s.kg !== setTargets.value?.[0].kg)) {
    return `Deload ${perSetText(setTargets.value)} · ${t.sets} × ${t.reps}`;   // different weights per set
  }
  if (setTargets.value && t.kind !== 'deload' && t.kind !== 'warmUp') return perSetText(setTargets.value);
  return t.text;
});
const last = computed(() => lastText(props.history));
function repsPlaceholder(index: number): string {
  const goal = setTargets.value?.[index]?.reps ?? target.value?.reps;
  return goal ? String(goal) : '';
}
const showWeightRow = computed(() => !props.perSet || props.item.test);
/** Weight of one set: its own field in mode "Gewicht pro Satz", else the shared one. */
function setKg(index: number): number | null {
  return props.perSet ? parseKg(props.item.kgs?.[index] ?? '') : parseKg(props.item.kg);
}
const increment = computed(() => props.exercise?.increment ?? 0);
const hasTools = computed(() =>
  props.exercise != null && (props.exercise.barWeight != null || props.exercise.type === 'Grundübung'));

// best record among the entered sets (section 4.5)
const record = computed(() => {
  if (!props.exercise || props.item.limited) return null;          // "Eingeschränkt": never a record
  if (props.item.test) {
    const kg = parseKg(props.item.kg);
    if (kg === null) return null;
    const result = checkTestRecord(props.history, kg);
    return result.isRecord ? { title: result.title, detail: result.detail, e1rm: undefined as string | undefined, kind: result.kind, value: kg } : null;
  }
  let best: { title: string; detail: string; e1rm?: string; kind: string | null; value: number } | null = null;
  props.item.reps.forEach((text, index) => {
    const reps = Number(text);
    const kg = setKg(index);
    if (!Number.isInteger(reps) || reps <= 0 || kg === null) return;
    const result = checkRecord(props.exercise as Exercise, props.history, kg, reps, props.deload, props.bodyWeight ?? null);
    const value = kg * 1000 + reps;                                // heaviest set first, then more reps
    if (result.isRecord && (!best || value > best.value)) best = { title: result.title, detail: result.detail, e1rm: result.e1rm, kind: result.kind, value };
  });
  return best;
});

// e1RM of the last sessions as a small curve (API 1.6.0+ sends up to 8)
const CURVE = { width: 120, height: 30, pad: 3 };
const curve = computed(() => {
  const points = props.history?.recentE1rm ?? [];
  if (points.length < 2) return null;
  const values = points.map((p) => p.e1rm);
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const step = (CURVE.width - 2 * CURVE.pad) / (points.length - 1);
  const xy = values.map((v, i) => [
    CURVE.pad + i * step,
    CURVE.height - CURVE.pad - ((v - low) / range) * (CURVE.height - 2 * CURVE.pad),
  ]);
  const last = values[values.length - 1];
  return {
    line: xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
    text: `e1RM ${formatNumber(Math.round(last * 10) / 10)} kg · ${signedKg(last - values[0])} in ${points.length} Einheiten`,
    rising: last >= values[0],
  };
});

// chosen once per card, so the picture does not change while typing (section 11)
const recordPicture = randomRecordPicture();

function stepKg(direction: 1 | -1) {
  props.item.kg = formatNumber(stepValue(parseKg(props.item.kg), increment.value, direction));
  emit('changed');
}

function stepReps(index: number, direction: 1 | -1) {
  const current = props.item.reps[index].trim();
  if (current === '') {
    // empty field: + takes over the goal shown as placeholder, − one below it
    const goal = Number(repsPlaceholder(index)) || 0;
    props.item.reps[index] = String(direction === 1 ? Math.max(goal, 1) : Math.max(goal - 1, 0));
  } else {
    props.item.reps[index] = String(stepValue(Number(current) || 0, 1, direction));
  }
  if (props.item.reps[index] === '0') props.item.reps[index] = '';
  emit('changed');
}

/** Marks the old value so typing replaces it (section 4.2). */
function selectAll(event: FocusEvent) {
  const input = event.target as HTMLInputElement;
  setTimeout(() => input.setSelectionRange(0, input.value.length), 0);
}

/** 1RM test: one attempt with 1 rep; the set fields are not used. */
function toggleTest() {
  if (props.item.test) {
    props.item.reps = props.item.reps.map(() => '');
    props.item.failure = false;
    props.item.drops = [];
  }
  emit('changed');
}

// ----- one set more or less, only for this training (the plan keeps its set count) -----
const canAddSet = computed(() => !props.item.test && props.item.reps.length < MAX_SETS);
const canRemoveSet = computed(() => !props.item.test && props.item.reps.length > 1);
function addSet() {
  const last = props.item.reps.length - 1;
  props.item.reps.push('');
  if (props.item.kgs) props.item.kgs.push(props.item.kgs[last] ?? props.item.kg);
  emit('changed');
}
function removeSet() {
  const last = props.item.reps.length - 1;
  if (props.item.reps[last] !== '' && !confirm(`Satz ${last + 1} von „${props.item.name}“ ist schon eingetragen. Trotzdem weglassen?`)) return;
  props.item.reps.pop();
  props.item.kgs?.pop();
  emit('changed');
}

// ----- drop sets after the last set (API 1.10.0+) -----
const canAddDrop = computed(() => props.extras === true && !props.item.test && (props.item.drops?.length ?? 0) < MAX_DROPS);
function addDrop() {
  const drops = props.item.drops ?? (props.item.drops = []);
  drops.push({ kg: dropKg(props.item, props.perSet === true, increment.value), reps: '' });
  emit('changed');
}
function removeDrop(index: number) {
  props.item.drops?.splice(index, 1);
  emit('changed');
}

/** "Eingeschränkt" (pain, stopped early): the reason field appears; unticking clears it. */
function toggleLimited() {
  if (!props.item.limited) props.item.reason = '';
  emit('changed');
}

// ----- ⋯ menu: rarely used switches, closes on any tap outside -----
const menuOpen = ref(false);
const menuEl = ref<HTMLElement | null>(null);
const menuButton = ref<HTMLElement | null>(null);
function closeOnOutside(event: Event) {
  const target = event.target as Node;
  if (menuOpen.value && !menuEl.value?.contains(target) && !menuButton.value?.contains(target)) menuOpen.value = false;
}
onMounted(() => document.addEventListener('click', closeOnOutside, true));
onBeforeUnmount(() => document.removeEventListener('click', closeOnOutside, true));
function fromMenu(action: () => void) {
  menuOpen.value = false;
  action();
}
function setLimited(on: boolean) {
  props.item.limited = on;
  toggleLimited();
}
function setTest(on: boolean) {
  props.item.test = on;
  toggleTest();
}

// ----- entered sets: a tap on a green set clears it (no keyboard); typing keeps the field until it loses focus -----
const typingIn = ref<number | null>(null);
const isFilled = (index: number) => String(props.item.reps[index] ?? '').trim() !== '';
function clearSet(index: number) {
  props.item.reps[index] = '';
  emit('changed');
}

const editingNote = ref(false);
const noteText = ref('');
function startNote() {
  noteText.value = props.exercise?.note ?? '';
  editingNote.value = true;
}
function finishNote() {
  if (!editingNote.value) return;
  editingNote.value = false;
  if (noteText.value.trim() !== (props.exercise?.note ?? '')) emit('saveNote', noteText.value.trim());
}
</script>

<template>
  <section class="card exercise" :class="{ invalid: invalidField != null }">
    <div class="title">
      <h2><span v-if="letter" class="letter">{{ letter }}</span>{{ exercise?.name ?? item.name }}</h2>
      <button ref="menuButton" v-hint="HINTS.menu" class="menu-button" aria-label="Mehr" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">⋯</button>
    </div>

    <div v-if="menuOpen" ref="menuEl" class="menu" role="menu">
      <template v-if="curve">
        <svg class="menu-curve" :class="{ rising: curve.rising }" :viewBox="`0 0 ${CURVE.width} ${CURVE.height}`" preserveAspectRatio="none" aria-hidden="true">
          <polyline :points="curve.line" />
        </svg>
        <p class="muted small menu-info">{{ curve.text }}</p>
        <hr />
      </template>
      <button v-if="exercise" v-hint="HINTS.note" role="menuitem" @click="fromMenu(startNote)">{{ exercise.note ? 'Gerätenotiz bearbeiten' : '+ Gerätenotiz' }}</button>
      <hr v-if="exercise" />
      <button v-if="hasTools" v-hint="HINTS.tools" role="menuitem" @click="fromMenu(() => emit('showTools'))">Scheiben &amp; Aufwärmen</button>
      <button v-if="canAddSet" v-hint="HINTS.setAdd" role="menuitem" @click="fromMenu(addSet)">+ Satz <span class="muted small">(nur heute)</span></button>
      <button v-if="canRemoveSet" v-hint="HINTS.setRemove" role="menuitem" @click="fromMenu(removeSet)">− Satz <span class="muted small">(nur heute)</span></button>
      <button v-if="canAddDrop" v-hint="HINTS.drop" role="menuitem" @click="fromMenu(addDrop)">+ Drop-Satz <span class="muted small">(−20 % Gewicht)</span></button>
      <button v-if="!item.test" v-hint="HINTS.limited" role="menuitemcheckbox" :aria-checked="item.limited === true" @click="fromMenu(() => setLimited(!item.limited))">
        {{ item.limited ? '✓ ' : '' }}Eingeschränkt (Schmerzen, Abbruch)</button>
      <button v-if="!item.limited" v-hint="HINTS.test" role="menuitemcheckbox" :aria-checked="item.test === true" @click="fromMenu(() => setTest(!item.test))">
        {{ item.test ? '✓ ' : '' }}1RM-Test (Maximalversuch)</button>
      <button v-if="extras && !isLast" v-hint="HINTS.link" role="menuitem" @click="fromMenu(() => emit('toggleLink'))">
        🔗 {{ item.superset ? 'Supersatz mit nächster lösen' : 'Mit nächster als Supersatz' }}</button>
      <button v-if="!isFirst" v-hint="HINTS.move" role="menuitem" @click="fromMenu(() => emit('move', -1))">↑ Nach oben</button>
      <button v-if="!isLast" v-hint="HINTS.move" role="menuitem" @click="fromMenu(() => emit('move', 1))">↓ Nach unten</button>
      <button v-hint="HINTS.remove" role="menuitem" class="danger" @click="fromMenu(() => emit('remove'))">✕ Entfernen</button>
    </div>

    <template v-if="exercise">
      <input
        v-if="editingNote"
        v-model="noteText"
        class="note-input"
        placeholder="z. B. Sitz 4, Lehne 2"
        enterkeyhint="done"
        autofocus
        @blur="finishNote"
        @keyup.enter="($event.target as HTMLInputElement).blur()"
      />
      <p v-else-if="exercise.note" class="muted small note">{{ exercise.note }}</p>
    </template>
    <p v-else class="message error">Diese Übung fehlt im Übungsstamm des Sheets.</p>

    <p v-if="last" class="muted small">{{ last }}</p>
    <p v-if="targetText" class="target">Ziel heute: <strong>{{ targetText }}</strong></p>
    <p v-if="exercise && exercise.repsMax > 0" class="muted small">Wdh: {{ exercise.repsMin }}–{{ exercise.repsMax }}</p>

    <div v-if="showWeightRow" class="weight">
      <button v-if="increment > 0" v-hint="`${HINTS.kg} Hier: ${formatNumber(increment)} kg pro Tipp.`" class="step" aria-label="Gewicht weniger" @click="stepKg(-1)">−</button>
      <label class="kg" :class="{ invalid: invalidField === 'kg' }">
        <input
          v-model="item.kg"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          placeholder="kg"
          @focus="selectAll"
          @input="emit('changed')"
        />
        <span>kg</span>
      </label>
      <button v-if="increment > 0" v-hint="`${HINTS.kg} Hier: ${formatNumber(increment)} kg pro Tipp.`" class="step" aria-label="Gewicht mehr" @click="stepKg(1)">+</button>
    </div>

    <div v-if="item.test || item.limited" class="chips">
      <button v-if="item.test" class="chip" aria-label="1RM-Test ausschalten" @click="setTest(false)">1RM-Test ✕</button>
      <button v-if="item.limited" class="chip" aria-label="Eingeschränkt ausschalten" @click="setLimited(false)">⚠ Eingeschränkt ✕</button>
    </div>

    <p v-if="item.test" class="test-hint">
      1RM-Test: ein Versuch mit 1 Wdh.<template v-if="history?.bestTest"> Bisher bestes 1RM: {{ formatNumber(history.bestTest.kg) }} kg.</template>
      Zählt nicht für Ziel, Rekorde und Progression.
    </p>

    <div v-else class="sets" :style="{ gridTemplateColumns: `repeat(${Math.max(item.reps.length, 1)}, 1fr)` }">
      <div v-for="(_, index) in item.reps" :key="index" class="set"
        :class="{ invalid: invalidField === index, 'invalid-kg': invalidField === `kg-${index}` }">
        <span class="muted small">S{{ index + 1 }}</span>
        <label v-if="perSet && item.kgs" class="set-kg">
          <input
            v-model="item.kgs[index]"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="kg"
            :aria-label="`Satz ${index + 1} Gewicht`"
            @focus="selectAll"
            @input="emit('changed')"
          />
          <span class="muted small">kg</span>
        </label>
        <button v-hint="HINTS.reps" class="step" :aria-label="`Satz ${index + 1} mehr`" @click="stepReps(index, 1)">+</button>
        <button v-if="isFilled(index) && typingIn !== index" v-hint="HINTS.repsDone" class="rep-done"
          :aria-label="`Satz ${index + 1}: ${item.reps[index]} Wiederholungen, antippen zum Zurücksetzen`" @click="clearSet(index)">{{ item.reps[index] }}</button>
        <input
          v-else
          v-model="item.reps[index]"
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          autocomplete="off"
          :placeholder="repsPlaceholder(index)"
          :class="{ filled: isFilled(index), next: nextSet === index && !isFilled(index) }"
          :aria-label="`Satz ${index + 1} Wiederholungen`"
          @focus="typingIn = index; selectAll($event)"
          @blur="typingIn = null"
          @input="emit('changed')"
        />
        <button v-hint="HINTS.reps" class="step" :aria-label="`Satz ${index + 1} weniger`" @click="stepReps(index, -1)">−</button>
      </div>
    </div>

    <div v-if="item.drops?.length && !item.test" class="drops">
      <div v-for="(drop, index) in item.drops" :key="index" class="drop"
        :class="{ invalid: invalidField === `drop-${index}`, 'invalid-kg': invalidField === `drop-kg-${index}` }">
        <span class="muted small">Drop {{ index + 1 }}</span>
        <label class="drop-kg">
          <input v-model="drop.kg" type="text" inputmode="decimal" autocomplete="off" placeholder="kg"
            :aria-label="`Drop ${index + 1} Gewicht`" @focus="selectAll" @input="emit('changed')" />
          <span class="muted small">kg</span>
        </label>
        <label class="drop-reps">
          <input v-model="drop.reps" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Wdh"
            :class="{ filled: drop.reps.trim() !== '' }" :aria-label="`Drop ${index + 1} Wiederholungen`" @focus="selectAll" @input="emit('changed')" />
          <span class="muted small">Wdh</span>
        </label>
        <button v-hint="HINTS.dropx" class="remove-drop" :aria-label="`Drop ${index + 1} entfernen`" @click="removeDrop(index)">✕</button>
      </div>
    </div>
    <label v-if="item.limited && !item.test" class="reason">Grund (optional)
      <input v-model="item.reason" type="text" maxlength="200" placeholder="z. B. Schulter links" enterkeyhint="done" @input="emit('changed')" />
    </label>
    <p v-if="item.limited && !item.test" class="muted small">Zählt nicht für Ziel, Rekorde und Progression, aber beim Volumen.</p>

    <RecordBanner
      v-if="record"
      :title="record.title"
      :detail="record.detail"
      :e1rm="record.e1rm"
      :image="record.kind === 'weight' || record.kind === 'test' ? recordPicture : undefined"
    />
  </section>
</template>

<style scoped>
.exercise.invalid { outline: 2px solid var(--error); outline-offset: -2px; }
.invalid input { border-color: var(--error); border-width: 2px; }
.exercise { position: relative; }
.title { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.menu-button { width: 44px; padding: 0; font-size: 1.4rem; line-height: 1; flex-shrink: 0; }
.menu { transform-origin: top right; animation: pop-in 380ms var(--spring-bouncy);
  position: absolute; top: 60px; right: 12px; z-index: 20; width: min(280px, calc(100% - 24px));
  display: flex; flex-direction: column; padding: 6px; border-radius: 14px; background: var(--bg);
  border: 1px solid color-mix(in srgb, var(--muted) 40%, transparent); box-shadow: 0 8px 24px rgb(0 0 0 / 18%); }
.menu button { justify-content: flex-start; text-align: left; background: none; border: none; min-height: 44px; padding: 0 12px; font-size: 1rem; color: var(--text); }
.menu button.danger { color: var(--error); }
.menu hr { width: 100%; border: none; border-top: 1px solid var(--surface); margin: 4px 0; }
.menu-curve { width: 100%; height: 40px; padding: 6px 12px 0; box-sizing: border-box; overflow: visible; }
.menu-curve polyline { fill: none; stroke: var(--muted); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.menu-curve.rising polyline { stroke: var(--done); }
.menu-info { padding: 4px 12px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { min-height: 32px; padding: 0 12px; border-radius: 999px; font-size: 0.85rem; font-weight: 600;
  color: var(--today); background: color-mix(in srgb, var(--today) 14%, var(--bg)); border: none; }
.rep-done { width: 100%; padding: 0 4px; font-weight: 600; font-size: 1rem; color: var(--text);
  background: color-mix(in srgb, var(--done) 18%, var(--bg)); border: 1px solid var(--done); }
.title h2 { padding-top: 10px; overflow-wrap: anywhere; }
.note { margin: 0; }
.note-input { width: 100%; }
.target { margin: 0; }
.weight { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.kg { flex-direction: row; align-items: center; gap: 6px; flex: 1; min-width: 110px; }
.kg input { width: 100%; text-align: center; font-weight: 600; }
.step { width: 52px; padding: 0; font-size: 1.4rem; }
.sets { display: grid; gap: 6px; }
.set-kg { display: flex; flex-direction: column; gap: 2px; }
.set-kg input { width: 100%; text-align: center; padding: 0 4px; }
.invalid-kg .set-kg input { border-color: var(--error); border-width: 2px; }
.reason input { width: 100%; }
.set { display: flex; flex-direction: column; align-items: stretch; gap: 4px; text-align: center; }
.set .step { width: auto; }
.set input { width: 100%; text-align: center; padding: 0 4px; font-weight: 600; }
/* a tracked set: green field, so it is easy to see what is done */
.set:not(.invalid) input.filled { background: color-mix(in srgb, var(--done) 18%, var(--bg)); border-color: var(--done); }
.letter { display: inline-block; min-width: 1.4em; margin-right: 6px; color: var(--today); font-weight: 700; }
.set input.next { border: 2px solid var(--accent); }
.drops { display: flex; flex-direction: column; gap: 6px; margin-left: 14px; padding-left: 10px; border-left: 2px solid var(--muted); }
.drop { display: flex; align-items: center; gap: 6px; }
.drop > .muted { flex-shrink: 0; }
label.drop-kg, label.drop-reps { flex-direction: row; align-items: center; gap: 4px; color: var(--text); font-size: 1rem; }
.drop-kg input { width: 64px; text-align: center; padding: 0 4px; }
.drop-reps input { width: 52px; text-align: center; padding: 0 4px; font-weight: 600; }
.drop:not(.invalid) .drop-reps input.filled { background: color-mix(in srgb, var(--done) 18%, var(--bg)); border-color: var(--done); }
.drop.invalid .drop-reps input, .drop.invalid-kg .drop-kg input { border-color: var(--error); border-width: 2px; }
.remove-drop { flex: 0 0 40px; width: 40px; padding: 0; margin-left: auto; }
.test-hint { margin: 0; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--today) 14%, transparent); }
@media (prefers-reduced-motion: reduce) { .menu { animation: fade-in-only 150ms; } }
</style>
