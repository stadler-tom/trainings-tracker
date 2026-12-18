<script setup lang="ts">
// Frame for the large plan windows: dimmed background, title, scrollable body, footer.
// Esc closes only through the close request of the window (which may want a confirmation first).
import { onBeforeUnmount, onMounted, ref } from 'vue';

defineProps<{ title: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();

const box = ref<HTMLElement | null>(null);
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
}
onMounted(() => {
  document.addEventListener('keydown', key);
  document.body.style.overflow = 'hidden';
  box.value?.querySelector<HTMLElement>('input, select, button')?.focus();
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', key);
  document.body.style.overflow = '';
});
</script>

<template>
  <div class="a-dialog-backdrop" @mousedown.self="emit('close')">
    <section ref="box" class="a-dialog" :class="{ wide }" role="dialog" aria-modal="true" :aria-label="title">
      <header class="a-dialog-head">
        <h2>{{ title }}</h2>
        <slot name="head" />
      </header>
      <div class="a-dialog-body"><slot /></div>
      <footer v-if="$slots.foot" class="a-dialog-foot"><slot name="foot" /></footer>
    </section>
  </div>
</template>
