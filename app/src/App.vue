<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import StartView from './views/StartView.vue';
import TrainingView from './views/TrainingView.vue';
import SettingsView from './views/SettingsView.vue';
import HistoryView from './views/HistoryView.vue';
import BodyView from './views/BodyView.vue';
import PullToRefresh from './views/PullToRefresh.vue';
import HintBar from './views/HintBar.vue';
import ScriptNotice from './views/ScriptNotice.vue';
import ProgressionDialog from './views/ProgressionDialog.vue';
import QuoteOverlay from './views/QuoteOverlay.vue';
import { randomQuote, type Quote } from './quotes';
import { errorMessage, getState, isOlderVersion, MIN_API_VERSION, type State } from './api';
import { loadDraft, newDraft, removeDraft, saveDraft, type Draft } from './draft';
import { todayIso } from './format';
import { deloadStatus } from './deload';
import {
  loadCachedState, loadProgressionAsked, loadSettings, parseSetupLink, saveCachedState, saveProgressionAsked, saveSettings, type Settings, loadDeloadMark, saveDeloadMark
} from './storage';

// A handful of screens: a simple switch is enough, no router needed.
type Screen = 'start' | 'training' | 'settings' | 'history' | 'body';
const screen = ref<Screen>('start');
const settings = ref<Settings>(loadSettings());
// the last known state is shown at once; reload() replaces it with the fresh one
const state = ref<State | null>(loadCachedState<State>(settings.value.apiUrl));
// script too old for essential functions: info window at the top, once per app start
const noticeClosed = ref(false);
const scriptTooOld = computed(() => state.value !== null && isOlderVersion(state.value.apiVersion || '0.0.0', MIN_API_VERSION));
const draft = ref<Draft | null>(loadDraft());
const loading = ref(false);
// the date of today, renewed when the app comes back to the foreground (it may have stayed open past midnight)
const today = ref(todayIso());
function updateToday() {
  if (document.visibilityState === 'visible') today.value = todayIso();
}
const loadError = ref('');

// deload week: soft pink background while it runs or the open training is a deload (setting "Deload-Woche kennzeichnen")
const deloadMark = ref(loadDeloadMark());
const inDeload = computed(() => deloadMark.value && (
  (screen.value === 'training' && draft.value?.deload === true)
  || (state.value !== null && deloadStatus(state.value, today.value).kind === 'active')));
watch(deloadMark, saveDeloadMark);
watch(inDeload, (on) => {
  if (on) document.documentElement.dataset.deload = '';
  else delete document.documentElement.dataset.deload;
}, { immediate: true });

// every change of the running training is stored at once (section 4.2)
watch(draft, (current) => {
  if (current?.touched) saveDraft(current);
  else removeDraft();
}, { deep: true });

async function reload() {
  if (!settings.value.apiUrl || !settings.value.apiKey) {
    state.value = null;
    return;
  }
  loading.value = true;
  loadError.value = '';
  try {
    applyState(await getState(settings.value));
  } catch (error) {
    loadError.value = errorMessage(error);
  } finally {
    loading.value = false;
  }
}

/** New state from the web API (after loading or saving); also kept for the next start. */
function applyState(fresh: State) {
  state.value = fresh;
  saveCachedState(settings.value.apiUrl, fresh);
  // a training opened before the data arrived gets its exercises now
  if (draft.value && !draft.value.touched && draft.value.items.length === 0) {
    draft.value = newDraft(fresh, draft.value.day, draft.value.date);
  }
}

// "Wie willst du steigern?": once per device, on the start screen after the app is connected to a sheet
// (not during setup, so it does not get in the way); writing the choice needs web API 1.9.0
const progressionAsked = ref(loadProgressionAsked());
const showProgression = computed(() =>
  !progressionAsked.value && screen.value === 'start' && Boolean(settings.value.apiUrl && settings.value.apiKey) &&
  state.value !== null && !isOlderVersion(state.value.apiVersion, '1.9.0'));
function progressionDone() {
  saveProgressionAsked();
  progressionAsked.value = true;
}

