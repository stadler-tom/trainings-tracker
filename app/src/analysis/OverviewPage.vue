<script setup lang="ts">
// Start page: all active exercises grouped by muscle group, with status and next training.
import { computed, ref, watch } from 'vue';
import { addDays, formatIsoDate, todayIso } from '../format';
import { formatNumber } from '../training';
import { e1rmChangeSince, nextTraining, perSetCount, rangeStart, sessionText, oneDecimal, signed, STATUS_TEXT, type AnalysisData, type ChartRange, type ExerciseStats } from './analysis';
import RangeButtons from './RangeButtons.vue';
import E1rmChart from './E1rmChart.vue';
import VolumeChart from './VolumeChart.vue';
import DashboardPanel from './DashboardPanel.vue';
import ToggleSwitch from './ToggleSwitch.vue';
import { lifetime } from './dashboard';

const props = defineProps<{ data: AnalysisData; stats: Map<string, ExerciseStats> }>();
const emit = defineEmits<{ open: [id: string]; go: [page: 'body' | 'volume', week?: string] }>();

const today = todayIso();
const SIX_WEEKS_AGO = addDays(today, -42);
const MONTH_AGO = addDays(today, -30);
// the chosen day lives in the app (and the address), so it survives a visit to an exercise; a day that no
// longer exists (renamed or deleted in the plan) falls back to "Alle"
const chosenDay = defineModel<string>('day', { default: 'Alle' });
const day = computed({
  get: () => (chosenDay.value === 'Alle' || props.data.days.some((d) => d.name === chosenDay.value) ? chosenDay.value : 'Alle'),
  set: (value: string) => { chosenDay.value = value; },
});
const onlyStalled = ref(false);

// a chosen day: below the table the e1RM and volume chart of each of its exercises, in the order of the plan,
// so there is no need to switch to the exercise page and back (one time range for all of them)
const range = ref<ChartRange>('6m');
const dayCharts = computed(() => {
  const plan = props.data.days.find((d) => d.name === day.value);
  if (!plan) return null;
  const list = [...new Set(plan.exerciseIds)].map((id) => props.stats.get(id)).filter((s): s is ExerciseStats => Boolean(s));
  const first = list.flatMap((s) => [s.sessions[0]?.date, s.tests[0]?.date]).filter(Boolean).sort()[0];
  const from = rangeStart(range.value, todayIso(), first);
  return list.map((s) => {
    const last = s.regular[s.regular.length - 1];
    return { stats: s, from, e1rm: last ? `${oneDecimal(last.e1rm)} kg` : '–' };
  });
});

// the list of all exercises folds away (per device), e.g. to look only at the charts of a day
const LIST_KEY = 'tt.analysis.listCollapsed';
// on the dashboard ("Alle") the choice is remembered; a chosen day always opens with the list
const allCollapsed = ref((() => { try { return localStorage.getItem(LIST_KEY) === '1'; } catch { return false; } })());
const dayCollapsed = ref(false);
watch(day, () => { dayCollapsed.value = false; });
const listCollapsed = computed(() => (day.value === 'Alle' ? allCollapsed.value : dayCollapsed.value));
function toggleList() {
  if (day.value !== 'Alle') { dayCollapsed.value = !dayCollapsed.value; return; }
  allCollapsed.value = !allCollapsed.value;
  try { localStorage.setItem(LIST_KEY, allCollapsed.value ? '1' : '0'); } catch { /* stays for this visit */ }
}
const life = computed(() => lifetime(props.data, props.stats, todayIso()));
const rowCount = computed(() => groups.value.reduce((n, g) => n + g.rows.length, 0));

const daysOf = (id: string) => props.data.days.filter((d) => d.exerciseIds.includes(id)).map((d) => d.name);

interface Row {
  id: string; name: string; days: string; lastDate: string; lastValues: string; e1rm: string;
  delta: string; deltaClass: string; spark: string; status: ExerciseStats['status']; next: string;
}

