<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ProgressButton from '../ProgressButton.vue';
import { withProgress, type ProgressState } from '../progress';
import {
  errorMessage, isOlderVersion, LATEST_API_VERSION, loadTimings, MIN_API_VERSION, ping, updateSettings, UPDATE_GUIDE_URL,
  type GlobalSetting, type State,
} from '../api';
import { formatNumber } from '../training';
import { plateLook, STANDARD_PLATES } from '../plates';
import QrScanner from './QrScanner.vue';
import {
  applyDarkMode, DEFAULT_PLATES, loadCodeImage, loadCodeUnlocked, loadDarkMode, loadDayView, saveDayView, parseSetupLink, saveCodeImage,
  saveCodeUnlocked, type Settings,
} from '../storage';

const props = defineProps<{ settings: Settings; apiVersion: string | null; state: State | null }>();
const emit = defineEmits<{ save: [settings: Settings]; back: []; stateUpdated: [state: State]; platesChanged: [plates: number[]] }>();
// deload week marked by a pink background (device setting, stored by the app)
const deloadMark = defineModel<boolean>('deloadMark', { required: true });

// dark mode: per device, switches at once
const dark = ref(loadDarkMode());
watch(dark, (value) => applyDarkMode(value, true));
const dayView = ref(loadDayView());
watch(dayView, saveDayView);

// hidden personal code image: unlocked by tapping the version line five times
const UNLOCK_TAPS = 5;
const codeUnlocked = ref(loadCodeUnlocked());
const codeImage = ref(loadCodeImage() ?? undefined);
const codeMessage = ref('');
const codeFailed = ref(false);
let versionTaps = 0;
function tapVersion() {
  if (codeUnlocked.value || ++versionTaps < UNLOCK_TAPS) return;
  codeUnlocked.value = true;
  saveCodeUnlocked();
}

// keeps the image small enough for the device storage; QR codes stay sharp at this size
const CODE_MAX_SIDE = 1000;
const CODE_MAX_CHARS = 2_000_000;

async function pickCodeImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  codeFailed.value = false;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, CODE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > CODE_MAX_CHARS) dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    if (!saveCodeImage(dataUrl)) throw new Error('storage');
    codeImage.value = dataUrl;
    codeMessage.value = 'Gespeichert. Der Knopf erscheint unten auf der Startseite.';
  } catch {
    codeFailed.value = true;
    codeMessage.value = 'Das Bild konnte nicht gespeichert werden. Bitte ein anderes Bild versuchen.';
  }
}

function removeCodeImage() {
  saveCodeImage(null);
  codeImage.value = undefined;
  codeFailed.value = false;
  codeMessage.value = 'Bild entfernt.';
}

// global settings: the rows of sheet "Einstellungen", the same on every device
const globals = computed<GlobalSetting[]>(() => props.state?.settings ?? []);
// app-side names; the sheet finds its rows by the script's label, so that one stays unchanged
const APP_LABELS: Record<string, string> = { perSetWeight: 'Gewicht pro Satz (dynamische doppelte Progression)' };
const labelOf = (s: GlobalSetting) => APP_LABELS[s.key] ?? s.label;
const isSwitch = (s: GlobalSetting) => s.options?.length === 2 && s.options.includes('ja') && s.options.includes('nein');
const globalInputs = ref<Record<string, string | boolean>>({});
const globalsDirty = ref(false);
function resetGlobals() {
  globalInputs.value = Object.fromEntries(globals.value.map((s) => [s.key,
    isSwitch(s) ? s.value === 'ja' : typeof s.value === 'number' ? formatNumber(s.value) : String(s.value)]));
  globalsDirty.value = false;
}
watch(globals, () => { if (!globalsDirty.value) resetGlobals(); }, { immediate: true });
const globalsSaving = ref(false);
const globalsMessage = ref('');
const globalsFailed = ref(false);

