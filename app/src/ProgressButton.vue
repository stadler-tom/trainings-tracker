<script setup lang="ts">
// A button that turns into a loading bar while its web API call runs and back into the button afterwards.
// The bar runs over the usual duration of that call (progress.ts). Used in the phone app and the analysis:
// classes and listeners of the caller land on the button, the colours follow its text colour.
import { toRef } from 'vue';
import { useEstimatedBar, type ProgressState } from './progress';

const props = withDefaults(defineProps<{
  state: ProgressState;
  action: string;              // web API action whose duration is estimated, e.g. 'saveTraining'
  busyText?: string;
  doneText?: string;
  errorText?: string;
}>(), { busyText: 'Lädt …', doneText: '✓', errorText: 'Fehler' });

const { value, late } = useEstimatedBar(toRef(props, 'state'), () => props.action);
</script>

<template>
  <button type="button" class="pbtn" :class="[state, { late }]" :aria-busy="state === 'busy'">
    <span class="pbtn-fill" :style="{ transform: `scaleX(${value})` }" aria-hidden="true"></span>
    <span class="pbtn-label"><slot /></span>
    <span class="pbtn-status" :aria-hidden="state === 'idle'">{{ state === 'busy' ? busyText : state === 'done' ? doneText : state === 'error' ? errorText : '' }}</span>
  </button>
</template>

<style>
/* not scoped: the caller's own button classes (primary, big, a-small-button …) stay in charge of the look */
.pbtn { position: relative; overflow: hidden; isolation: isolate;
  transition: border-radius 450ms var(--a-spring, var(--spring, ease)), background-color 250ms, border-color 250ms, color 250ms; }
.pbtn-fill { position: absolute; inset: 0; z-index: -1; transform-origin: left center; pointer-events: none;
  background: color-mix(in srgb, currentColor 22%, transparent); transition: transform 120ms linear; }
.pbtn-label, .pbtn-status { transition: opacity 200ms, transform 320ms var(--a-spring, var(--spring, ease)); }
/* the label lays out its content like the button itself would (rows, columns, gaps) */
.pbtn-label { display: inherit; flex-direction: inherit; align-items: inherit; justify-content: inherit; gap: inherit; max-width: 100%; }
.pbtn-status { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px; opacity: 0; transform: translateY(8px); pointer-events: none; }
.pbtn.busy, .pbtn.done, .pbtn.error { border-radius: 999px; pointer-events: none; }
.pbtn.busy .pbtn-label, .pbtn.done .pbtn-label, .pbtn.error .pbtn-label { opacity: 0; transform: translateY(-8px); }
.pbtn.busy .pbtn-status, .pbtn.done .pbtn-status, .pbtn.error .pbtn-status { opacity: 1; transform: none; }
/* done: the full bar turns green, then the button comes back; error: red with a short shake */
.pbtn.done .pbtn-fill { transition: transform 250ms ease-out, background-color 250ms; background: color-mix(in srgb, var(--a-good, var(--done, #15803d)) 45%, transparent); }
.pbtn.error .pbtn-fill { transition: transform 250ms ease-out, background-color 250ms; background: color-mix(in srgb, var(--a-bad, var(--error, #c62828)) 40%, transparent); }
.pbtn.error { animation: pbtn-shake 350ms; }
.pbtn.idle .pbtn-fill { transition: transform 350ms ease-in; }
/* clearly slower than usual: the bar waits near the end and shimmers */
.pbtn.late .pbtn-fill { background-image: linear-gradient(90deg, transparent, color-mix(in srgb, currentColor 30%, transparent), transparent);
  background-size: 50% 100%; background-repeat: no-repeat; animation: pbtn-shimmer 1.2s linear infinite; }
@keyframes pbtn-shimmer { from { background-position: -50% 0; } to { background-position: 150% 0; } }
@keyframes pbtn-shake { 25% { translate: -4px 0; } 75% { translate: 4px 0; } }
@media (prefers-reduced-motion: reduce) {
  .pbtn, .pbtn-label, .pbtn-status { transition: opacity 150ms; }
  .pbtn.error, .pbtn.late .pbtn-fill { animation: none; }
}
</style>
