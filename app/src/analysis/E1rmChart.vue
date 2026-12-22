<script setup lang="ts">
// The e1RM chart of one exercise in a time range: sessions, trend, records, 1RM tests and limited sessions.
// Used by the exercise page and, per exercise of a chosen day, by the overview.
import { computed } from 'vue';
import { todayIso } from '../format';
import { formatNumber } from '../training';
import { loess, oneDecimal, sessionText, type ExerciseStats, type Session } from './analysis';
import LineChart, { type ChartMark } from './LineChart.vue';

const props = defineProps<{ stats: ExerciseStats; from: string; legend?: boolean }>();
const today = todayIso();

const shown = computed(() => props.stats.regular.filter((s) => s.date >= props.from));
const shownTests = computed(() => props.stats.tests.filter((t) => t.date >= props.from));

// hover box lines of one session: exact e1RM and its sets
const sessionInfo = (x: Session) => [`errechnetes e1RM ${oneDecimal(x.e1rm)} kg`, sessionText(x)];

const e1rmLine = computed(() => shown.value.map((x) => ({ date: x.date, value: x.e1rm, info: sessionInfo(x) })));
// trend over all sessions (7 nearest, about 7 weeks), then cut to the range, so the range edge has neighbours too
const trendLine = computed(() => loess(props.stats.regular.map((x) => ({ date: x.date, value: x.e1rm })), 7)
  .filter((p) => p.date >= props.from)
  .map((p) => ({ ...p, info: [`Trend ${oneDecimal(p.value)} kg`] })));

const chartMarks = computed<ChartMark[]>(() => [
  ...shown.value.filter((x) => x.isRecord).map((x) => ({
    date: x.date, value: x.e1rm, shape: 'circle' as const, color: 'var(--a-record)', info: [...sessionInfo(x), 'neuer Rekord'],
  })),
  ...shownTests.value.map((t) => ({
    date: t.date, value: t.kg, shape: 'square' as const, color: 'var(--a-text)', info: [`1RM-Test: ${formatNumber(t.kg)} kg gehoben`],
  })),
  ...props.stats.sessions.filter((x) => x.limited !== null && x.date >= props.from).map((x) => ({
    date: x.date, value: x.e1rm, shape: 'ring' as const, color: 'var(--a-muted)',
    info: [...sessionInfo(x), x.limited ? `eingeschränkt: ${x.limited}` : 'eingeschränkt'],
  })),
]);

// the chart spans only the days with data in the range, so it starts at the first session
const chartSpan = computed(() => {
  const dates = [...shown.value.map((x) => x.date), ...chartMarks.value.map((m) => m.date)].sort();
  return { from: dates[0] ?? props.from, to: dates[dates.length - 1] ?? today };
});
</script>

<template>
  <div v-if="legend !== false" class="a-legend">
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
    :label="`Linienchart errechnetes e1RM je Einheit, ${stats.exercise.name}`"
  />
</template>