/** Checks the inputs against the limits from the sheet; returns the values or an error text. */
function globalValues(): Record<string, number | string> | string {
  const values: Record<string, number | string> = {};
  for (const s of globals.value) {
    const input = globalInputs.value[s.key];
    if (isSwitch(s)) { values[s.key] = input ? 'ja' : 'nein'; continue; }
    if (s.options) { values[s.key] = String(input); continue; }
    const value = Number(String(input).trim().replace(',', '.').replace('−', '-'));
    if (String(input).trim() === '' || !Number.isFinite(value) || value < (s.min ?? -Infinity) || value > (s.max ?? Infinity)) {
      return `„${labelOf(s)}“: bitte eine Zahl von ${formatNumber(s.min ?? 0)} bis ${formatNumber(s.max ?? 0)} eintragen.`;
    }
    values[s.key] = value;
  }
  return values;
}

async function saveGlobals() {
  const values = globalValues();
  globalsFailed.value = typeof values === 'string';
  if (typeof values === 'string') { globalsMessage.value = values; return; }
  globalsSaving.value = true;
  globalsMessage.value = '';
  try {
    const result = await withProgress(globalsState, () => updateSettings(props.settings, values));
    globalsDirty.value = false;
    emit('stateUpdated', result.state);
    globalsMessage.value = 'Im Sheet gespeichert. Gilt auf allen Geräten.';
  } catch (error) {
    globalsFailed.value = true;
    globalsMessage.value = errorMessage(error);
  } finally {
    globalsSaving.value = false;
  }
}

const apiUrl = ref(props.settings.apiUrl);
const apiKey = ref(props.settings.apiKey);
// plates: tapped on and off, saved at once; plates outside the standard list stay selectable
const plates = ref<number[]>([...props.settings.plates]);
const plateChoices = [...new Set([...STANDARD_PLATES, ...props.settings.plates])].sort((a, b) => b - a);

function togglePlate(kg: number) {
  const next = plates.value.includes(kg) ? plates.value.filter((p) => p !== kg) : [...plates.value, kg];
  plates.value = next.length ? next.sort((a, b) => b - a) : [...DEFAULT_PLATES];   // none left: back to the default
  emit('platesChanged', plates.value);
}
const setupLink = ref('');
const testResult = ref('');
const testFailed = ref(false);
const testing = ref(false);
const testState = ref<ProgressState>('idle');
const globalsState = ref<ProgressState>('idle');

const appVersion = __APP_VERSION__;
// duration of the last load and save, to check the load times on the phone
const TIMING_LABELS: Record<string, string> = { getState: 'Letztes Laden', saveTraining: 'Letztes Speichern' };
const timingLines = Object.entries(TIMING_LABELS).flatMap(([action, label]) => {
  const timing = loadTimings()[action];
  if (!timing) return [];
  const seconds = (ms: number) => formatNumber(Math.round(ms / 100) / 10);
  const script = timing.scriptMs !== null ? `, davon Script ${seconds(timing.scriptMs)} s` : '';
  return [`${label}: ${seconds(timing.totalMs)} s${script}`];
});

const apiOutdated = computed(() => props.apiVersion !== null && isOlderVersion(props.apiVersion, MIN_API_VERSION));
// works, but a newer script exists (new functions, e.g. plan editing in the analysis): only a quiet line
const apiBehind = computed(() => props.apiVersion !== null && !apiOutdated.value && isOlderVersion(props.apiVersion, LATEST_API_VERSION));

// QR code from "Handy verbinden" in the sheet: same link as pasting, then the connection is tested
const scanning = ref(false);
function scanned(link: string) {
  scanning.value = false;
  setupLink.value = link;
  applyLink();
}

function applyLink() {
  const parsed = parseSetupLink(setupLink.value.trim());
  if (!parsed) {
    testFailed.value = true;
    testResult.value = 'Das ist kein gültiger Einrichtungslink.';
    return;
  }
  apiUrl.value = parsed.apiUrl;
  apiKey.value = parsed.apiKey;
  setupLink.value = '';
  testConnection();
}

function current(): Settings {
  return {
    apiUrl: apiUrl.value.trim(),
    apiKey: apiKey.value.trim(),
    plates: plates.value,
  };
}

async function testConnection() {
  testing.value = true;
  testResult.value = '';
  try {
    const result = await withProgress(testState, () => ping(current()));
    testFailed.value = false;
    testResult.value = `Verbunden mit „${result.sheetName}“ (Web-API ${result.apiVersion}).`;
    if (isOlderVersion(result.apiVersion, MIN_API_VERSION)) {
      testResult.value += ` Bitte das Script im Sheet aktualisieren (mindestens ${MIN_API_VERSION}).`;
    }
  } catch (error) {
    testFailed.value = true;
    testResult.value = errorMessage(error);
  } finally {
    testing.value = false;
  }
}
</script>

