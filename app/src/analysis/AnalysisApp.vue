<script setup lang="ts">
// PC analysis (requirements spec "PC-Auswertung (Subpage)"): read-only, opened from a bookmark.
// Five pages and a handful of states: a simple switch is enough, no router needed.
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { errorMessage, getAnalysis } from '../api';
import { loadSettings, parseSetupLink, saveSettings, type Settings } from '../storage';
import { exerciseStats, type AnalysisData, type ExerciseStats } from './analysis';
import { loadMode, loadThemeId, saveMode, saveThemeId, themeStyle, THEMES, type Mode } from './themes';
import { toastText } from './toast';
import { withViewTransition } from './viewTransition';
import OverviewPage from './OverviewPage.vue';
import ExercisePage from './ExercisePage.vue';
import VolumePage from './VolumePage.vue';
import BodyPage from './BodyPage.vue';
import SkeletonPage from './SkeletonPage.vue';
import PlanPage from './PlanPage.vue';
import RecapPage from './RecapPage.vue';
import SetupPage from './SetupPage.vue';
import ProgressButton from '../ProgressButton.vue';
import { withProgress, type ProgressState } from '../progress';
// icons: local SVG files in one line style, coloured with the text colour (currentColor)
import iconOverview from './icons/overview.svg?raw';
import iconPlan from './icons/plan.svg?raw';
import iconRecap from './icons/recap.svg?raw';
import iconExercise from './icons/exercise.svg?raw';
import iconVolume from './icons/volume.svg?raw';
import iconBody from './icons/body.svg?raw';
import iconRefresh from './icons/refresh.svg?raw';
import iconImport from './icons/import.svg?raw';
import iconCollapse from './icons/collapse.svg?raw';

type Page = 'overview' | 'plan' | 'recap' | 'exercise' | 'volume' | 'body';
const PAGES: { id: Page; label: string; icon: string }[] = [
  { id: 'overview', label: 'Übersicht', icon: iconOverview },
  { id: 'plan', label: 'Plan', icon: iconPlan },
  { id: 'recap', label: 'Recap', icon: iconRecap },
  { id: 'exercise', label: 'Übung', icon: iconExercise },
  { id: 'volume', label: 'Volumen', icon: iconVolume },
  { id: 'body', label: 'Körper', icon: iconBody },
];

// the navigation folds to a narrow bar with icons only; the choice is kept in the browser.
// On narrow windows the navigation sits on top of the page, there it always shows the text.
const NAV_KEY = 'tt.analysis.navCollapsed';
const navCollapsed = ref((() => { try { return localStorage.getItem(NAV_KEY) === '1'; } catch { return false; } })());
const wide = ref(window.matchMedia('(min-width: 761px)').matches);
window.matchMedia('(min-width: 761px)').addEventListener('change', (e) => { wide.value = e.matches; });
const collapsed = computed(() => navCollapsed.value && wide.value);
function toggleNav() {
  navCollapsed.value = !navCollapsed.value;
  try { localStorage.setItem(NAV_KEY, navCollapsed.value ? '1' : '0'); } catch { /* lasts for this visit */ }
}

const settings = ref<Settings>(takeSetupLink());
const page = ref<Page>('overview');
const selectedExercise = ref<string | null>(null);
const selectedDay = ref('Alle');
const volumeWeek = ref<string | null>(null);   // week (its Monday) the volume page opens with, e.g. from the dashboard   // training day chosen in the overview; kept while visiting other pages

// The page (and the chosen exercise or day) is in the address, e.g. #recap, #uebung/E06 or #uebersicht/Push, so reloading the
// browser, a bookmark and the back button keep the place. Read after takeSetupLink removed a setup link.
const SLUGS: Record<Page, string> = { overview: 'uebersicht', plan: 'plan', recap: 'recap', exercise: 'uebung', volume: 'volumen', body: 'koerper' };

