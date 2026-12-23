<script setup lang="ts">
// Dashboard of the overview ("Alle"): this week, next training, recomposition, key figures,
// training calendar, sets per muscle group, volume per day and the latest records.
import { computed, ref } from 'vue';
import { weekStart } from '../body';
import { addDays, formatIsoDate, todayIso } from '../format';
import { formatNumber } from '../training';
import { oneDecimal, signed, type AnalysisData, type ExerciseStats } from './analysis';
import {
  adherence, dayVolumes, monthCalendar, trainingMonths, groupSets, groupsInTarget, latestRecords, nextDay, pushPull, recompSeries, strengthSum, weekStatus, daySummaries, type DayVolume,
} from './dashboard';

const props = defineProps<{ data: AnalysisData; stats: Map<string, ExerciseStats> }>();
// go: a tile leads to its page (recomposition → Körper, muscle groups → Volumen)
const emit = defineEmits<{ open: [id: string]; go: [page: 'body' | 'volume', week?: string] }>();

const today = todayIso();
const lastWeek = addDays(weekStart(today), -7);   // the muscle group tile checks the last full week; its link opens it
const week = computed(() => weekStatus(props.data, today));
const next = computed(() => nextDay(props.data, props.stats, today));
const recomp = computed(() => recompSeries(props.data, props.stats, today));
const adh = computed(() => adherence(props.data, today));
const sum = computed(() => strengthSum(props.data, props.stats, today));
const balance = computed(() => pushPull(props.data, today));
const target = computed(() => groupsInTarget(props.data, today));
// calendar: one month, Monday to Sunday; the buttons go back to the first month with a training
const adhOpen = ref(false);   // explanation box of the adherence tile
const month = ref(today.slice(0, 7));
const months = computed(() => trainingMonths(props.data, today));
const cal = computed(() => monthCalendar(props.data, month.value, today));
const monthName = computed(() => new Date(`${month.value}-15T12:00:00Z`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }));
function shiftMonth(step: -1 | 1) {
  const [y, m] = month.value.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + step, 1));
  month.value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
const monthTrainings = computed(() => cal.value.flat().filter((d) => d.inMonth && d.days.length).length);
const sets = computed(() => groupSets(props.data, weekStart(today), today).filter((g) => g.state !== 'none' || g.sets > 0));
const volumes = computed(() => dayVolumes(props.data, today));
const records = computed(() => latestRecords(props.stats, 4));

