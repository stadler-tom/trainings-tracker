<script setup lang="ts">
// Page "Recap": one statement per tile (traffic light, weight, stalls, weekly sets, "Eingeschränkt").
import { computed } from 'vue';
import { signedKg } from '../body';
import { addDays, formatIsoDate, todayIso } from '../format';
import { formatNumber } from '../training';
import { signed, type AnalysisData, type ExerciseStats } from './analysis';
import { fatigue, progressRates, relativeChanges, suspicious, FATIGUE_HIGH, JUMP_PERCENT, RATE_DAYS, RELATIVE_DAYS } from './insights';
import { bodyComparison, limitedTracking, plannedStats, recomposition, stalls, summary, weekSets, STRENGTH_WINDOW_DAYS, TREND_DAYS } from './recap';

const props = defineProps<{ data: AnalysisData; stats: Map<string, ExerciseStats> }>();
const emit = defineEmits<{ open: [id: string] }>();

const today = todayIso();
const short = (iso: string) => formatIsoDate(iso).slice(0, 6);

const planned = computed(() => plannedStats(props.data, props.stats));
const relative = computed(() => relativeChanges(planned.value, props.data.body, today));
const rates = computed(() => progressRates(planned.value, today));
const tired = computed(() => fatigue(planned.value, props.data.body, today));
const odd = computed(() => suspicious([...props.stats.values()]).slice(0, 10));
const pct = (v: number) => `${signed(v)} %`;
const percentClass = (v: number, small = 0.5) => (Math.abs(v) < small ? '' : v > 0 ? 'a-good' : 'a-bad');
const overall = computed(() => summary(props.data, props.stats, today));
const recomp = computed(() => recomposition(props.data, props.stats, today));
const body = computed(() => bodyComparison(props.data, today));
const stalled = computed(() => stalls(plannedStats(props.data, props.stats)));
const sets = computed(() => weekSets(props.data, today));
const limited = computed(() => limitedTracking(props.stats, today));
const limitedMax = computed(() => Math.max(1, ...limited.value.weeks.map((w) => w.count)));

const MARKER = { good: '✓', bad: '!', neutral: 'i', hint: '→' } as const;
const MARKER_LABEL = { good: 'positiv', bad: 'negativ', neutral: 'Information', hint: 'Hinweis' } as const;
const LIGHT_TEXT = { green: 'Grün', yellow: 'Gelb', red: 'Rot', none: 'Keine Bewertung' } as const;
const TREND_TEXT = {
  none: 'Keine eingeschränkten Übungen in den letzten 6 Wochen.',
  better: 'Weniger als in den 3 Wochen davor – es wird besser.',
  same: 'Gleich viele wie in den 3 Wochen davor.',
  worse: 'Mehr als in den 3 Wochen davor.',
} as const;
</script>