function readAddress() {
  const [slug, id] = window.location.hash.slice(1).split('/');
  const found = (Object.keys(SLUGS) as Page[]).find((p) => SLUGS[p] === slug);
  page.value = found ?? 'overview';
  if (found === 'exercise' && id) selectedExercise.value = decodeURIComponent(id);
  if (page.value === 'overview') selectedDay.value = id ? decodeURIComponent(id) : 'Alle';
  volumeWeek.value = found === 'volume' && /^\d{4}-\d{2}-\d{2}$/.test(id ?? '') ? id : null;
}

function address(): string {
  const id = page.value === 'exercise' && selectedExercise.value ? `/${encodeURIComponent(selectedExercise.value)}`
    : page.value === 'overview' && selectedDay.value !== 'Alle' ? `/${encodeURIComponent(selectedDay.value)}`
    : page.value === 'volume' && volumeWeek.value ? `/${volumeWeek.value}` : '';
  return `#${SLUGS[page.value]}${id}`;
}

readAddress();
// a new page is a new history entry (back button), another exercise or day on the same page is not
watch([page, selectedExercise, selectedDay, volumeWeek], ([newPage], [oldPage]) => {
  const next = address();
  if (window.location.hash === next) return;
  const url = window.location.pathname + window.location.search + next;
  if (newPage !== oldPage) history.pushState(null, '', url);
  else history.replaceState(null, '', url);
});
// a setup link pasted into the open page arrives as an address change too
function addressChanged() {
  if (parseSetupLink(window.location.href)) { settings.value = takeSetupLink(); load(); }
  withViewTransition(readAddress);
}
window.addEventListener('popstate', addressChanged);
onUnmounted(() => window.removeEventListener('popstate', addressChanged));
const data = ref<AnalysisData | null>(null);
const loadedAt = ref('');
const loading = ref(false);
const syncState = ref<ProgressState>('idle');   // the sync button turns into a loading bar
const error = ref('');
const themeId = ref(loadThemeId());
const mode = ref<Mode>(loadMode());
// colour choice folds away behind one button; a click outside or Esc closes it
const themesOpen = ref(false);
const themeBox = ref<HTMLElement | null>(null);
const closeThemes = (event: Event) => {
  if (themesOpen.value && !themeBox.value?.contains(event.target as Node)) themesOpen.value = false;
};
onMounted(() => document.addEventListener('pointerdown', closeThemes));
onUnmounted(() => document.removeEventListener('pointerdown', closeThemes));
function chooseMode(next: Mode) {
  mode.value = next;
  saveMode(next);
}
// the page behind the app (overscroll, short pages) takes the background colour too
watch([themeId, mode], () => {
  document.documentElement.style.background = themeStyle(THEMES.find((t) => t.id === themeId.value) ?? THEMES[0], mode.value)['--a-bg'];
}, { immediate: true });

function goTo(next: Page, week: string | null = null) {
  if (next !== page.value) withViewTransition(() => { volumeWeek.value = week; page.value = next; });
}

// the highlight in the navigation glides to the chosen page
const navLinks = ref<HTMLElement | null>(null);
const navPill = ref<{ top: number; height: number } | null>(null);
function placeNavPill() {
  const active = navLinks.value?.querySelector<HTMLElement>('[aria-current="page"]');
  navPill.value = active ? { top: active.offsetTop, height: active.offsetHeight } : null;
}
watch(page, () => nextTick(placeNavPill));
watch(collapsed, () => { nextTick(placeNavPill); setTimeout(placeNavPill, 450); });   // entries change height while folding

// hover: a second, lighter highlight follows the mouse from entry to entry, like in the ⋯ menus
const navHover = ref<{ top: number; height: number; visible: boolean; snap: boolean } | null>(null);
function hoverNav(event: Event) {
  const link = (event.target as HTMLElement).closest<HTMLElement>('.a-nav-link');
  if (!link) return;
  const first = !navHover.value?.visible;
  navHover.value = { top: link.offsetTop, height: link.offsetHeight, visible: true, snap: first && !navHover.value };
}
function leaveNav() {
  if (navHover.value) navHover.value = { ...navHover.value, visible: false, snap: false };
}
onMounted(() => {
  nextTick(placeNavPill);
  document.fonts?.ready.then(placeNavPill);   // the web fonts change the button heights
});