function rowOf(s: ExerciseStats): Row {
  const last = s.regular[s.regular.length - 1];
  const change = e1rmChangeSince(s, SIX_WEEKS_AGO);
  const tail = s.regular.slice(-12).map((x) => x.e1rm);
  const lo = Math.min(...tail), hi = Math.max(...tail);
  const spark = tail.length > 1
    ? tail.map((v, i) => `${((i * 120) / (tail.length - 1)).toFixed(1)},${(28 - (24 * (v - lo)) / Math.max(hi - lo, 0.1)).toFixed(1)}`).join(' ')
    : '';
  const setCount = perSetCount(props.data, s);
  const next = nextTraining(s, setCount);
  const inc = s.exercise.increment;
  const nextText = setCount || s.status === 'jump' || !last || inc <= 0 || next.kg.includes('(')
    ? next.kg
    : `${next.kg} · ab ${s.exercise.repsMax} Wdh in einem Satz → ${formatNumber(last.kg + inc)} kg`;
  return {
    id: s.exercise.id, name: s.exercise.name, days: daysOf(s.exercise.id).join(', ') || '–',
    lastDate: last ? formatIsoDate(last.date).slice(0, 6) : '–',
    lastValues: last ? sessionText(last) : '–',
    e1rm: last ? oneDecimal(last.e1rm) : '–',
    delta: change === null ? '–' : `${signed(change)} kg`,
    deltaClass: change === null || Math.abs(change) < 0.05 ? '' : change > 0 ? 'a-good' : 'a-bad',
    spark, status: s.status, next: nextText,
  };
}

const active = computed(() => [...props.stats.values()].filter((s) => s.exercise.active));
// exercises of the chosen training day; the tiles and the table follow this choice
const ofDay = computed(() => (day.value === 'Alle' ? active.value : active.value.filter((s) => daysOf(s.exercise.id).includes(day.value))));

const tiles = computed(() => ({
  up: ofDay.value.filter((s) => (e1rmChangeSince(s, SIX_WEEKS_AGO) ?? 0) > 0.05).length,
  stalled: ofDay.value.filter((s) => s.status === 'stalled').length,
  records: ofDay.value.reduce((n, s) => n + s.regular.filter((x) => x.isRecord && x.date >= MONTH_AGO).length, 0),
  jump: ofDay.value.filter((s) => s.status === 'jump').length,
}));

const groups = computed(() => {
  const order = props.data.muscleGroups.map((g) => g.name);
  const byGroup = new Map<string, Row[]>();
  for (const s of ofDay.value) {
    if (onlyStalled.value && s.status !== 'stalled') continue;
    const group = s.exercise.muscleGroup || 'Ohne Muskelgruppe';
    byGroup.set(group, [...(byGroup.get(group) ?? []), rowOf(s)]);
  }
  const rank = (g: string) => (order.includes(g) ? order.indexOf(g) : order.length);
  return [...byGroup.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'de'))
    .map(([name, rows]) => ({ name, rows: rows.sort((a, b) => a.name.localeCompare(b.name, 'de')) }));
});

// running stagger index over group headers and rows; rows after the 20th appear together
const STAGGER_MAX = 20;
const staggered = computed(() => {
  let index = 0;
  return groups.value.map((g) => ({
    ...g,
    index: Math.min(index++, STAGGER_MAX),
    rows: g.rows.map((r) => ({ ...r, index: Math.min(index++, STAGGER_MAX) })),
  }));
});
</script>

