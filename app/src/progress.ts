// Estimated duration of a web API call, for buttons that turn into a loading bar (ProgressButton, HoldButton).
// Each page (phone app, analysis, import) keeps its own last 5 durations per action in this browser;
// the bar runs over their median and slows down towards the end.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue';

// own store per page: analysis and import share the browser storage with the app on the same address
const PATH = typeof location === 'undefined' ? '' : location.pathname;
const PAGE = /\/auswertung\//.test(PATH) ? 'analysis' : /\/import\//.test(PATH) ? 'import' : 'app';
const HISTORY_KEY = `tt.timingHistory.${PAGE}`;
const KEEP = 5;                     // durations kept per action and kind
const COLD_AFTER_MS = 10 * 60_000;  // no call for this long: Apps Script probably starts cold
const DEFAULT_MS = 3000;            // nothing measured yet
const COLD_FACTOR = 1.8;            // cold start without own cold measurements
export const BAR_HOLD = 0.92;       // the bar waits here until the answer comes

interface History { warm: Record<string, number[]>; cold: Record<string, number[]>; lastAt: number }

function load(): History {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? 'null');
    if (raw && typeof raw === 'object') return { warm: raw.warm ?? {}, cold: raw.cold ?? {}, lastAt: Number(raw.lastAt) || 0 };
  } catch { /* ignore */ }
  return { warm: {}, cold: {}, lastAt: 0 };
}

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** true if the next call probably starts Apps Script cold (no call for 10 minutes). */
export function likelyCold(now = Date.now(), history = load()): boolean {
  return !history.lastAt || now - history.lastAt > COLD_AFTER_MS;
}

/** Expected duration of an action in ms, from the last calls (cold or warm, whichever applies now). */
export function estimateMs(action: string, now = Date.now(), history = load()): number {
  const warm = history.warm[action] ?? [];
  const cold = history.cold[action] ?? [];
  if (likelyCold(now, history)) {
    if (cold.length) return median(cold);
    return (warm.length ? median(warm) : DEFAULT_MS) * COLD_FACTOR;
  }
  return warm.length ? median(warm) : cold.length ? median(cold) / COLD_FACTOR : DEFAULT_MS;
}

/** Called by the API client after every request. startedAt: Date.now() when the request began. */
export function rememberDuration(action: string, ms: number, startedAt: number) {
  try {
    const history = load();
    const kind = likelyCold(startedAt, history) ? 'cold' : 'warm';
    history[kind][action] = [...(history[kind][action] ?? []), Math.round(ms)].slice(-KEEP);
    history.lastAt = startedAt + ms;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch { /* the bar then uses the default */ }
}

/** Share of the bar after `elapsed` ms of an `estimate`: fast at first, slower towards the end, never past BAR_HOLD. */
export function barAt(elapsed: number, estimate: number): number {
  const t = Math.min(1, Math.max(0, elapsed / Math.max(estimate, 1)));
  return BAR_HOLD * (1 - Math.pow(1 - t, 2.2));
}

export type ProgressState = 'idle' | 'busy' | 'done' | 'error';

/**
 * Bar value for a button: runs while state is 'busy', jumps to 1 on 'done' or 'error', back to 0 on 'idle'.
 * late: the call takes clearly longer than estimated (the bar shimmers).
 */
export function useEstimatedBar(state: Ref<ProgressState>, action: () => string) {
  const value = ref(0);
  const late = ref(false);
  let frame = 0;
  const stop = () => cancelAnimationFrame(frame);
  watch(state, (now) => {
    stop();
    late.value = false;
    if (now === 'busy') {
      const estimate = estimateMs(action());
      const start = performance.now();
      const tick = (t: number) => {
        value.value = barAt(t - start, estimate);
        late.value = t - start > estimate * 1.15;
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    } else value.value = now === 'idle' ? 0 : 1;
  }, { immediate: true });
  onBeforeUnmount(stop);
  return { value, late };
}

/**
 * Runs a call with a button state: busy while it runs, then done (or error) for a moment, then idle again.
 * Returns the call's result; errors are thrown on after the state is set.
 */
export async function withProgress<T>(state: Ref<ProgressState>, call: () => Promise<T>, doneMs = 1100, errorMs = 1600): Promise<T> {
  state.value = 'busy';
  try {
    const result = await call();
    state.value = 'done';
    window.setTimeout(() => { if (state.value === 'done') state.value = 'idle'; }, doneMs);
    return result;
  } catch (error) {
    state.value = 'error';
    window.setTimeout(() => { if (state.value === 'error') state.value = 'idle'; }, errorMs);
    throw error;
  }
}
