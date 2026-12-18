<script setup lang="ts">
// Search as an icon that unrolls into a field and takes the rest of the row; the icon slides aside to the
// left edge. Empty and left, it rolls back into the icon. Esc clears and closes.
import { nextTick, ref } from 'vue';

const text = defineModel<string>({ required: true });
// resetOnBlur: leaving the field always clears and rolls it back (used where the search drives a dropdown)
const props = defineProps<{ label: string; placeholder?: string; resetOnBlur?: boolean }>();
const emit = defineEmits<{ enter: []; navigate: [delta: number] }>();

const open = defineModel<boolean>('open', { default: false });
if (text.value !== '') open.value = true;
const input = ref<HTMLInputElement | null>(null);
defineExpose({ focus: () => input.value?.focus() });

async function expand() {
  open.value = true;
  await nextTick();
  input.value?.focus();
}
function blur() {
  // the model value updates only after the parent re-renders, so decide on what we set, not on text.value
  if (props.resetOnBlur) { text.value = ''; open.value = false; return; }
  if (!text.value.trim()) open.value = false;
}
function key(event: KeyboardEvent) {
  if (event.key === 'Enter') { event.preventDefault(); emit('enter'); }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); emit('navigate', event.key === 'ArrowDown' ? 1 : -1); }
  if (event.key === 'Escape' && (text.value || open.value)) {
    event.stopPropagation();   // only the search, not the window around it
    text.value = '';
    open.value = false;
    input.value?.blur();
  }
}
function clear() {
  text.value = '';
  input.value?.focus();
}
</script>

<template>
  <div class="a-search" :class="{ open }" @click="!open && expand()">
    <button v-if="!open" type="button" class="a-search-icon" :aria-label="label" :title="label" @click.stop="expand">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
    </button>
    <svg v-else class="a-search-icon static" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
    <input
      ref="input"
      v-model="text"
      class="a-search-input"
      :tabindex="open ? 0 : -1"
      :style="{ visibility: open ? 'visible' : 'hidden' }"
      :aria-label="label"
      :placeholder="placeholder"
      @blur="blur"
      @keydown="key"
    />
    <button v-if="open && text" type="button" class="a-search-clear" aria-label="Suche leeren" @mousedown.prevent @click="clear">✕</button>
  </div>
</template>
