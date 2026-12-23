<script setup lang="ts">
// Asked once per device after the first connection: one weight for all sets or one weight per set.
import { ref } from 'vue';
import ProgressButton from '../ProgressButton.vue';
import { withProgress, type ProgressState } from '../progress';
import { errorMessage, updateSettings, type State } from '../api';
import type { Settings } from '../storage';

const props = defineProps<{ settings: Settings; perSetWeight: boolean }>();
const emit = defineEmits<{ done: []; stateUpdated: [state: State] }>();

const perSet = ref(props.perSetWeight);
const saving = ref(false);
const saveState = ref<ProgressState>('idle');
const message = ref('');

async function apply() {
  if (perSet.value === props.perSetWeight) {   // nothing changed: no need to write to the sheet
    emit('done');
    return;
  }
  saving.value = true;
  message.value = '';
  try {
    const result = await withProgress(saveState, () => updateSettings(props.settings, { perSetWeight: perSet.value ? 'ja' : 'nein' }));
    emit('stateUpdated', result.state);
    emit('done');
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="backdrop" role="dialog" aria-modal="true" aria-labelledby="progression-title">
    <section class="card dialog">
      <h2 id="progression-title">Wie willst du steigern?</h2>
      <p class="muted">Gilt für alle Übungen. Später änderbar unter Einstellungen → Globale Einstellungen.</p>

      <button class="option" :class="{ selected: !perSet }" :aria-pressed="!perSet" @click="perSet = false">
        <span class="title">Doppelte Progression <span class="tag">Standard</span></span>
        <span class="text">Ein Gewicht für alle Sätze. Erreicht dein bester Satz das Wdh-Maximum und kein Satz liegt unter dem Minimum, geht das Gewicht hoch. Einfach und übersichtlich.</span>
        <span class="example"><span>Letztes Mal</span><span>60 kg × 12 / 10 / 9 (Ziel 8–12)</span><span>Heute</span><strong>62,5 kg für alle Sätze</strong></span>
      </button>

      <button class="option" :class="{ selected: perSet }" :aria-pressed="perSet" @click="perSet = true">
        <span class="title">Dynamische doppelte Progression</span>
        <span class="text">Gewicht pro Satz: Jeder Satz hat sein eigenes Gewicht und steigert sich für sich. Nur der Satz, der das Wdh-Maximum schafft, wird schwerer. Holt mehr aus jedem Satz, braucht etwas mehr Umbauen.</span>
        <span class="example"><span>Letztes Mal</span><span>60 kg × 12 / 10 / 9 (Ziel 8–12)</span><span>Heute</span><strong>S1 62,5 · S2 60 · S3 60 kg</strong></span>
      </button>

      <p v-if="message" class="message error" role="alert">{{ message }}</p>
      <ProgressButton class="primary big" :state="saveState" action="updateSettings" busy-text="Speichert …" done-text="✓ Gespeichert" error-text="Nicht gespeichert"
        @click="apply">Übernehmen</ProgressButton>
    </section>
  </div>
</template>

<style scoped>
.backdrop { animation: backdrop-in 220ms ease-out; }
.dialog { animation: pop-in 480ms var(--spring); }
@media (prefers-reduced-motion: reduce) { .dialog { animation: fade-in-only 200ms; } }
.backdrop { position: fixed; inset: 0; z-index: 25; background: rgb(0 0 0 / 50%); display: flex; align-items: center; justify-content: center;
  padding: calc(env(safe-area-inset-top) + 12px) 12px calc(env(safe-area-inset-bottom) + 12px); overflow-y: auto; }
.dialog { width: 100%; max-width: 480px; max-height: 100%; overflow-y: auto; background: var(--bg); }
h2 { margin: 0; }
p { margin: 0; }
.option { display: flex; flex-direction: column; align-items: stretch; gap: 6px; text-align: left; padding: 12px; font: inherit; color: var(--text);
  background: var(--bg); border: 1.5px solid var(--surface); border-radius: var(--radius); }
.option.selected { border: 2px solid var(--accent); background: color-mix(in srgb, var(--accent) 8%, var(--bg)); }
.title { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 600; }
.tag { font-size: 0.75rem; font-weight: 400; padding: 2px 8px; border-radius: 999px; background: var(--surface); color: var(--muted); white-space: nowrap; }
.text { font-size: 0.9rem; color: var(--muted); line-height: 1.45; }
.example { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; font-size: 0.8rem; padding: 8px; border-radius: 8px; background: var(--surface); }
.example > span:nth-child(odd) { color: var(--muted); }
</style>