/**
 * The bookmark carries #api=…&key=…: store it in this browser and remove it from the address bar,
 * so it is not shown or copied by accident. The bookmark itself keeps the link.
 */
function takeSetupLink(): Settings {
  const current = loadSettings();
  const link = parseSetupLink(window.location.href);
  if (!link) return current;
  const next = { ...current, ...link };
  saveSettings(next);
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return next;
}

const configured = computed(() => Boolean(settings.value.apiUrl && settings.value.apiKey));
const theme = computed(() => THEMES.find((t) => t.id === themeId.value) ?? THEMES[0]);

// statistics per exercise, computed once per load and shared by all pages
const stats = computed(() => {
  const map = new Map<string, ExerciseStats>();
  if (!data.value) return map;
  for (const exercise of data.value.exercises) map.set(exercise.id, exerciseStats(exercise, data.value.log, data.value.body));
  return map;
});
const trainingTotal = computed(() => new Set((data.value?.log ?? []).map((r) => `${r[0]}|${r[1]}`)).size);

async function load() {
  if (!configured.value || loading.value) return;
  loading.value = true;
  error.value = '';
  try {
    data.value = await withProgress(syncState, () => getAnalysis(settings.value));
    loadedAt.value = new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

function chooseTheme(id: string) {
  themeId.value = id;
  saveThemeId(id);
}

// the exercise name that was clicked (overview, plan, recap); it moves up into the title of the exercise page
let clickedLink: Element | null = null;
const rememberLink = (event: Event) => { clickedLink = (event.target as Element | null)?.closest?.('.a-link') ?? null; };
onMounted(() => document.addEventListener('click', rememberLink, true));
onUnmounted(() => document.removeEventListener('click', rememberLink, true));

function openExercise(id: string) {
  const shared = clickedLink;
  clickedLink = null;
  withViewTransition(() => {
    selectedExercise.value = id;
    page.value = 'exercise';
    window.scrollTo(0, 0);
  }, { element: shared, name: 'exercise-title' });
}

function connected(next: Settings) {
  settings.value = next;
  load();
}

onMounted(load);
</script>

<template>
  <div class="a-root" :class="{ dark: mode === 'dark' }" :style="themeStyle(theme, mode)">
    <nav class="a-nav" :class="{ collapsed }" aria-label="Bereiche">
      <div class="a-brand">
        <span class="a-brand-text">Trainings-Auswertung</span>
        <button v-if="wide" type="button" class="a-nav-collapse" :aria-label="collapsed ? 'Leiste aufklappen' : 'Leiste einklappen'"
          :aria-expanded="!collapsed" :data-tip="collapsed ? 'Leiste aufklappen' : undefined" @click="toggleNav" v-html="iconCollapse"></button>
      </div>
      <template v-if="configured">
        <div ref="navLinks" class="a-nav-links" @mouseover="hoverNav" @mouseleave="leaveNav">
          <span v-if="navHover" class="a-nav-hover" :class="{ visible: navHover.visible, snap: navHover.snap }" aria-hidden="true"
            :style="{ transform: `translateY(${navHover.top}px)`, height: `${navHover.height}px` }"></span>
          <span v-if="navPill" class="a-nav-pill" aria-hidden="true" :style="{ transform: `translateY(${navPill.top}px)`, height: `${navPill.height}px` }"></span>
          <button
            v-for="p in PAGES"
            :key="p.id"
            type="button"
            class="a-nav-link"
            :aria-current="page === p.id ? 'page' : undefined"
            :data-tip="collapsed ? p.label : undefined"
            @click="goTo(p.id)"
          ><span class="a-nav-icon" v-html="p.icon"></span><span class="a-nav-text">{{ p.label }}</span></button>
        </div>
        <div class="a-meta">
          <template v-if="loading">Lädt …</template>
          <template v-else-if="data">Stand {{ loadedAt }}<br />{{ trainingTotal }} Trainings im Log</template>
        </div>
        <ProgressButton class="a-small-button a-reload" :state="syncState" action="getAnalysis" :busy-text="collapsed ? '' : 'Lädt …'"
          :done-text="collapsed ? '✓' : '✓ Aktuell'" :error-text="collapsed ? '!' : 'Fehler'"
          :data-tip="collapsed ? (data ? `Daten sync · Stand ${loadedAt}` : 'Daten sync') : undefined"
          @click="load"><span class="a-nav-icon" v-html="iconRefresh"></span><span class="a-nav-text">Daten sync</span></ProgressButton>
        <!-- the import page (Strong CSV) is its own page next to the analysis -->
        <a class="a-small-button a-reload" href="../import/" target="_blank" rel="noopener" :data-tip="collapsed ? 'Import' : undefined"><span class="a-nav-icon" v-html="iconImport"></span><span class="a-nav-text">Import</span></a>
      </template>
      <div ref="themeBox" class="a-themes" @keydown.esc="themesOpen = false">
        <button type="button" class="a-theme-toggle" :aria-expanded="themesOpen" aria-controls="theme-panel" aria-label="Farbschema"
          :data-tip="collapsed && !themesOpen ? 'Farbschema' : undefined" @click="themesOpen = !themesOpen">
          <span style="display: flex">
            <span class="a-dot" :style="{ background: themeStyle(theme, mode)['--a-accent'] }"></span>
            <span class="a-dot" :style="{ background: themeStyle(theme, mode)['--a-record'], marginLeft: '-4px' }"></span>
          </span>
          <span class="a-theme-toggle-text">Farbschema<small>{{ theme.name }} · {{ mode === 'dark' ? 'Dunkel' : 'Hell' }}</small></span>
          <span class="a-chevron" aria-hidden="true">▾</span>
        </button>
        <div id="theme-panel" class="a-theme-panel" :class="{ open: themesOpen }" :inert="!themesOpen">
          <div class="a-theme-panel-inner">
            <div v-glide class="a-segments a-mode" role="group" aria-label="Hell oder dunkel">
              <button type="button" :aria-pressed="mode === 'light'" @click="chooseMode('light')">Hell</button>
              <button type="button" :aria-pressed="mode === 'dark'" @click="chooseMode('dark')">Dunkel</button>
            </div>
            <div role="group" aria-label="Farbschema" style="display: flex; flex-direction: column; gap: 4px">
              <button
                v-for="t in THEMES"
                :key="t.id"
                type="button"
                class="a-theme"
                :aria-pressed="t.id === themeId"
                @click="chooseTheme(t.id)"
              >
                <span style="display: flex">
                  <span class="a-dot" :style="{ background: t.accent }"></span>
                  <span class="a-dot" :style="{ background: t.record, marginLeft: '-4px' }"></span>
                </span>
                {{ t.name }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>

    <main class="a-main">
      <SetupPage v-if="!configured" @connected="connected" />
      <template v-else>
        <p v-if="error" class="a-error" role="alert">{{ error }}</p>
        <!-- skeleton while the first load runs, then a soft handoff to the page -->
        <Transition name="a-handoff" mode="out-in">
          <SkeletonPage v-if="loading && !data" :page="page" />
          <div v-else-if="data" class="a-page">
            <OverviewPage v-if="page === 'overview'" v-model:day="selectedDay" :data="data" :stats="stats" @open="openExercise" @go="(p, week) => goTo(p, week)" />
            <PlanPage v-else-if="page === 'plan'" :data="data" :settings="settings" @open="openExercise" @updated="data = $event" />
            <RecapPage v-else-if="page === 'recap'" :data="data" :stats="stats" @open="openExercise" />
            <ExercisePage v-else-if="page === 'exercise'" v-model:selected="selectedExercise" :data="data" :stats="stats" />
            <VolumePage v-else-if="page === 'volume'" :key="volumeWeek ?? ''" :data="data" :week="volumeWeek" />
            <BodyPage v-else :data="data" :stats="stats" />
          </div>
        </Transition>
      </template>
    </main>
    <Transition name="a-toast">
      <div v-if="toastText" class="a-toast" role="status">✓ {{ toastText }}</div>
    </Transition>
  </div>
</template>