<template>
  <div class="a-bar">
    <h1>{{ day === 'Alle' ? 'Übersicht' : day }}</h1>
    <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center">
      <div v-glide class="a-segments" role="group" aria-label="Trainingstag">
        <button v-for="d in ['Alle', ...data.days.map((x) => x.name)]" :key="d" type="button" :aria-pressed="day === d" @click="day = d">{{ d === 'Alle' ? 'Dashboard' : d }}</button>
      </div>
      <ToggleSwitch v-model="onlyStalled" label="Nur Stagnation" />
    </div>
  </div>

  <!-- "Alle": the dashboard; the list of all exercises sits folded below it -->
  <DashboardPanel v-if="day === 'Alle'" :data="data" :stats="stats" @open="emit('open', $event)" @go="(p, week) => emit('go', p, week)" />

  <div v-else class="a-tiles">
    <div class="a-tile"><div class="a-label">Übungen mit Fortschritt</div><div class="a-value a-good" v-count="tiles.up"></div><div class="a-label">e1RM über 6 Wochen gestiegen</div></div>
    <div class="a-tile"><div class="a-label">Stagnation</div><div class="a-value" style="color: var(--a-warn)" v-count="tiles.stalled"></div><div class="a-label">3 Einheiten in Folge ohne Fortschritt</div></div>
    <div class="a-tile"><div class="a-label">Rekorde im letzten Monat</div><div class="a-value" style="color: var(--a-record)" v-count="tiles.records"></div><div class="a-label">neue e1RM-Bestwerte</div></div>
    <div class="a-tile"><div class="a-label">Gewichtssprung fällig</div><div class="a-value" v-count="tiles.jump"></div><div class="a-label">beim nächsten Training</div></div>
  </div>

  <section class="a-card" style="padding: 8px 12px; gap: 0">
    <button type="button" class="list-toggle" :aria-expanded="!listCollapsed" aria-controls="overview-list" @click="toggleList">
      <span class="chevron" aria-hidden="true">▾</span>
      <span class="a-card-title">{{ day === 'Alle' ? 'Alle Übungen' : 'Übungen' }}</span> <span class="a-label">{{ rowCount }}</span>
      <span v-if="day === 'Alle'" class="a-label life">
        Seit Beginn <b>{{ life.trainings.toLocaleString('de-DE') }} Trainings</b> ·
        <b>{{ life.tons.toLocaleString('de-DE', { maximumFractionDigits: 1 }) }} t</b> bewegt{{ life.whales >= 0.1 ? ` = ${life.whales.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${life.whales >= 1 && life.whales < 1.05 ? 'Blauwal' : 'Blauwale'} 🐋` : '' }} ·
        <b>{{ life.reps.toLocaleString('de-DE') }} Wdh</b> ·
        {{ life.year }}: {{ life.yearTrainings }} Trainings, {{ life.yearRecords }} Rekorde
      </span>
    </button>
    <!-- folds with its height (grid rows 1fr → 0fr), the choice stays on this device -->
    <div id="overview-list" class="list-fold" :class="{ folded: listCollapsed }" :inert="listCollapsed">
    <div class="list-fold-inner a-scroll">
    <table class="a-table" style="min-width: 980px">
      <thead>
        <tr>
          <th>Übung</th><th>Tag</th><th>Letzte Einheit</th><th>Letzte Werte</th><th class="num">e1RM</th>
          <th class="num">6 Wochen</th><th>Verlauf</th><th>Status</th><th>Nächstes Training</th>
        </tr>
      </thead>
      <!-- rows fade in one after the other, 50 ms apart (stagger index in --i) -->
      <TransitionGroup tag="tbody" name="a-stagger" appear>
        <template v-for="g in staggered" :key="g.name">
        <tr class="group" :style="{ '--i': g.index }"><th colspan="9" scope="colgroup">{{ g.name }}</th></tr>
        <tr v-for="r in g.rows" :key="r.id" :style="{ '--i': r.index }">
          <td><button type="button" class="a-link" @click="emit('open', r.id)">{{ r.name }}</button></td>
          <td>{{ r.days }}</td>
          <td>{{ r.lastDate }}</td>
          <td>{{ r.lastValues }}</td>
          <td class="num" style="font-weight: 600">{{ r.e1rm }}</td>
          <td class="num" :class="r.deltaClass">{{ r.delta }}</td>
          <td style="padding: 4px 8px">
            <svg v-if="r.spark" viewBox="0 0 120 32" width="120" height="32" aria-hidden="true" style="display: block">
              <polyline :points="r.spark" fill="none" stroke="var(--a-chart)" stroke-width="2" stroke-linejoin="round" />
            </svg>
          </td>
          <td><span class="a-status" :class="r.status">{{ STATUS_TEXT[r.status] }}</span></td>
          <td>{{ r.next }}</td>
        </tr>
        </template>
      </TransitionGroup>
    </table>
    <p v-if="!groups.length" class="a-note" style="padding: 12px 8px">Keine Übung passt zu diesem Filter.</p>
    </div>
    </div>
  </section>

  <template v-if="dayCharts?.length">
    <div class="a-bar" style="margin-top: 8px">
      <h2>Verläufe {{ day }}</h2>
      <RangeButtons v-model="range" label="Zeitraum der Verläufe" />
    </div>
    <!-- the blocks come in one after another; keyed by the day, so a new day staggers again, a new range does not -->
    <TransitionGroup :key="day" tag="div" name="a-stagger" appear class="day-charts-list">
    <section v-for="(c, i) in dayCharts" :key="c.stats.exercise.id" class="a-card day-charts" :style="{ '--i': i * 2 }">
      <div class="a-bar" style="gap: 12px; justify-content: flex-start">
        <h2><button type="button" class="a-link" @click="emit('open', c.stats.exercise.id)">{{ c.stats.exercise.name }}</button></h2>
        <span class="a-label">e1RM {{ c.e1rm }}</span>
        <span class="a-status" :class="c.stats.status">{{ STATUS_TEXT[c.stats.status] }}</span>
      </div>
      <div class="day-charts-row">
        <div class="day-chart-e1rm">
          <h3 class="a-card-sub">Verlauf errechnetes e1RM</h3>
          <E1rmChart :stats="c.stats" :from="c.from" :legend="i === 0" />
        </div>
        <div class="day-chart-volume">
          <h3 class="a-card-sub">Volumen je Einheit (kg × Wdh)</h3>
          <div class="day-chart-bottom"><VolumeChart :stats="c.stats" :from="c.from" /></div>
        </div>
      </div>
    </section>
    </TransitionGroup>
  </template>