const quote = ref<Quote | undefined>();

function openDay(day: string) {
  const running = draft.value;
  if (running?.touched && running.day !== day &&
      !confirm(`Das ungespeicherte Training „${running.day}“ verwerfen und „${day}“ beginnen?`)) {
    return;
  }
  if (!running || running.day !== day || !running.touched) {
    draft.value = state.value
      ? newDraft(state.value, day)
      : newDraftPlaceholder(day);
    quote.value = randomQuote();   // only for a fresh start, not when continuing a running training
  }
  screen.value = 'training';
}

/** Training opened before the data arrived; reload() fills in the exercises. */
function newDraftPlaceholder(day: string): Draft {
  return newDraft({ apiVersion: '', days: [], exercises: [], history: {} }, day);
}

function discardTraining() {
  draft.value = null;
  screen.value = 'start';
}

/** Plates are saved as soon as they are tapped; unsaved link and key stay untouched. */
function applyPlates(plates: number[]) {
  settings.value = { ...settings.value, plates };
  saveSettings(settings.value);
}

function applySettings(updated: Settings) {
  if (updated.apiUrl !== settings.value.apiUrl) state.value = null;   // other sheet: do not show the old data
  settings.value = updated;
  saveSettings(updated);
  screen.value = 'start';
  reload();
}

onMounted(() => document.addEventListener('visibilitychange', updateToday));
onBeforeUnmount(() => document.removeEventListener('visibilitychange', updateToday));

onMounted(() => {
  // a setup link opened directly in the browser (works outside iOS home screen apps)
  const fromLink = parseSetupLink(location.href);
  if (fromLink) {
    applySettings({ ...settings.value, ...fromLink });
    history.replaceState(null, '', location.pathname);
    return;
  }
  // an unsaved training continues right away (section 4.1)
  if (draft.value?.touched) screen.value = 'training';
  reload();
});
</script>

<template>
  <!-- only on screens without inputs: elsewhere a pull would reload and drop unsaved entries -->
  <PullToRefresh :enabled="screen === 'start' || screen === 'history'" />
  <StartView
    v-if="screen === 'start'"
    :configured="Boolean(settings.apiUrl && settings.apiKey)"
    :state="state"
    :loading="loading"
    :error="loadError"
    :running-day="draft?.touched ? draft.day : null"
    :today="today"
    @open-day="openDay"
    @open-settings="screen = 'settings'"
    @open-history="screen = 'history'"
    @open-body="screen = 'body'"
    @reload="reload"
  />
  <TrainingView
    v-else-if="screen === 'training' && draft"
    :draft="draft"
    :state="state"
    :settings="settings"
    :load-error="loadError"
    :reload="reload"
    :apply-state="applyState"
    :today="today"
    :hold-intro="!!quote"
    @back="screen = 'start'"
    @discard="discardTraining"
    @saved="draft = $event"
  />
  <HistoryView
    v-else-if="screen === 'history'"
    :state="state"
    :settings="settings"
    @back="screen = 'start'"
  />
  <BodyView
    v-else-if="screen === 'body'"
    :state="state"
    :settings="settings"
    :apply-state="applyState"
    :today="today"
    @back="screen = 'start'"
  />
  <SettingsView
    v-else-if="screen === 'settings'"
    :settings="settings"
    :api-version="state?.apiVersion ?? null"
    :state="state"
    v-model:deload-mark="deloadMark"
    @save="applySettings"
    @plates-changed="applyPlates"
    @state-updated="applyState"
    @back="screen = 'start'"
  />
  <ProgressionDialog
    v-if="showProgression && state"
    :settings="settings"
    :per-set-weight="state.perSetWeight === true"
    @state-updated="applyState"
    @done="progressionDone"
  />
  <QuoteOverlay v-if="quote && screen === 'training'" :quote="quote" @close="quote = undefined" />
  <ScriptNotice v-if="scriptTooOld && !noticeClosed" :version="state?.apiVersion ?? ''" @close="noticeClosed = true" />
  <HintBar />
</template>
