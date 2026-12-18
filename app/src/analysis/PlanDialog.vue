<script setup lang="ts">
// Frame for the large plan windows: dimmed background, title, scrollable body, footer.
// Esc closes only through the close request of the window (which may want a confirmation first).
import { onBeforeUnmount, onMounted, ref } from 'vue';

// origin: centre of the button that opened the window, in viewport pixels; the window grows out of it
const props = defineProps<{ title: string; wide?: boolean; origin?: { x: number; y: number } }>();
const emit = defineEmits<{ close: [] }>();

const box = ref<HTMLElement | null>(null);
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
}
onMounted(() => {
  document.addEventListener('keydown', key);
  document.body.style.overflow = 'hidden';
  // offsets are not changed by the running scale, so the origin lands exactly on the button
  const el = box.value;
  if (el && props.origin) {
    const backdrop = el.parentElement!;
    el.style.transformOrigin = `${props.origin.x - el.offsetLeft}px ${props.origin.y - el.offsetTop + backdrop.scrollTop}px`;
  }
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
