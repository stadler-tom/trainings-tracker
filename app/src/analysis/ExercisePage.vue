<script setup lang="ts">
// One exercise in detail: e1RM, record, last session, next training, charts and the last sessions.
import { computed, ref } from 'vue';
import { formatIsoDate, todayIso } from '../format';
import { formatNumber } from '../training';
import { nextTraining, oneDecimal, perSetCount, rangeLabel, sessionText, loess, rangeStart, signed, STATUS_TEXT, type AnalysisData, type ChartRange, type ExerciseStats, type Session, withoutProgress } from './analysis';
import RangeButtons from './RangeButtons.vue';
import LineChart, { type ChartMark } from './LineChart.vue';
import { dropOff, relativeStrength, repRecords } from './insights';

const props = defineProps<{ data: AnalysisData; stats: Map<string, ExerciseStats> }>();
const selected = defineModel<string | null>('selected', { required: true });

// one time range for the tile "Veränderung" and both charts
const range = ref<ChartRange>('6m');
const today = todayIso();

// dropdown: exercises grouped by muscle group (order of sheet "Muskelgruppen"), active ones or with data
const groups = computed(() => {
  const order = props.data.muscleGroups.map((g) => g.name);
  const byGroup = new Map<string, ExerciseStats[]>();
  for (const s of props.stats.values()) {
    if (!s.exercise.active && !s.sessions.length && !s.tests.length) continue;
    const group = s.exercise.muscleGroup || 'Ohne Muskelgruppe';
    byGroup.set(group, [...(byGroup.get(group) ?? []), s]);
  }
  const rank = (g: string) => (order.includes(g) ? order.indexOf(g) : order.length);
  return [...byGroup.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'de'))
    .map(([name, list]) => ({ name, items: list.map((s) => s.exercise).sort((a, b) => a.name.localeCompare(b.name, 'de')) }));
});

const current = computed<ExerciseStats | null>(() => {
  const chosen = selected.value ? props.stats.get(selected.value) : undefined;
  if (chosen) return chosen;
  const first = groups.value[0]?.items[0];
  return first ? props.stats.get(first.id) ?? null : null;
});

const firstDate = computed(() => {
  const s = current.value;
  return [s?.sessions[0]?.date, s?.tests[0]?.date].filter(Boolean).sort()[0];
});
const from = computed(() => rangeStart(range.value, today, firstDate.value));
const shown = computed(() => (current.value?.regular ?? []).filter((s) => s.date >= from.value));
const shownTests = computed(() => (current.value?.tests ?? []).filter((t) => t.date >= from.value));

const view = computed(() => {
  const s = current.value;
  if (!s) return null;
  const last = s.regular[s.regular.length - 1] ?? null;
  const first = shown.value[0] ?? null;
  const best = s.best;
  const bestTest = s.history.bestTest ?? null;
  const change = last && first && first !== last ? last.e1rm - first.e1rm : null;
  const days = props.data.days.filter((d) => d.exerciseIds.includes(s.exercise.id)).map((d) => d.name);
  return {
    group: s.exercise.muscleGroup || 'Ohne Muskelgruppe',
    days: days.join(', ') || 'keinem Tag zugeordnet',
    repRange: `${s.exercise.repsMin}–${s.exercise.repsMax}`,
    status: s.status,
    e1rm: last ? `${oneDecimal(last.e1rm)} kg` : '–',
    belowRecord: Boolean(last && best && last.e1rm < best.e1rm - 0.05),
    record: best ? `Rekord ${oneDecimal(best.e1rm)} kg am ${formatIsoDate(best.date).slice(0, 6)} (${signed(last!.e1rm - best.e1rm)})` : '',
    test: bestTest ? `Getestet: ${formatNumber(bestTest.kg)} kg am ${formatIsoDate(bestTest.date).slice(0, 6)}` : '',
    change: change === null ? '–' : `${signed(change)} kg`,
    changeClass: change === null || Math.abs(change) < 0.05 ? '' : change > 0 ? 'a-good' : 'a-bad',
    changePct: change !== null && first ? `${signed((change / first.e1rm) * 100)} % seit ${formatIsoDate(first.date)}` : 'zu wenig Einheiten im Zeitraum',
    changeLabel: `Veränderung (${rangeLabel(range.value)})`,
    last: last ? sessionText(last) : '–',
    lastDate: last ? formatIsoDate(last.date) : '',
    next: nextTraining(s, perSetCount(props.data, s)),
  };
});

