<script setup lang="ts">
// Small centred quote when a training day starts: the text is typed in from left to right, then the author
// fades in below on the right. A tap anywhere closes it.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { Quote } from '../quotes';

const props = defineProps<{ quote: Quote }>();
const emit = defineEmits<{ close: [] }>();

const MS_PER_CHAR = 45;
const shown = ref(0);
const authorVisible = ref(false);
let timer: number | undefined;

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shown.value = props.quote.text.length;
    authorVisible.value = true;
    return;
  }
  timer = window.setInterval(() => {
    shown.value++;
    if (shown.value >= props.quote.text.length) {
      window.clearInterval(timer);
      authorVisible.value = true;   // the CSS transition delay gives the short pause before the author
    }
  }, MS_PER_CHAR);
});
onBeforeUnmount(() => window.clearInterval(timer));
</script>

<template>
  <div class="quote-backdrop" role="dialog" aria-modal="true" :aria-label="`${quote.text} – ${quote.author}`" @click="emit('close')">
    <figure class="quote-card" aria-hidden="true">
      <!-- the rest of the text is already there but invisible, so the box keeps its size while typing -->
      <blockquote><span>{{ quote.text.slice(0, shown) }}</span><span class="rest">{{ quote.text.slice(shown) }}</span></blockquote>
      <figcaption :class="{ visible: authorVisible }">– {{ quote.author }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.quote-backdrop { position: fixed; inset: 0; z-index: 26; display: flex; align-items: center; justify-content: center; padding: 24px;
  background: rgb(0 0 0 / 35%); animation: quote-fade 200ms ease-out; }
.quote-card { margin: 0; width: 100%; max-width: 340px; padding: 22px 24px 18px; border-radius: 16px; background: var(--bg);
  box-shadow: 0 12px 32px rgb(0 0 0 / 25%); }
blockquote { margin: 0; font-size: 22px; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
.rest { visibility: hidden; }
figcaption { margin-top: 12px; text-align: right; font-size: 16px; color: var(--muted, #6b7280); opacity: 0; transition: opacity 500ms ease 350ms; }
figcaption.visible { opacity: 1; }
@keyframes quote-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .quote-backdrop { animation: none; } figcaption { transition: none; } }
</style>
