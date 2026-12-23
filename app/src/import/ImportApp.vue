<script setup lang="ts">
// Import page (claude/feature-liste.md, "Importer"): Strong CSV → the user's sheet. The file stays in the browser.
// Two ways out: import straight into the sheet (append only, the sheet wins on dates it has) or CSV files to paste by hand.
import { computed, ref, watch } from 'vue';
import { errorMessage, getAnalysis, IMPORT_API_VERSION, importTrainings, isOlderVersion, UPDATE_GUIDE_URL } from '../api';
import { loadSettings, parseSetupLink, saveSettings, type Settings } from '../storage';
import type { AnalysisData } from '../analysis/analysis';
import { loadMode, loadThemeId, themeStyle, THEMES } from '../analysis/themes';
import { formatNumber } from '../training';
import HoldButton from '../analysis/HoldButton.vue';
import SetupPage from '../analysis/SetupPage.vue';
import {
  exercisesCsv, IMPORT_DAY, IMPORT_NOTE, logCsv, planImport, readStrong, SKIP_LABELS, type ImportPlan, type SkipReason, type StrongFile,
} from './strong';

const theme = THEMES.find((t) => t.id === loadThemeId()) ?? THEMES[0];
const mode = loadMode();
document.documentElement.style.background = themeStyle(theme, mode)['--a-bg'];

const settings = ref<Settings>(takeSetupLink());
const configured = computed(() => Boolean(settings.value.apiUrl && settings.value.apiKey));
const data = ref<AnalysisData | null>(null);
const loading = ref(false);
const loadError = ref('');

const fileName = ref('');
const file = ref<StrongFile | null>(null);
const fileError = ref('');
const dragging = ref(false);
const saving = ref<'idle' | 'busy' | 'done'>('idle');
const saveError = ref('');
const result = ref('');

function takeSetupLink(): Settings {
  const current = loadSettings();
  const link = parseSetupLink(window.location.href);
  if (!link) return current;
  const next = { ...current, ...link };
  saveSettings(next);
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return next;
}