<template>
  <main class="screen">
    <header class="bar">
      <button class="ghost" @click="emit('back')">‹ Zurück</button>
      <h1>Einstellungen</h1>
    </header>

    <section class="card">
      <h2>Einrichtungslink</h2>
      <p class="muted">Im Sheet Trainings-Tracker → Handy verbinden wählen und den QR-Code scannen. Oder den Link von dort hier einfügen.</p>
      <button v-hint="'Öffnet die Kamera. Den QR-Code aus „Handy verbinden“ im Sheet scannen, Adresse und Schlüssel werden übernommen.'" class="primary big" @click="scanning = true">QR-Code scannen</button>
      <input v-model="setupLink" type="url" placeholder="oder Link einfügen: https://…#api=…&key=…" autocomplete="off" />
      <button v-hint="'Übernimmt Adresse und Schlüssel aus deinem Einrichtungslink aus dem Sheet.'" @click="applyLink">Link übernehmen</button>
      <QrScanner v-if="scanning" @found="scanned" @close="scanning = false" />
    </section>

    <section class="card">
      <h2>Verbindung</h2>
      <label>Web-API-Adresse<input v-model="apiUrl" type="url" placeholder="https://script.google.com/…/exec" autocomplete="off" /></label>
      <label>Schlüssel<input v-model="apiKey" type="password" autocomplete="off" /></label>
      <ProgressButton :state="testState" action="ping" busy-text="Teste …" done-text="✓ Verbunden" error-text="Keine Verbindung" @click="testConnection">Verbindung testen</ProgressButton>
      <p v-if="testResult" class="message" :class="{ error: testFailed, success: !testFailed }">{{ testResult }}</p>
    </section>

    <section class="card">
      <h2>Hantelscheiben</h2>
      <p class="muted">Tipp an, welche Scheiben es in deinem Gym gibt. Gilt sofort.</p>
      <div class="plate-grid">
        <button
          v-for="kg in plateChoices"
          :key="kg"
          type="button"
          class="plate-toggle"
          :class="{ off: !plates.includes(kg) }"
          :style="{ background: plateLook(kg).color, color: plateLook(kg).label }"
          :aria-pressed="plates.includes(kg)"
          @click="togglePlate(kg)"
        >{{ formatNumber(kg) }}</button>
      </div>
    </section>

    <section class="card">
      <h2>Darstellung</h2>
      <label class="switch-row">
        Dunkelmodus
        <input v-model="dark" type="checkbox" class="switch" role="switch" />
      </label>
      <p class="day-view-label">Trainingstag öffnen als</p>
      <div v-glide class="view-switch" role="group" aria-label="Trainingstag öffnen als">
        <button :aria-pressed="dayView === 'cards'" @click="dayView = 'cards'">Karten</button>
        <button :aria-pressed="dayView === 'list'" @click="dayView = 'list'">Liste</button>
      </div>
      <p class="muted small">Der Trainingstag wird zuerst als Karten oder kompakt als Liste angezeigt.</p>
      <label class="switch-row">
        Deload-Woche kennzeichnen
        <input v-model="deloadMark" type="checkbox" class="switch" role="switch" />
      </label>
      <p class="muted small">In einer Deload-Woche bekommt die App einen zart rosa Hintergrund.</p>
    </section>

    <section v-if="codeUnlocked" class="card">
      <h2>Mein Code</h2>
      <p class="muted small">Ein Bild, z. B. ein Screenshot deines QR-Codes. Es bleibt nur auf diesem Gerät.</p>
      <img v-if="codeImage" :src="codeImage" alt="Hinterlegter Code" class="code-preview" />
      <label class="file-button">
        {{ codeImage ? 'Anderes Bild wählen' : 'Bild wählen' }}
        <input type="file" accept="image/*" @change="pickCodeImage" />
      </label>
      <button v-if="codeImage" @click="removeCodeImage">Bild entfernen</button>
      <p v-if="codeMessage" class="message" :class="{ error: codeFailed, success: !codeFailed }">{{ codeMessage }}</p>
    </section>

    <button class="big primary" @click="emit('save', current())">Speichern</button>

    <section class="card">
      <h2>Globale Einstellungen</h2>
      <p class="muted small">Aus dem Blatt „Einstellungen“ in deinem Sheet. Sie gelten auf allen Geräten und für die PC-Auswertung.</p>
      <template v-if="globals.length">
        <div v-for="s in globals" :key="s.key" class="global">
          <label v-if="isSwitch(s)" class="switch-row">
            <span v-hint="s.help || labelOf(s)">{{ labelOf(s) }}</span>
            <input v-model="globalInputs[s.key]" type="checkbox" class="switch" role="switch" @change="globalsDirty = true" />
          </label>
          <label v-else-if="s.options"><span v-hint="s.help || labelOf(s)">{{ labelOf(s) }}</span>
            <select v-model="globalInputs[s.key]" @change="globalsDirty = true">
              <option v-for="o in s.options" :key="o" :value="o">{{ o }}</option>
            </select>
          </label>
          <label v-else><span v-hint="s.help || labelOf(s)">{{ labelOf(s) }}</span>
            <input v-model="globalInputs[s.key]" type="text" inputmode="decimal" autocomplete="off" @input="globalsDirty = true" />
          </label>
          <p class="muted small">{{ s.help }}</p>
        </div>
        <ProgressButton v-hint="'Schreibt die Werte ins Blatt Einstellungen. Sie gelten dann für alle Geräte.'" :state="globalsState" action="updateSettings"
          busy-text="Speichert …" done-text="✓ Gespeichert" error-text="Nicht gespeichert" :disabled="!globalsDirty && globalsState === 'idle'" @click="saveGlobals">
          Globale Einstellungen speichern
        </ProgressButton>
        <p v-if="globalsMessage" class="message" :class="{ error: globalsFailed, success: !globalsFailed }">{{ globalsMessage }}</p>
      </template>
      <p v-else-if="state" class="muted">Dafür braucht es Script-Version 1.9.0 im Sheet.
        <a :href="UPDATE_GUIDE_URL" target="_blank" rel="noopener">Anleitung zum Aktualisieren</a></p>
      <p v-else class="muted">Erst die Verbindung einrichten, dann erscheinen hier die Einstellungen aus dem Sheet.</p>
    </section>

    <p class="muted small" @click="tapVersion">
      App {{ appVersion }} · Web-API {{ apiVersion ?? 'unbekannt' }}
    </p>
    <p v-if="apiBehind" class="muted small script-behind">
      Script {{ apiVersion }} – aktuell ist {{ LATEST_API_VERSION }}.
      <a :href="UPDATE_GUIDE_URL" target="_blank" rel="noopener">Anleitung</a>
    </p>
    <p v-if="timingLines.length" class="muted small">
      <template v-for="line in timingLines" :key="line">{{ line }}<br /></template>
    </p>
    <p v-if="apiOutdated" class="message error">
      Das Script in deinem Sheet ist älter als diese App braucht (mindestens {{ MIN_API_VERSION }}).
      <a :href="UPDATE_GUIDE_URL" target="_blank" rel="noopener">Anleitung zum Aktualisieren</a>
    </p>
  </main>
</template>

<style scoped>
.global { display: flex; flex-direction: column; gap: 4px; padding: 8px 0; border-bottom: 1px solid var(--bg); }
.global p { margin: 0; }
.code-preview { max-width: 160px; align-self: center; border-radius: 8px; background: #fff; }
.file-button {
  min-height: 44px;
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--text);
  font-size: 1rem;
  align-items: center;
  justify-content: center;
}
.file-button { position: relative; overflow: hidden; }
.file-button input { position: absolute; inset: 0; opacity: 0; }
.plate-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.plate-toggle { min-height: 44px; padding: 0; font-weight: 600; border: 1px solid rgb(0 0 0 / 15%); }
.plate-toggle.off { background: transparent !important; color: var(--muted) !important; border: 1.5px dashed var(--muted); }
.day-view-label { margin: 14px 0 6px; }
</style>