<template>
  <div class="a-bar"><h1>Recap</h1></div>

  <div class="r-grid">
    <!-- 0: general summary -->
    <section class="a-card r-summary">
      <h2>Zusammenfassung</h2>
      <ul class="r-lines">
        <li v-for="line in overall.lines" :key="line.text" :class="line.tone">
          <span class="r-marker" role="img" :aria-label="MARKER_LABEL[line.tone]">{{ MARKER[line.tone] }}</span>
          <div>
            {{ line.text }}
            <ul v-if="line.items" class="r-sublist">
              <li v-for="item in line.items" :key="item">{{ item }}</li>
            </ul>
          </div>
        </li>
      </ul>
      <p class="r-focus"><strong>Fokus:</strong> {{ overall.focus }}</p>
    </section>

    <!-- 1: recomposition traffic light -->
    <section class="a-card">
      <h2>Rekompositions-Ampel</h2>
      <div class="r-light-row">
        <span class="r-light" :class="recomp.light" role="img" :aria-label="LIGHT_TEXT[recomp.light]"></span>
        <strong class="r-verdict">{{ recomp.verdict }}</strong>
      </div>
      <div class="r-facts">
        <div>
          <div class="a-label">Gewichtstrend ({{ TREND_DAYS / 7 }} Wochen)</div>
          <div class="r-fact" v-count="recomp.slope === null ? '–' : `${signedKg(recomp.slope)}/Woche`"></div>
          <div class="a-label">Ziel {{ signedKg(recomp.target) }}/Woche</div>
        </div>
        <div>
          <div class="a-label">Kraftindex</div>
          <div class="r-fact" v-count="recomp.strength ? `${signed(recomp.strength.median)} %` : '–'"></div>
          <div class="a-label">{{ recomp.strength ? `Median aus ${recomp.strength.count} Übungen` : 'zu wenig Übungen' }}</div>
        </div>
      </div>
      <p class="r-advice">{{ recomp.advice }}</p>
      <p v-if="recomp.reentry" class="r-hint">
        Wiedereinstieg nach Pause seit {{ formatIsoDate(recomp.reentry) }}: Der Kraftanstieg ist größtenteils Muskelgedächtnis.
      </p>
      <p class="a-note">
        Gewichtstrend: Gerade durch alle Wiegungen der letzten {{ TREND_DAYS }} Tage. Kraftindex: bestes e1RM jeder Übung der letzten
        {{ STRENGTH_WINDOW_DAYS / 7 }} Wochen gegen die {{ STRENGTH_WINDOW_DAYS / 7 }} Wochen davor, Median über alle Übungen im Plan.
        Ohne Deload, eingeschränkte Sätze, 1RM-Tests und Drops.
      </p>
    </section>

    <!-- 2: weight week X vs X−2 and waist -->
    <section class="a-card">
      <h2>Gewicht und Bauchumfang</h2>
      <template v-if="body.weight">
        <div class="r-facts">
          <div>
            <div class="a-label">Woche ab {{ short(body.weight.week.start) }}</div>
            <div class="r-fact" v-count="`${formatNumber(Math.round(body.weight.week.average * 10) / 10)} kg`"></div>
            <div class="a-label">{{ body.weight.week.count }} Wiegungen</div>
          </div>
          <div>
            <div class="a-label">2 Wochen davor (ab {{ short(body.weight.compare.start) }})</div>
            <div class="r-fact" v-count="`${formatNumber(Math.round(body.weight.compare.average * 10) / 10)} kg`"></div>
            <div class="a-label">{{ body.weight.compare.count }} Wiegungen</div>
          </div>
          <div>
            <div class="a-label">Veränderung</div>
            <div class="r-fact" :class="body.weight.status === 'onTrack' ? 'a-good' : 'a-bad'" v-count="signedKg(body.weight.change)"></div>
            <div class="a-label">geplant {{ signedKg(body.weight.expected) }}</div>
          </div>
        </div>
        <strong>{{ body.weight.text }}</strong>
        <p v-if="body.weight.advice" class="r-advice">{{ body.weight.advice }}</p>
      </template>
      <p v-else class="a-muted">Noch kein Vergleich möglich: Es braucht zwei Wochen im Abstand von 2 Wochen mit je mindestens 3 Wiegungen.</p>
      <div class="r-divider"></div>
      <div v-if="body.waist" class="r-facts">
        <div>
          <div class="a-label">Bauchumfang ({{ short(body.waist.date) }})</div>
          <div class="r-fact" v-count="`${formatNumber(body.waist.latest)} cm`"></div>
        </div>
        <div>
          <div class="a-label">Veränderung (3+ Wochen)</div>
          <div class="r-fact" :class="body.waist.change === null ? '' : body.waist.change < 0 ? 'a-good' : body.waist.change > 0 ? 'a-bad' : ''"
            v-count="body.waist.change === null ? '–' : signedKg(body.waist.change, 'cm')"></div>
        </div>
      </div>
      <p v-else class="a-muted">Noch kein Bauchumfang eingetragen.</p>
      <p class="a-note">Bewertet wird der Wochenschnitt gegen den von vor 2 Wochen, nie ein einzelner Tag.</p>
    </section>

    <!-- relative strength -->
    <section class="a-card">
      <h2>Relative Kraft</h2>
      <table v-if="relative.length" class="a-table">
        <thead><tr><th>Grundübung</th><th class="num">kg e1RM je kg Körper</th><th class="num">{{ RELATIVE_DAYS / 7 }} Wochen</th></tr></thead>
        <tbody>
          <tr v-for="r in relative" :key="r.stats.exercise.id">
            <td><button type="button" class="a-link" @click="emit('open', r.stats.exercise.id)">{{ r.stats.exercise.name }}</button></td>
            <td class="num">{{ r.last.ratio.toFixed(2).replace('.', ',') }}</td>
            <td class="num" :class="percentClass(r.change)">{{ pct(r.change) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="a-muted">Noch keine Grundübung mit 2 Einheiten und Wiegungen in der Nähe in den letzten {{ RELATIVE_DAYS / 7 }} Wochen.</p>
      <p class="a-note">e1RM geteilt durch das Körpergewicht (Wiegung höchstens 14 Tage entfernt). Steigt der Wert, während das Gewicht fällt, verlierst du Fett und keine Kraft. Nur Übungen vom Typ „Grundübung“ im Plan.</p>
    </section>

    <!-- 3: stalled exercises -->
    <section class="a-card">
      <h2>Stillstand</h2>
      <template v-if="stalled.length">
        <ul class="r-list">
          <li class="a-row" v-for="(s, r) in stalled" :key="s.stats.exercise.id" :style="{ '--r': r }">
            <button type="button" class="a-link" @click="emit('open', s.stats.exercise.id)">{{ s.stats.exercise.name }}</button>
            <span class="a-muted">{{ s.sessions }} Einheiten ohne Fortschritt, zuletzt besser am {{ short(s.since) }}</span>
          </li>
        </ul>
        <p class="r-advice">Wiederholungsbereich, Schlaf und Technik prüfen. Bleibt es bei vielen Übungen so: Deload oder Ernährung prüfen.</p>
      </template>
      <p v-else class="r-ok">Keine Übung im Plan steht still.</p>
      <p class="a-note">
        Stillstand: 3 Einheiten in Folge ohne höheres e1RM und ohne schwereres Gewicht als bei der letzten Einheit mit Fortschritt.
        Eine Gewichtserhöhung zählt als Fortschritt, auch wenn danach Wiederholungen fehlen. Nach 3 Wochen Pause oder mehr wird neu gezählt. Gleiche Regel wie „Stagniert“ auf der Übersicht.
      </p>
    </section>

    <!-- progress rate -->
    <section class="a-card">
      <h2>Fortschrittstempo</h2>
      <table v-if="rates.length" class="a-table">
        <thead><tr><th>Übung</th><th class="num">pro Woche</th><th class="num">Einheiten</th></tr></thead>
        <tbody>
          <tr v-for="r in rates" :key="r.stats.exercise.id">
            <td><button type="button" class="a-link" @click="emit('open', r.stats.exercise.id)">{{ r.stats.exercise.name }}</button></td>
            <td class="num" :class="percentClass(r.perWeek, 0.25)">{{ pct(r.perWeek) }}</td>
            <td class="num">{{ r.sessions }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="a-muted">Noch keine Übung mit 3 Einheiten in den letzten {{ RATE_DAYS / 7 }} Wochen.</p>
      <p class="a-note">Trend des e1RM der letzten {{ RATE_DAYS / 7 }} Wochen in Prozent pro Woche, schnellste zuerst. Ohne Deload, eingeschränkte Sätze, 1RM-Tests und Drops.</p>
    </section>

    <!-- 4: weekly sets below plan -->
    <section class="a-card">
      <h2>Wochensätze nicht erreicht</h2>
      <p class="a-label">Woche {{ short(sets.week) }}–{{ short(addDays(sets.week, 6)) }}<template v-if="sets.deload"> · Deload, halbes Soll</template></p>
      <template v-if="!sets.hasPlan">
        <p class="a-muted">Für das Soll braucht es die Sätze pro Übung aus den Tag-Blättern (Script ab 1.8.0).</p>
      </template>
      <template v-else-if="sets.short.length">
        <table class="a-table">
          <thead><tr><th>Muskelgruppe</th><th class="num">Ist</th><th class="num">Soll</th><th class="num">fehlen</th></tr></thead>
          <tbody>
            <tr v-for="s in sets.short" :key="s.group">
              <td>{{ s.group }}</td><td class="num">{{ s.done }}</td><td class="num">{{ s.planned }}</td>
              <td class="num a-bad">{{ s.planned - s.done }}</td>
            </tr>
          </tbody>
        </table>
      </template>
      <p v-else class="r-ok">Alle {{ sets.groups }} Muskelgruppen haben ihr Soll erreicht.</p>
      <p class="a-note">Soll: Sätze aus den Tag-Blättern, jeder Trainingstag einmal pro Woche. Ist: alle Sätze der Woche ohne Drops, 1RM-Tests und Aufwärmübungen.</p>
    </section>

    <!-- fatigue within the sessions -->
    <section class="a-card">
      <h2>Ermüdung im Training</h2>
      <template v-if="tired.median !== null">
        <div class="r-facts">
          <div>
            <div class="a-label">Abfall je Einheit, letzte 3 Wochen</div>
            <div class="r-fact" v-count="`−${Math.round(tired.median)} %`"></div>
            <div class="a-label">Median über die Übungen</div>
          </div>
          <div v-if="tired.medianEarlier !== null">
            <div class="a-label">3 Wochen davor</div>
            <div class="r-fact" v-count="`−${Math.round(tired.medianEarlier)} %`"></div>
            <div class="a-label" :class="tired.median - tired.medianEarlier >= 5 ? 'a-bad' : tired.medianEarlier - tired.median >= 5 ? 'a-good' : ''">
              {{ tired.median - tired.medianEarlier >= 5 ? 'Abfall steigt' : tired.medianEarlier - tired.median >= 5 ? 'Abfall sinkt' : 'etwa gleich' }}
            </div>
          </div>
        </div>
        <ul v-if="tired.high.length" class="r-list">
          <li class="a-row" v-for="(h, r) in tired.high" :key="h.stats.exercise.id" :style="{ '--r': r }">
            <button type="button" class="a-link" @click="emit('open', h.stats.exercise.id)">{{ h.stats.exercise.name }}</button>
            <span class="a-muted">im Schnitt −{{ Math.round(h.recent) }} % vom besten zum schwächsten Satz</span>
          </li>
        </ul>
        <p v-else class="r-ok">Keine Übung mit auffällig starkem Abfall.</p>
      </template>
      <p v-else class="a-muted">Noch keine Einheit mit mindestens 2 Sätzen in den letzten 3 Wochen.</p>
      <p class="a-note">
        Abfall: wie viele Wiederholungen der schwächste Satz unter dem besten liegt, in Prozent (z. B. 15 → 11 = −27 %; bei unterschiedlichen Gewichten umgerechnet auf das schwerste). Ab {{ FATIGUE_HIGH }} % ist er auffällig: oft zu kurze Pausen.
        Steigt der Abfall über Wochen bei vielen Übungen, ist das ein frühes Deload-Signal, noch bevor das e1RM fällt.
      </p>
    </section>

    <!-- 5: "Eingeschränkt" -->
    <section class="a-card">
      <h2>Eingeschränkt</h2>
      <div class="r-bars" role="img" aria-label="Eingeschränkte Übungen pro Woche">
        <div v-for="w in limited.weeks" :key="w.week" class="r-bar-col">
          <span class="r-bar-value">{{ w.count }}</span>
          <div class="r-bar" :style="{ height: `${(w.count / limitedMax) * 60}px` }"></div>
          <span class="a-label">{{ short(w.week) }}</span>
        </div>
      </div>
      <strong :class="{ 'a-good': limited.trend === 'better' || limited.trend === 'none', 'a-bad': limited.trend === 'worse' }">
        {{ TREND_TEXT[limited.trend] }}
      </strong>
      <ul v-if="limited.exercises.length" class="r-list">
        <li class="a-row" v-for="(e, r) in limited.exercises" :key="e.name" :style="{ '--r': r }">
          <strong>{{ e.name }}</strong>
          <span class="a-muted">{{ e.count }}× · zuletzt {{ short(e.lastDate) }}<template v-if="e.reason"> · „{{ e.reason }}“</template></span>
        </li>
      </ul>
      <p class="a-note">Gezählt werden Übungen pro Training mit Haken „Eingeschränkt“, die letzten 6 Wochen inklusive der laufenden.</p>
    </section>

    <!-- plausibility -->
    <section class="a-card">
      <h2>Auffällige Einträge</h2>
      <ul v-if="odd.length" class="r-list">
        <li class="a-row" v-for="(o, r) in odd" :key="o.stats.exercise.id + o.date" :style="{ '--r': r }">
          <span><button type="button" class="a-link" @click="emit('open', o.stats.exercise.id)">{{ o.stats.exercise.name }}</button> · {{ formatIsoDate(o.date) }}</span>
          <span class="a-muted">{{ o.text }}</span>
        </li>
      </ul>
      <p v-else class="r-ok">Keine auffälligen Einträge.</p>
      <p class="a-note">
        Gemeldet werden: e1RM-Sprung von {{ JUMP_PERCENT }} % oder mehr gegenüber der letzten Einheit, Sätze mit 0 oder über 50 Wdh und ein Satz mit doppeltem oder halbem Gewicht der anderen (Tippfehler).
        Im Sheet prüfen: Tippfehler korrigieren, falsche Technik als „Eingeschränkt“ markieren, dann verschwindet der Eintrag hier. Höchstens 10, die neuesten zuerst.
      </p>
    </section>
  </div>
</template>

<style scoped>
.r-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 16px; }
.r-grid p.a-label { margin: 0; }
.r-summary { grid-column: 1 / -1; border: 2px solid var(--a-accent); }
.r-lines { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 15px; line-height: 1.5; }
.r-lines > li { display: flex; align-items: flex-start; gap: 10px; }
.r-marker { flex-shrink: 0; width: 20px; height: 20px; margin-top: 2px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 800; color: #fff; background: var(--a-muted); }
.r-lines > li.good .r-marker { background: var(--a-good); }
.r-lines > li.bad .r-marker { background: var(--a-bad); }
.r-lines > li.hint .r-marker { background: var(--a-warn); }
.r-sublist { margin: 2px 0 0; padding-left: 18px; }
.r-focus { margin: 0; padding: 10px 14px; border-radius: 10px; font-size: 15px; background: color-mix(in srgb, var(--a-accent) 10%, transparent); }
.r-light-row { display: flex; align-items: center; gap: 14px; }
.r-light { width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; background: var(--a-line2); box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.12); }
.r-light.green { background: #16a34a; }
.r-light.yellow { background: #eab308; }
.r-light.red { background: #dc2626; }
.r-verdict { font-size: 18px; line-height: 1.35; }
.r-facts { display: flex; flex-wrap: wrap; gap: 12px 32px; }
.r-fact { font-family: var(--a-display); font-size: 30px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; }
.r-advice { margin: 0; font-size: 14px; line-height: 1.5; }
.r-hint { margin: 0; padding: 8px 12px; border-radius: 10px; font-size: 14px; background: var(--a-info-bg); color: var(--a-info-text); }
.r-ok { margin: 0; font-weight: 600; color: var(--a-good); }
.r-divider { border-top: 1px solid var(--a-line); }
.r-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.r-list li { display: flex; flex-direction: column; gap: 2px; font-size: 14px; }
.r-bars { display: flex; align-items: flex-end; gap: 10px; height: 100px; }
.r-bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.r-bar { width: 100%; max-width: 40px; min-height: 2px; border-radius: 4px 4px 0 0; background: var(--a-chart); }
.r-bar-value { font-size: 13px; font-weight: 600; }
</style>