/** ISO calendar week of a date (Thursday rule). */
function isoWeek(iso: string): number {
  const d = new Date(Date.parse(iso));
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

const kg = (v: number) => `${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })} kg`;
/** tooltip of a volume row: the single trainings behind the two averages */
const volTip = (v: DayVolume) => {
  const line = (s: { date: string; volume: number }[]) => s.map((x) => `${tons(x.volume)} (${formatIsoDate(x.date).slice(0, 6)})`).join(' · ');
  return `Letzte Trainings: ${line(v.recent)}\nVor 6 Wochen: ${line(v.earlier)}`;
};
const tons = (v: number) => `${(v / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`;
const tone = (change: number | null, good = 0.5) => (change === null || Math.abs(change) < good ? '' : change > 0 ? 'a-good' : 'a-bad');

// recomposition: both lines on their own scale in one small chart
const recompPaths = computed(() => {
  const r = recomp.value;
  const weeks = [...new Set([...r.strength, ...r.weight].map((p) => p.week))].sort();
  const x = (w: string) => (weeks.length > 1 ? (weeks.indexOf(w) / (weeks.length - 1)) * 216 + 2 : 110);
  const line = (list: { week: string; value: number }[]) => {
    if (list.length < 2) return '';
    const lo = Math.min(...list.map((p) => p.value));
    const hi = Math.max(...list.map((p) => p.value));
    const y = (v: number) => (hi > lo ? 50 - ((v - lo) / (hi - lo)) * 44 : 28);
    return list.map((p) => `${x(p.week).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  };
  return { strength: line(r.strength), weight: line(r.weight) };
});
const weightTone = computed(() => {
  const c = recomp.value.weightChange;
  const t = props.data.settings.weightTarget;
  return c === null || Math.abs(c) < 0.2 ? '' : (t < 0 ? c < 0 : t > 0 ? c > 0 : false) ? 'a-good' : 'a-warn';
});

const balanceText = computed(() => {
  const r = balance.value.ratio;
  if (r === null) return { value: '–', hint: 'zu wenig Sätze in 4 Wochen', cls: '' };
  const value = `${r.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} : 1`;
  if (r > 1.25) return { value, hint: 'mehr Drücken als Ziehen', cls: 'a-warn' };
  if (r < 0.8) return { value, hint: 'mehr Ziehen als Drücken', cls: 'a-warn' };
  return { value, hint: 'ausgeglichen', cls: 'a-good' };
});

// one colour for a completed training day, grey for deload; planned days only get a dashed frame
const calColor = (d: { days: string[]; deload: boolean }) =>
  !d.days.length ? 'transparent' : d.deload ? 'color-mix(in srgb, var(--a-muted) 55%, var(--a-surface))' : 'var(--a-chart)';
// hover box of a calendar day, the same box as at the volume bars: follows the mouse, left of it near the right edge
type CalDay = { date: string; days: string[]; planned: string[]; volume: number; deload: boolean; inMonth: boolean };
const calInfo = (d: CalDay) => [
  ...(d.days.length ? [d.days.join(' + '), ...(d.deload ? ['Deload'] : []), `Volumen ${Math.round(d.volume).toLocaleString('de-DE')} kg`] : []),
  ...(!d.days.length && d.planned.length ? [`geplant: ${d.planned.join(' + ')}`] : []),
];
const calLabel = (d: CalDay) => [formatIsoDate(d.date), ...calInfo(d)].join(', ');
// hover box of a trained day: the summary like in the app's history
const calSummaries = computed(() => (calHover.value?.day.days.length ? daySummaries(props.data, props.stats, calHover.value.day.date) : []));
const setText = (sets: { kg: number; reps: number }[]) => sets.map((s) => `${formatNumber(s.kg)} × ${s.reps}`).join(' · ');
const calBox = ref<HTMLElement | null>(null);
const calHover = ref<{ day: CalDay; style: Record<string, string> } | null>(null);
function onCalMove(d: CalDay, event: MouseEvent) {
  if (!calInfo(d).length) { calHover.value = null; return; }
  const box = calBox.value!.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  // above the mouse in the lower half, below it in the upper half, so the larger summary fits
  const vertical = y > box.height / 2 ? { top: `${Math.max(y - 14, 0)}px`, transform: 'translateY(-100%)' } : { top: `${y + 18}px`, transform: 'none' };
  calHover.value = { day: d, style: x > box.width - 340
    ? { left: 'auto', right: `${box.width - x + 14}px`, ...vertical }
    : { left: `${x + 14}px`, ...vertical } };
}
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const setBar = (g: { sets: number; max: number | null; min: number | null }) => `${Math.min(100, (100 * g.sets) / Math.max(g.max ?? g.min ?? 1, g.sets, 1))}%`;
const setColor = (state: string) => (state === 'in' ? 'var(--a-good)' : state === 'over' ? 'var(--a-warn)' : 'var(--a-chart)');
</script>

<template>
  <TransitionGroup tag="div" name="a-stagger" appear class="dash">
    <section key="week" class="a-card dash-card s4" style="--i: 0">
      <div class="dash-titles"><h2>Diese Woche</h2><span class="a-card-sub">KW {{ isoWeek(week.week) }} · {{ week.streak ? `Serie ${week.streak} ${week.streak === 1 ? 'Woche' : 'Wochen'}` : 'noch keine Serie' }}{{ week.deload ? ` · ${week.deload}` : '' }}</span></div>
      <div class="dash-head"><span class="dash-big">{{ week.done }} / {{ week.planned }} Trainings</span>
        <span :class="week.missing.length ? '' : 'a-good'">{{ week.missing.length ? `${week.missing.join(', ')} ${week.missing.length === 1 ? 'fehlt' : 'fehlen'} noch` : 'Woche komplett ✓' }}</span></div>
      <div class="dash-slots">
        <span v-for="(s, i) in week.slots" :key="i" class="dash-slot" :class="{ done: s.done }">{{ s.label }}{{ s.done ? ' ✓' : '' }}</span>
      </div>
    </section>

    <section key="next" class="a-card dash-card s2" style="--i: 1">
      <div class="dash-titles"><h2>Nächstes Training</h2></div>
      <div class="dash-fill">
      <template v-if="next">
        <span class="dash-big">{{ next.day }} · {{ next.weekday }}</span>
        <span v-for="u in next.ups.slice(0, 3)" :key="u">↑ {{ u }}</span>
        <span class="a-label">{{ next.ups.length > 3 ? `+ ${next.ups.length - 3} weitere ↑, ` : '' }}{{ next.rest ? `${next.rest} ${next.rest === 1 ? 'Übung hält' : 'Übungen halten'}` : '' }}</span>
      </template>
      <span v-else class="a-note">Keine Wochentage im Plan eingetragen.</span>
      </div>
    </section>

    <section key="recomp" class="a-card dash-card dash-go s2" style="--i: 2" role="link" tabindex="0" aria-label="Rekomposition, zur Seite Körper"
      @click="emit('go', 'body')" @keydown.enter="emit('go', 'body')">
      <div class="dash-head"><div class="dash-titles"><h2>Rekomposition</h2><span class="a-card-sub">letzte 12 Wochen</span></div>
        <span :class="recomp.light === 'green' ? 'a-good' : recomp.light === 'red' ? 'a-bad' : recomp.light === 'yellow' ? 'a-warn' : 'a-label'">{{ recomp.verdict }}</span></div>
      <div class="dash-head">
        <span class="dash-mid" :class="tone(recomp.strengthChange)">Kraft {{ recomp.strengthChange === null ? '–' : `${signed(recomp.strengthChange)} %` }}</span>
        <span class="dash-mid" :class="weightTone">Gewicht {{ recomp.weightChange === null ? '–' : `${signed(recomp.weightChange)} kg` }}</span>
      </div>
      <svg viewBox="0 0 220 56" width="100%" height="56" role="img"
        :aria-label="`Grundübungs-Summe und Körpergewicht über 12 Wochen: Kraft ${recomp.strengthChange === null ? 'unbekannt' : signed(recomp.strengthChange) + ' %'}, Gewicht ${recomp.weightChange === null ? 'unbekannt' : signed(recomp.weightChange) + ' kg'}`">
        <polyline v-if="recompPaths.strength" :points="recompPaths.strength" fill="none" stroke="var(--a-chart)" stroke-width="2.5" stroke-linejoin="round" />
        <polyline v-if="recompPaths.weight" :points="recompPaths.weight" fill="none" stroke="var(--a-good)" stroke-width="2.5" stroke-dasharray="5 3" stroke-linejoin="round" />
      </svg>
      <span class="a-label">— Grundübungs-Summe · - - Körpergewicht (Ø Woche)</span>
    </section>

    <section key="adh" class="a-card dash-card dash-explain" style="--i: 3" tabindex="0"
      :aria-describedby="adh ? 'adh-info' : undefined" @mouseenter="adhOpen = true" @mouseleave="adhOpen = false" @focus="adhOpen = true" @blur="adhOpen = false">
      <div class="dash-titles"><h2>Plantreue <span class="dash-info" aria-hidden="true">ⓘ</span></h2><span class="a-card-sub">letzte 12 Wochen</span></div>
      <div class="dash-fill">
      <span class="dash-big" v-count="adh ? `${adh.percent} %` : '–'"></span>
      <span class="a-label">{{ adh ? `${adh.done} von ${adh.planned} Trainings` : 'noch keine volle Woche' }}</span>
      </div>
      <!-- explanation and the weeks behind the figure, the box of the charts -->
      <div v-if="adh" v-show="adhOpen" id="adh-info" class="a-chart-info dash-pop" role="tooltip">
        <strong>Plantreue</strong>
        <div class="dash-pop-text">Erledigte gegen geplante Trainings in den letzten {{ adh.weeks.length }} vollen Wochen. Geplant sind {{ week.planned }} pro Woche (Wochentage im Plan); mehr als geplant zählt nicht über 100 %.</div>
        <div v-for="w in adh.weeks" :key="w.week" class="dash-pop-row">
          <span>KW {{ isoWeek(w.week) }}</span>
          <span :class="w.done >= w.planned ? 'a-good' : ''">{{ w.done }} / {{ w.planned }}{{ w.done >= w.planned ? ' ✓' : '' }}</span>
          <span class="a-label">{{ w.done >= w.planned ? (w.done > w.planned ? `+${w.done - w.planned} extra` : '') : `${w.missing.join(', ')} fehlte${w.missing.length > 1 ? 'n' : ''}` }}</span>
        </div>
      </div>
    </section>
    <section key="sum" class="a-card dash-card" style="--i: 4">
      <div class="dash-titles"><h2>Grundübungen</h2><span class="a-card-sub">Summe der e1RM</span></div>
      <div class="dash-fill">
      <span class="dash-big" v-count="sum ? kg(Math.round(sum.sum)) : '–'"></span>
      <span class="a-label" :class="tone(sum?.change ?? null)">{{ sum?.change != null ? `${signed(sum.change)} % in 6 Wochen` : sum ? `${sum.count} Grundübungen` : 'keine Grundübung im Plan' }}</span>
      </div>
    </section>
    <section key="pp" class="a-card dash-card" style="--i: 5"  v-tip="`Drücken: ${balance.groups.push.join(', ') || '–'} · Ziehen: ${balance.groups.pull.join(', ') || '–'} (Sätze der letzten 4 Wochen)`">
      <div class="dash-titles"><h2>Push : Pull</h2><span class="a-card-sub">Sätze, letzte 4 Wochen</span></div>
      <div class="dash-fill">
      <span class="dash-big">{{ balanceText.value }}</span>
      <span class="a-label" :class="balanceText.cls">{{ balanceText.hint }}</span>
      </div>
    </section>
    <section key="groups" class="a-card dash-card dash-go" style="--i: 6" role="link" tabindex="0" aria-label="Muskelgruppen, zur Seite Volumen, letzte Woche"
      @click="emit('go', 'volume', lastWeek)" @keydown.enter="emit('go', 'volume', lastWeek)">
      <div class="dash-titles"><h2>Muskelgruppen</h2><span class="a-card-sub">im Ziel, letzte Woche</span></div>
      <div class="dash-fill">
      <span class="dash-big">{{ target.total ? `${target.inTarget} / ${target.total}` : '–' }}</span>
      <span class="a-label" :class="target.under.length ? 'a-warn' : target.total ? 'a-good' : ''">{{ target.under.length ? `${target.under.join(', ')} darunter` : target.total ? 'alle im Ziel' : 'keine Zielbereiche' }}</span>
      </div>
    </section>

    <section key="cal" class="a-card dash-card s3" style="--i: 7">
      <div class="dash-head">
        <div class="dash-titles"><h2>Trainingskalender</h2><span class="a-card-sub">{{ monthTrainings }} {{ monthTrainings === 1 ? 'Training' : 'Trainings' }} im Monat</span></div>
        <div class="cal-nav">
          <button type="button" class="cal-step" aria-label="Monat zurück" :disabled="month <= months.first" @click="shiftMonth(-1)">‹</button>
          <span class="cal-month">{{ monthName }}</span>
          <button type="button" class="cal-step" aria-label="Monat vor" :disabled="month >= months.last" @click="shiftMonth(1)">›</button>
        </div>
      </div>
      <!-- the days fill the rest of the card (as tall as its neighbour) and sit in its middle -->
      <div class="cal-area">
      <div ref="calBox" class="cal" role="grid" :aria-label="`Trainingskalender ${monthName}`" @mouseleave="calHover = null">
        <div v-for="w in WEEKDAYS" :key="w" class="cal-wd" role="columnheader">{{ w }}</div>
        <template v-for="(week, i) in cal" :key="i">
          <div v-for="d in week" :key="d.date" role="gridcell" class="cal-day" :aria-label="calLabel(d)" @mousemove="onCalMove(d, $event)"
            :class="{ out: !d.inMonth, today: d.today, trained: d.days.length, done: d.days.length && !d.deload, planned: d.planned.length }"
            :style="{ background: calColor(d) }">
            <span class="cal-num">{{ d.day }}</span>
            <span v-if="d.days.length" class="cal-name">{{ d.deload ? 'Deload' : d.days.join(' + ') }}</span>
            <span v-else-if="d.planned.length && d.inMonth" class="cal-name">{{ d.planned.join(' + ') }}</span>
          </div>
        </template>
        <div v-if="calHover" class="a-chart-info cal-pop" :style="calHover.style" role="status">
          <strong>{{ formatIsoDate(calHover.day.date) }}</strong>
          <template v-if="calSummaries.length">
            <div v-for="s in calSummaries" :key="s.day" class="cal-pop-training">
              <div class="cal-pop-day">{{ s.day }}<span v-if="s.deload" class="a-label"> · Deload</span></div>
              <div class="a-label">Volumen {{ Math.round(s.volume).toLocaleString('de-DE') }} kg{{ s.records ? ` · ${s.records} ${s.records === 1 ? 'Rekord' : 'Rekorde'}` : '' }}</div>
              <div v-for="e in s.exercises" :key="e.id" class="cal-pop-ex">
                <div class="cal-pop-row"><strong>{{ e.name }}{{ e.record ? ' 🏆' : '' }}</strong>
                  <span v-if="e.e1rm !== null" class="a-label"><span class="a-keepcase">e1RM</span> {{ Math.round(e.e1rm) }}</span></div>
                <div v-if="e.sets.length">{{ setText(e.sets) }}</div>
                <div v-if="e.drops.length" class="a-label">↳ Drop {{ setText(e.drops) }}</div>
                <div v-if="e.test !== null">1RM-Test {{ formatNumber(e.test) }} kg</div>
                <div v-if="e.limited !== null" class="a-warn">Eingeschränkt{{ e.limited ? `: ${e.limited}` : '' }}</div>
              </div>
            </div>
          </template>
          <div v-for="line in calInfo(calHover.day)" v-else :key="line">{{ line }}</div>
        </div>
      </div>
      </div>
    </section>
    <section key="sets" class="a-card dash-card dash-go s3" style="--i: 8" role="link" tabindex="0" aria-label="Sätze je Muskelgruppe, zur Seite Volumen, diese Woche"
      @click="emit('go', 'volume', weekStart(today))" @keydown.enter="emit('go', 'volume', weekStart(today))">
      <div class="dash-titles"><h2>Sätze je Muskelgruppe</h2><span class="a-card-sub">diese Woche · Ist / Zielbereich</span></div>
<div class="dash-fill">
      <div v-for="(g, r) in sets" :key="g.group" class="dash-set a-row" :style="{ '--r': r }">
        <div class="dash-head"><span>{{ g.group }}</span><span class="a-label">{{ g.sets }}{{ g.min !== null || g.max !== null ? ` / ${g.min ?? 0}–${g.max ?? '∞'}` : '' }}</span></div>
        <div class="dash-track"><i :style="{ width: setBar(g), background: setColor(g.state) }"></i></div>
      </div>
      <span v-if="!sets.length" class="a-note">Keine Muskelgruppen.</span>
      </div>
    </section>

    <section key="vol" class="a-card dash-card s3" style="--i: 9">
      <div class="dash-titles"><h2>Volumen je Tag</h2><span class="a-card-sub">Schnitt der letzten 2 Trainings, verglichen mit vor 6 Wochen</span></div>
<div class="dash-fill">
      <div v-for="(v, r) in volumes" :key="v.day" v-tip="volTip(v)" class="dash-head dash-vol a-row" :style="{ '--r': r }" tabindex="0">
        <span>{{ v.day }}</span>
        <span><span class="a-label">{{ tons(v.before) }} → {{ tons(v.now) }}</span> <b :class="tone(v.change, 1)">{{ signed(v.change, 0) }} %</b></span>
      </div>
      <span v-if="!volumes.length" class="a-note">Noch keine 6 Wochen mit Einheiten je Tag.</span>
      </div>
    </section>
    <section key="rec" class="a-card dash-card s3" style="--i: 10">
      <div class="dash-titles"><h2>Letzte Rekorde</h2></div>
<div class="dash-fill">
      <div v-for="(r, i) in records" :key="r.id + r.date" class="dash-head a-row" :style="{ '--r': i }">
        <span>🏆 <button type="button" class="a-link" @click="emit('open', r.id)">{{ r.name }}</button> {{ r.text }}</span>
        <span class="a-label">{{ formatIsoDate(r.date).slice(0, 6) }}</span>
      </div>
      <span v-if="!records.length" class="a-note">Noch kein Rekord.</span>
      </div>
    </section>
  </TransitionGroup>
</template>

<style scoped>
.dash { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; }
.dash-card { display: flex; flex-direction: column; gap: 6px; margin: 0; }
.s2 { grid-column: span 2; } .s3 { grid-column: span 3; } .s4 { grid-column: span 4; }
@media (max-width: 1100px) { .dash { grid-template-columns: repeat(2, minmax(0, 1fr)); } .s2, .s3, .s4 { grid-column: span 2; } }
.dash-go { cursor: pointer; }
.dash-go:focus-visible { outline: 2px solid var(--a-chart); outline-offset: 2px; }
.cal-pop { width: max-content; max-width: 340px; white-space: normal; z-index: 6; pointer-events: none; }
.cal-pop-training { margin-top: 6px; }
.cal-pop-day { font-family: var(--a-display); font-size: 16px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.02em; }
.cal-pop-ex { margin-top: 6px; font-variant-numeric: tabular-nums; }
.cal-pop-row { display: flex; justify-content: space-between; gap: 12px; }
.dash-titles { display: flex; flex-direction: column; gap: 1px; margin-bottom: 4px; min-width: 0; }
.dash-vol { border-radius: 6px; cursor: default; }
.dash-vol:focus-visible { outline: 2px solid var(--a-chart); outline-offset: 2px; }
.dash-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.dash-big { font-size: 1.6rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.dash-mid { font-size: 1.15rem; font-weight: 700; }
.dash-slots { display: flex; gap: 8px; flex-wrap: wrap; }
.dash-slot { flex: 1 1 90px; padding: 7px 8px; border-radius: 10px; text-align: center; border: 1.5px dashed var(--a-line); color: var(--a-muted); }
.dash-slot.done { border: 1.5px solid transparent; background: var(--a-good-bg, color-mix(in srgb, var(--a-good) 14%, transparent)); color: var(--a-good-text, var(--a-good)); font-weight: 600; }
.cal-nav { display: flex; align-items: center; gap: 4px; }
.cal-month { min-width: 120px; text-align: center; font-weight: 600; }
.cal-step { width: 28px; height: 28px; border: none; border-radius: 8px; background: none; color: var(--a-text); font-size: 1.1rem; cursor: pointer; transition: background-color 160ms; }
.cal-step:hover:not(:disabled) { background: color-mix(in srgb, var(--a-text) 7%, transparent); }
.cal-step:disabled { opacity: 0.3; cursor: default; }
/* lists and the calendar fill the rest of their card and sit in its middle, so cards of one row line up */
.dash-fill { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 6px; }
.dash-explain { position: relative; cursor: help; }
.dash-explain:focus-visible { outline: 2px solid var(--a-chart); outline-offset: 2px; }
.dash-info { font-size: 0.8em; opacity: 0.7; }
.dash-pop { left: 0; top: calc(100% + 8px); width: 330px; white-space: normal; z-index: 5; }
.dash-pop-text { margin: 4px 0 8px; color: var(--a-muted); }
.dash-pop-row { display: grid; grid-template-columns: 52px 62px 1fr; gap: 6px; font-variant-numeric: tabular-nums; }
.cal-area { flex: 1; display: flex; flex-direction: column; justify-content: center; }
.cal { position: relative; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.cal-wd { text-align: center; font-size: 0.75rem; color: var(--a-muted); padding-bottom: 2px; }
.cal-day { min-height: 46px; border-radius: 8px; padding: 4px 6px; display: flex; flex-direction: column; justify-content: space-between;
  border: 1.5px solid transparent; background: transparent; overflow: hidden; }
.cal-num { font-size: 0.8rem; font-variant-numeric: tabular-nums; color: var(--a-text); }
.cal-name { font-size: 0.7rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--a-text); }
.cal-day.done .cal-num, .cal-day.done .cal-name { color: var(--a-surface); }   /* white on the light theme, dark on the dark one */
.cal-day.out { opacity: 0.35; }
.cal-day.planned { border: 2px dashed color-mix(in srgb, var(--a-muted) 75%, transparent); }
.cal-day.planned .cal-name { color: var(--a-muted); font-weight: 400; }
.cal-day.today { border: 2px solid var(--a-text); }
.dash-track { height: 8px; border-radius: 4px; background: var(--a-hover, color-mix(in srgb, var(--a-text) 8%, transparent)); overflow: hidden; }
.dash-track i { display: block; height: 100%; border-radius: 4px; transition: width 600ms var(--a-spring); }
.dash-set { display: flex; flex-direction: column; gap: 3px; }
</style>