// the e1RM chart spans only the days with data in the range, so it starts at the first session
const chartSpan = computed(() => {
  const dates = [...shown.value.map((x) => x.date), ...chartMarks.value.map((m) => m.date)].sort();
  return { from: dates[0] ?? from.value, to: dates[dates.length - 1] ?? today };
});

// hover box lines of one session: exact e1RM and its sets
const sessionInfo = (x: Session) => [`errechnetes e1RM ${oneDecimal(x.e1rm)} kg`, sessionText(x)];

const e1rmLine = computed(() => shown.value.map((x) => ({ date: x.date, value: x.e1rm, info: sessionInfo(x) })));
// trend over all sessions (7 nearest, about 7 weeks), then cut to the range, so the range edge has neighbours too
const trendLine = computed(() => loess((current.value?.regular ?? []).map((x) => ({ date: x.date, value: x.e1rm })), 7)
  .filter((p) => p.date >= from.value)
  .map((p) => ({ ...p, info: [`Trend ${oneDecimal(p.value)} kg`] })));

const chartMarks = computed<ChartMark[]>(() => [
  ...shown.value.filter((x) => x.isRecord).map((x) => ({
    date: x.date, value: x.e1rm, shape: 'circle' as const, color: 'var(--a-record)', info: [...sessionInfo(x), 'neuer Rekord'],
  })),
  ...shownTests.value.map((t) => ({
    date: t.date, value: t.kg, shape: 'square' as const, color: 'var(--a-text)', info: [`1RM-Test: ${formatNumber(t.kg)} kg gehoben`],
  })),
  ...(current.value?.sessions ?? []).filter((x) => x.limited !== null && x.date >= from.value).map((x) => ({
    date: x.date, value: x.e1rm, shape: 'ring' as const, color: 'var(--a-muted)',
    info: [...sessionInfo(x), x.limited ? `eingeschränkt: ${x.limited}` : 'eingeschränkt'],
  })),
]);

// volume bars of the sessions in the volume range (deload included), the newest one highlighted
const bars = computed(() => {
  const list = (current.value?.sessions ?? []).filter((x) => x.date >= from.value);
  if (!list.length) return null;
  const max = Math.max(...list.map((x) => x.volume), 1);
  return list.map((x, i) => ({
    height: `${((100 * x.volume) / max).toFixed(1)}%`,
    // share of the drop sets, drawn lighter on top of the bar
    dropShare: `${((100 * x.drops.reduce((sum, d) => sum + d.kg * d.reps, 0)) / Math.max(x.volume, 1)).toFixed(1)}%`,
    last: i === list.length - 1,
    date: x.date,
    // lines of the hover box, like the points of the e1RM chart
    info: [`Volumen ${Math.round(x.volume).toLocaleString('de-DE')} kg`, sessionText(x),
      ...(x.drops.length ? [`davon Drop ${Math.round(x.drops.reduce((sum, d) => sum + d.kg * d.reps, 0)).toLocaleString('de-DE')} kg`] : []), ...(x.deload ? ['Deload'] : []),
      ...(x.limited !== null ? [x.limited ? `eingeschränkt: ${x.limited}` : 'eingeschränkt'] : [])],
  }));
});

// hover box of the volume bars: follows the mouse and may overlap the bars (left of the mouse near the right edge)
const barsBox = ref<HTMLElement | null>(null);
const hoveredBar = ref<{ index: number; style: Record<string, string> } | null>(null);
function onBarMove(index: number, event: MouseEvent) {
  const box = barsBox.value!.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const top = `${Math.max(y - 14, 0)}px`;
  hoveredBar.value = {
    index,
    style: x > box.width - 200
      ? { right: `${box.width - x + 14}px`, top, transform: 'translateY(-100%)' }
      : { left: `${x + 14}px`, top, transform: 'translateY(-100%)' },
  };
}

