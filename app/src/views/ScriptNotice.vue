<script setup lang="ts">
// Shown at the top when the app starts and the sheet's script is too old for essential functions
// (below MIN_API_VERSION). Closes with ✕ and comes back at the next start until the script is updated.
import { MIN_API_VERSION, UPDATE_GUIDE_URL } from '../api';

defineProps<{ version: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <div class="notice" role="alert">
    <div>
      <strong>Script im Sheet veraltet</strong>
      <p>Dein Sheet läuft mit Script {{ version || 'unbekannt' }}, die App braucht mindestens {{ MIN_API_VERSION }}. Manches funktioniert erst nach dem Update.</p>
      <a :href="UPDATE_GUIDE_URL" target="_blank" rel="noopener">Anleitung zum Aktualisieren</a>
    </div>
    <button class="close" aria-label="Hinweis schließen" @click="emit('close')">✕</button>
  </div>
</template>

<style scoped>
/* glass like the hint bar, with a red rim: the app stays usable below */
.notice {
  position: fixed;
  z-index: 80;
  top: calc(env(safe-area-inset-top) + 8px);
  left: 12px;
  right: 12px;
  max-width: 536px;
  margin: 0 auto;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 12px 14px 16px;
  border-radius: var(--radius);
  font-size: 0.95rem;
  line-height: 1.45;
  color: var(--text);
  background: color-mix(in srgb, var(--bg) 75%, transparent);
  -webkit-backdrop-filter: blur(12px) saturate(160%);
  backdrop-filter: blur(12px) saturate(160%);
  border: 1px solid color-mix(in srgb, #dc2626 55%, transparent);
  border-left-width: 5px;
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.2);
  animation: notice-in 320ms cubic-bezier(0.2, 0.9, 0.3, 1.15);
}
strong { color: #dc2626; }
p { margin: 4px 0 6px; }
.close { flex-shrink: 0; min-width: 40px; min-height: 40px; border: 0; border-radius: 10px; background: transparent; color: var(--muted); font-size: 1.1rem; }
@keyframes notice-in { from { opacity: 0; transform: translateY(-16px); } }
@media (prefers-reduced-motion: reduce) { .notice { animation: none; } }
</style>