async function load() {
  if (!configured.value) return;
  loading.value = true;
  loadError.value = '';
  try {
    data.value = await getAnalysis(settings.value);
  } catch (e) {
    loadError.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
load();
watch(configured, (yes) => { if (yes) load(); });

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const plan = computed<ImportPlan | null>(() => (file.value && data.value ? planImport(file.value, data.value, today()) : null));
const scriptTooOld = computed(() => data.value !== null && isOlderVersion(data.value.apiVersion || '0.0.0', IMPORT_API_VERSION));

const skippedTotal = computed(() => (file.value ? Object.values(file.value.skipped).reduce((a, b) => a + b, 0) : 0));
const skippedList = computed(() => (file.value
  ? (Object.entries(file.value.skipped) as [SkipReason, number][]).filter(([, n]) => n > 0).map(([k, n]) => `${SKIP_LABELS[k]}: ${formatNumber(n)}`)
  : []));
const germanDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const range = computed(() => {
  const t = plan.value?.trainings ?? [];
  return t.length ? `${germanDate(t[0].date)} bis ${germanDate(t[t.length - 1].date)}` : '';
});
const newExercises = computed(() => plan.value?.exercises.filter((e) => e.isNew) ?? []);
const withoutGroup = computed(() => newExercises.value.filter((e) => !e.muscleGroup).length);

async function readFile(f: File | undefined) {
  if (!f) return;
  fileError.value = '';
  result.value = '';
  saveError.value = '';
  saving.value = 'idle';
  file.value = null;
  fileName.value = f.name;
  try {
    file.value = readStrong(await f.text());
    if (!file.value.sets.length) fileError.value = 'In der Datei sind keine Sätze, die übernommen werden können.';
  } catch (e) {
    fileError.value = e instanceof Error ? e.message : String(e);
  }
}
const onPick = (event: Event) => {
  const input = event.target as HTMLInputElement;
  readFile(input.files?.[0]);
  input.value = '';   // the same file again reads it again
};
const onDrop = (event: DragEvent) => {
  dragging.value = false;
  readFile(event.dataTransfer?.files?.[0]);
};

async function runImport() {
  const p = plan.value;
  if (!p || !p.trainings.length || saving.value === 'busy') return;
  saving.value = 'busy';
  saveError.value = '';
  try {
    const answer = await importTrainings(settings.value, {
      day: IMPORT_DAY,
      note: IMPORT_NOTE,
      exercises: p.exercises.map((e) => (e.isNew
        ? { key: e.key, name: e.name, muscleGroup: e.muscleGroup, type: e.type, repsMin: e.repsMin, repsMax: e.repsMax, increment: e.increment, weightType: e.weightType, active: e.active }
        : { key: e.key })),
      trainings: p.trainings,
    });
    data.value = answer.analysis;                     // the preview now shows the imported days as "schon im Sheet"
    result.value = `${formatNumber(answer.addedTrainings)} Trainings mit ${formatNumber(answer.addedSets)} Sätzen importiert`
      + (answer.createdExercises ? `, ${formatNumber(answer.createdExercises)} Übungen neu angelegt.` : '.');
    saving.value = 'done';
  } catch (e) {
    saveError.value = errorMessage(e);
    saving.value = 'idle';
  }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportCsv() {
  const p = plan.value;
  if (!p || !data.value) return;
  download('Log-Import.csv', logCsv(p, data.value));
  if (newExercises.value.length) setTimeout(() => download('Uebungen-Import.csv', exercisesCsv(p, data.value!)), 400);
}
</script>

<template>
  <div class="a-root" :class="{ dark: mode === 'dark' }" :style="themeStyle(theme, mode)">
    <main class="a-main import-main">
      <div class="import-head">
        <div>
          <h1>Import</h1>
          <p class="a-note">Trainings aus der Strong-App in dein Tracker-Sheet übernehmen</p>
        </div>
        <a class="a-small-button import-back" href="../auswertung/">Zur Auswertung</a>
      </div>

      <SetupPage v-if="!configured" @connected="settings = $event" />
      <template v-else>
        <p v-if="loading" class="a-note">Lädt dein Sheet …</p>
        <p v-else-if="loadError" class="a-error" role="alert">{{ loadError }} <button type="button" class="a-small-button" @click="load">Noch einmal</button></p>

        <section v-if="data && scriptTooOld" class="a-card import-warn">
          <h2>Script-Update nötig</h2>
          <p style="margin: 0">Für den direkten Import braucht dein Sheet das Script ab Version {{ IMPORT_API_VERSION }} (jetzt: {{ data.apiVersion || 'unbekannt' }}).
            Als CSV exportieren geht trotzdem. <a :href="UPDATE_GUIDE_URL" target="_blank" rel="noopener">Anleitung zum Update</a></p>
        </section>

        <label v-if="data" class="import-drop" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
          <input type="file" accept=".csv,text/csv" class="import-file" @change="onPick" />
          <span class="a-card-title">CSV-Datei wählen</span>
          <span class="a-note">{{ fileName || 'Strong-Export hierher ziehen oder klicken' }} · die Datei bleibt in deinem Browser</span>
        </label>
        <p v-if="fileError" class="a-error" role="alert">{{ fileError }}</p>

        <template v-if="plan && file && !fileError">
          <section class="a-card">
            <div><h2>Vorschau</h2><span class="a-card-sub">verglichen mit den Trainings in deinem Sheet{{ range ? ` · ${range}` : '' }}</span></div>
            <div class="a-tiles">
              <div class="a-tile"><span class="a-label">Neue Trainings</span><span class="a-value" v-count="formatNumber(plan.trainings.length)"></span></div>
              <div class="a-tile"><span class="a-label">Neue Sätze</span><span class="a-value" v-count="formatNumber(plan.newSets)"></span></div>
              <div class="a-tile" v-tip="plan.skippedDates.length ? plan.skippedDates.map(germanDate).join(', ') : undefined">
                <span class="a-label">Schon im Sheet</span><span class="a-value" v-count="formatNumber(plan.skippedDates.length)"></span>
                <span class="a-note">Tage übersprungen, dein Sheet gilt</span></div>
              <div class="a-tile" v-tip="skippedList.length ? skippedList.join('\n') : undefined">
                <span class="a-label">Ausgelassen</span><span class="a-value" v-count="formatNumber(skippedTotal)"></span>
                <span class="a-note">Aufwärmen, Drops, Cardio u. a.</span></div>
            </div>
          </section>

          <section class="a-card">
            <div><h2>Übungen</h2><span class="a-card-sub">automatisch zugeordnet · {{ newExercises.length }} neu{{ withoutGroup ? `, ${withoutGroup} davon ohne Muskelgruppe` : '' }}</span></div>
            <p v-if="!plan.exercises.length" class="a-note">Keine neuen Trainings, also auch keine Übungen.</p>
            <div v-else class="import-table">
              <table class="a-table">
                <thead><tr><th>In Strong</th><th>Im Tracker</th><th>Muskelgruppe</th><th class="num">Sätze</th></tr></thead>
                <tbody>
                  <tr v-for="e in plan.exercises" :key="e.key">
                    <td>{{ e.strongNames.join(', ') }}</td>
                    <td><strong>{{ e.name }}</strong> <span v-if="e.isNew" class="import-new">neu{{ e.active ? '' : ', inaktiv' }}</span></td>
                    <td :class="{ 'a-warn': !e.muscleGroup }">{{ e.muscleGroup || 'keine' }}</td>
                    <td class="num">{{ formatNumber(e.sets) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="newExercises.length" class="a-note">Neue Übungen bekommen Startwerte für Wiederholungen und Gewichtssprung. Übungen, die du in den letzten 90 Tagen
              gemacht hast, sind aktiv, ältere nicht. Passt eine Zuordnung nicht, hier abbrechen: Die Zuordnung steht in appsettings.json.</p>
          </section>

          <section class="a-card">
            <h2>Übernehmen</h2>
            <p class="a-note">Importieren hängt die neuen Trainings mit dem Tag „{{ IMPORT_DAY }}“ an dein Log an. Nichts wird überschrieben.
              Als CSV bekommst du dieselben Zeilen zum Einfügen von Hand: zuerst die neuen Übungen unten ins Blatt Übungen, dann die Log-Zeilen unten ins Log.</p>
            <p v-if="saveError" class="a-error" role="alert">{{ saveError }}</p>
            <p v-if="result" class="import-done" role="status">✓ {{ result }} <a href="../auswertung/">Zur Auswertung</a></p>
            <div class="import-actions">
              <button type="button" class="a-small-button" :disabled="!plan.trainings.length" @click="exportCsv">Als CSV exportieren</button>
              <HoldButton v-if="!scriptTooOld" primary :state="saving" action="importTrainings" :label="plan.trainings.length ? `${formatNumber(plan.trainings.length)} Trainings importieren` : 'Nichts zu importieren'"
                hint="Gedrückt halten, um die Trainings in dein Sheet zu übernehmen" @confirm="runImport" />
            </div>
          </section>
        </template>
      </template>
    </main>
  </div>
</template>

<style scoped>
.import-main { max-width: 1040px; margin: 0 auto; }
.import-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.import-head .a-note { margin-top: 4px; }
.import-back { margin: 0; display: inline-flex; align-items: center; padding: 0 14px; color: var(--a-text); text-decoration: none; }
.import-drop { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 28px 16px; text-align: center;
  border: 2px dashed var(--a-line2); border-radius: 12px; background: var(--a-surface); cursor: pointer; transition: border-color 160ms, background-color 160ms; }
.import-drop:hover, .import-drop.dragging, .import-drop:focus-within { border-color: var(--a-accent); background: color-mix(in srgb, var(--a-accent) 6%, var(--a-surface)); }
.import-file { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.import-table { max-height: 420px; overflow: auto; }
.import-new { font-size: 12px; color: var(--a-good-text); background: var(--a-good-bg); border-radius: 6px; padding: 1px 6px; margin-left: 4px; }
.import-actions { display: flex; justify-content: flex-end; align-items: center; gap: 10px; flex-wrap: wrap; }
.import-actions .a-small-button { margin: 0; }
.import-done { margin: 0; padding: 12px 14px; border-radius: 10px; background: var(--a-good-bg); color: var(--a-good-text); }
.import-warn { border: 2px solid var(--a-warn); }
</style>