// fatigue within a session: drop from the best to the weakest set
function dropText(x: Session): string {
  const d = current.value ? dropOff(x, current.value, props.data.body) : null;
  return d === null ? '–' : `−${Math.round(d)} %`;
}

// rep records: heaviest weight per rep count (information only, no records in the sense of the app)
const reps = computed(() => (current.value ? repRecords(current.value) : []));

// relative strength: e1RM as a multiple of the body weight ("0,60-faches Körpergewicht"), in the chosen range;
// the body weight itself is on the body page
const allRelative = computed(() => (current.value ? relativeStrength(current.value, props.data.body) : []));
const relative = computed(() => allRelative.value.filter((p) => p.date >= from.value));
const multiple = (ratio: number) => `${ratio.toFixed(2).replace('.', ',')}-faches Körpergewicht`;
const relativeLine = computed(() => relative.value.map((p) => ({ date: p.date, value: p.ratio, info: [multiple(p.ratio)] })));
// tile at the top: the latest value, e.g. "1,26 ×" with "Körpergewicht · 15.12."
const relativeNow = computed(() => {
  const last = allRelative.value[allRelative.value.length - 1];
  return last ? { value: `${last.ratio.toFixed(2).replace('.', ',')} ×`, date: formatIsoDate(last.date) } : null;
});
const relativeChange = computed(() => {
  const list = relative.value;
  if (list.length < 2) return null;
  const change = ((list[list.length - 1].ratio - list[0].ratio) / list[0].ratio) * 100;
  return { text: `${signed(change)} % seit ${formatIsoDate(list[0].date)}`, cls: Math.abs(change) < 0.5 ? '' : change > 0 ? 'a-good' : 'a-bad' };
});

// last 6 entries: sessions incl. deload and 1RM tests, newest first
const rows = computed(() => {
  const s = current.value;
  if (!s) return [];
  const sessions = s.sessions.map((x) => ({
    date: x.date, kg: x.kgs.every((kg) => kg === x.kg) ? formatNumber(x.kg) : x.kgs.map((kg) => formatNumber(kg)).join(' / '),
    sets: x.reps.join(' / ') + x.drops.map((d) => ` + Drop ${formatNumber(d.kg)} × ${d.reps}`).join('') + (x.deload ? ' (Deload)' : '') + (x.limited !== null ? ` (eingeschränkt${x.limited ? `: ${x.limited}` : ''})` : ''),
    e1rm: oneDecimal(x.e1rm), volume: `${Math.round(x.volume).toLocaleString('de-DE')} kg`, strong: x.isRecord, test: false,
    drop: dropText(x),
  }));
  const tests = s.tests.map((t) => ({
    date: t.date, kg: formatNumber(t.kg), sets: '1 (1RM-Test)', e1rm: 'getestet', volume: '–', strong: true, test: true, drop: '–',
  }));
  return [...sessions, ...tests].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 6);
});
</script>