</template>

<style scoped>
.day-charts-list { display: flex; flex-direction: column; gap: inherit; }
.list-toggle { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px; border: none; background: none; border-radius: 10px;
  font: inherit; font-weight: 600; color: var(--a-text); cursor: pointer; text-align: left; transition: background-color 160ms; }
.life { margin-left: auto; font-weight: 400; text-align: right; }
.life b { font-weight: 600; color: var(--a-text); }
.list-toggle:hover { background: var(--a-hover, color-mix(in srgb, var(--a-text) 6%, transparent)); }
.chevron { display: inline-block; transition: transform 360ms var(--a-spring); }
.list-toggle[aria-expanded='false'] .chevron { transform: rotate(-90deg); }
.list-fold { display: grid; grid-template-rows: 1fr; transition: grid-template-rows 420ms var(--a-spring); }
.list-fold.folded { grid-template-rows: 0fr; }
.list-fold-inner { min-height: 0; overflow: hidden; }
/* space under the table only while it is open, so the folded bar has the same space above and below */
.list-fold:not(.folded) .list-fold-inner { padding: 10px 0 4px; }
.list-fold:not(.folded) .list-fold-inner { overflow-x: auto; }
@media (prefers-reduced-motion: reduce) { .list-fold, .chevron { transition: none; } }
/* e1RM wider on the left, volume on the right; below each other on a narrow window */
.day-charts-row { display: flex; flex-wrap: wrap; gap: 20px; align-items: stretch; }
.day-chart-e1rm { flex: 3 1 460px; min-width: 0; }
.day-chart-volume { flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; }
/* titles side by side at the top, the bars stand on the same line as the e1RM chart's axis */
.day-chart-bottom { margin-top: auto; padding-bottom: 30px; }
.day-charts h3 { margin: 0 0 6px; font-weight: 600; }
</style>