<template>
  <div class="a-bar" style="align-items: flex-end; justify-content: flex-start; gap: 16px">
    <label class="a-field">
      <span class="a-label">Übung</span>
      <select class="a-select a-exercise-title" :value="current?.exercise.id" @change="selected = ($event.target as HTMLSelectElement).value">
        <optgroup v-for="g in groups" :key="g.name" :label="g.name">
          <option v-for="e in g.items" :key="e.id" :value="e.id">{{ e.name }}</option>
        </optgroup>
      </select>
    </label>
    <RangeButtons v-model="range" label="Zeitraum für Veränderung und Diagramme" />
  </div>

  <template v-if="view && current">
    <div class="a-chips">
      <span class="a-chip">{{ view.group }}</span>
      <span class="a-chip">Tag: {{ view.days }}</span>
      <span class="a-chip">Wdh: {{ view.repRange }}</span>
      <span class="a-status" :class="view.status">{{ STATUS_TEXT[view.status] }}{{ view.status === 'stalled' && current ? ` seit ${withoutProgress(current.regular)?.count} Einheiten` : '' }}</span>
    </div>

    <div class="a-tiles">
      <div class="a-tile">
        <div class="a-label">Errechnetes e1RM</div>
        <div class="a-value" v-count="view.e1rm"></div>
        <div v-if="view.belowRecord" class="a-label">{{ view.record }}</div>
        <div v-if="view.test" class="a-label" style="color: var(--a-text); font-weight: 600">{{ view.test }}</div>
      </div>
      <div class="a-tile">
        <div class="a-label">Relative Kraft</div>
        <div class="a-value" v-count="relativeNow ? relativeNow.value : '–'"></div>
        <div class="a-label">{{ relativeNow ? `Körpergewicht · Stand ${relativeNow.date}` : 'braucht eine Wiegung höchstens 14 Tage vor oder nach einer Einheit' }}</div>
      </div>
      <div class="a-tile">
        <div class="a-label">{{ view.changeLabel }}</div>
        <div class="a-value" :class="view.changeClass" v-count="view.change"></div>
        <div class="a-label">{{ view.changePct }}</div>
      </div>
      <div class="a-tile">
        <div class="a-label">Letzte Einheit</div>
        <div class="a-value mid" v-count="view.last"></div>
        <div class="a-label">{{ view.lastDate }}</div>
      </div>
      <div class="a-tile framed">
        <div class="a-label">Nächstes Training</div>
        <div class="a-value" v-count="view.next.kg"></div>
        <div class="a-label">{{ view.next.hint }}</div>
      </div>
    </div>

    <section class="a-card">
      <div class="a-bar" style="gap: 8px">
        <h2>Verlauf errechnetes e1RM</h2>
      </div>
      <div class="a-legend">
        <span><span style="width: 18px; height: 2px; background: var(--a-chart); opacity: 0.45; display: inline-block"></span>e1RM je Einheit</span>
        <span><span style="width: 18px; height: 4px; background: var(--a-chart); display: inline-block"></span>Trend (geglättet aus je 7 benachbarten Einheiten)</span>
        <span><span class="a-dot" style="width: 10px; height: 10px; background: var(--a-record)"></span>neuer Rekord</span>
        <span><span style="width: 10px; height: 10px; background: var(--a-text); display: inline-block"></span>1RM-Test (gehoben)</span>
        <span><span class="a-dot" style="width: 10px; height: 10px; border: 2px solid var(--a-muted); background: var(--a-surface)"></span>eingeschränkt (nicht in der Linie)</span>
      </div>
      <LineChart
        :lines="[
          { points: e1rmLine, color: 'var(--a-chart)', dots: true, width: 1.5, opacity: 0.45, name: 'Einheiten' },
          { points: trendLine, color: 'var(--a-chart)', width: 3.5, name: 'Trend' },
        ]"
        :marks="chartMarks"
        :from="chartSpan.from"
        :to="chartSpan.to"
        label="Linienchart errechnetes e1RM je Einheit"
      />
    </section>

    <div style="display: flex; flex-wrap: wrap; gap: 20px; align-items: stretch">
      <section class="a-card" style="flex: 1 1 420px; min-width: 0">
        <div class="a-bar" style="gap: 8px">
          <h2>Volumen je Einheit (kg × Wdh)</h2>
        </div>
        <div v-if="bars?.some((b) => b.dropShare !== '0.0%')" class="a-legend">
          <span><span class="a-dot" style="width: 10px; height: 10px; border-radius: 2px; background: color-mix(in srgb, var(--a-chart) 35%, var(--a-surface))"></span>Anteil Drop-Sätze</span>
        </div>
        <div v-if="bars" ref="barsBox" style="position: relative" @mouseleave="hoveredBar = null">
          <div role="img" aria-label="Säulenchart Volumen je Einheit"
            :style="{ height: '180px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: bars.length > 20 ? '2px' : '2%', borderBottom: '1px solid var(--a-line)' }">
            <div v-for="(b, i) in bars" :key="i" class="a-bar-col" @mousemove="onBarMove(i, $event)"
              :style="{ flex: '1 1 0', maxWidth: '25%', height: b.height, background: b.last ? 'var(--a-chart)' : 'var(--a-neutral)', borderRadius: '3px 3px 0 0',
                outline: hoveredBar?.index === i ? '2px solid var(--a-text)' : 'none', outlineOffset: '1px' }">
              <div v-if="b.dropShare !== '0.0%'" class="a-bar-drop"
                :style="{ height: b.dropShare, background: 'color-mix(in srgb, var(--a-chart) 35%, var(--a-surface))', borderRadius: '3px 3px 0 0' }"></div>
            </div>
          </div>
          <div v-if="hoveredBar" class="a-chart-info" :style="hoveredBar.style" role="status">
            <strong>{{ formatIsoDate(bars[hoveredBar.index].date) }}</strong>
            <div v-for="line in bars[hoveredBar.index].info" :key="line">{{ line }}</div>
          </div>
        </div>
        <p v-else class="a-note">Keine Einheit in diesem Zeitraum.</p>
      </section>
      <section class="a-card" style="flex: 1 1 420px; min-width: 0">
        <h2>Letzte Einheiten</h2>
        <div class="a-scroll">
          <table class="a-table">
            <thead><tr><th>Datum</th><th>kg</th><th>Sätze</th><th class="num">e1RM</th><th class="num" title="Abfall vom besten zum schwächsten Satz">Abfall</th><th class="num">Volumen</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="r.date + r.sets">
                <td>{{ formatIsoDate(r.date) }}</td>
                <td>{{ r.kg }}</td>
                <td>{{ r.sets }}</td>
                <td class="num" :style="{ fontWeight: r.strong ? 700 : 400, color: r.strong && !r.test ? 'var(--a-record)' : undefined }">{{ r.e1rm }}</td>
                <td class="num">{{ r.drop }}</td>
                <td class="num">{{ r.volume }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="!rows.length" class="a-note">Noch keine Einheit gespeichert.</p>
        </div>
        <p class="a-note">Abfall: wie viele Wiederholungen der schwächste Satz unter dem besten liegt, in Prozent (z. B. 15 → 11 = −27 %; bei unterschiedlichen Gewichten umgerechnet auf das schwerste). Steigt er über Wochen, ist das ein frühes Zeichen für Ermüdung.</p>
      </section>
    </div>

    <div style="display: flex; flex-wrap: wrap; gap: 20px; align-items: stretch">
      <section class="a-card" style="flex: 1 1 420px; min-width: 0">
        <div class="a-bar" style="gap: 8px">
          <h2>Relative Kraft</h2>
          <strong v-if="relativeChange" :class="relativeChange.cls">{{ relativeChange.text }}</strong>
        </div>
        <LineChart
          v-if="relativeLine.length"
          :lines="[{ points: relativeLine, color: 'var(--a-chart)', dots: true }]"
          :from="relativeLine[0].date"
          :to="relativeLine[relativeLine.length - 1].date"
          :digits="2"
          label="Linienchart relative Kraft je Einheit"
        />
        <p v-else class="a-note">Keine Einheit mit einer Wiegung in der Nähe (höchstens 14 Tage Abstand) in diesem Zeitraum.</p>
        <p class="a-note">Steigt die Linie, während das Körpergewicht fällt, verlierst du Fett und keine Kraft.</p>
      </section>
      <section class="a-card" style="flex: 1 1 420px; min-width: 0">
        <h2>Wiederholungsrekorde</h2>
        <div v-if="reps.length" class="a-scroll">
          <table class="a-table">
            <thead><tr><th class="num">Wdh</th><th class="num">kg</th><th>am</th></tr></thead>
            <tbody>
              <tr v-for="r in reps" :key="r.reps" :class="{ 'a-muted': r.beaten }">
                <td class="num">{{ r.reps }}</td>
                <td class="num">{{ formatNumber(r.kg) }}</td>
                <td>{{ formatIsoDate(r.date) }}<template v-if="r.beaten"> · überholt</template></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="a-note">Noch keine Einheit gespeichert.</p>
        <p class="a-note">Schwerstes Gewicht je Wiederholungszahl, ohne Drops, 1RM-Tests und eingeschränkte Sätze. „Überholt“: mit mindestens diesem Gewicht wurden schon mehr Wiederholungen geschafft. Nur zur Information, zählt nicht als Rekord.</p>
      </section>
    </div>
  </template>
  <p v-else class="a-note">Im Übungsstamm gibt es noch keine Übung.</p>
</template>
