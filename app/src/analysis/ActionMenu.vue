<script setup lang="ts">
// ⋯ button with a small menu that grows out of the button (origin aware) and shrinks back into it.
// Opens downwards, or upwards when there is no room below. Esc or a click outside closes it.
import { nextTick, onBeforeUnmount, ref } from 'vue';

export interface MenuItem { label: string; danger?: boolean; disabled?: boolean; hint?: string; checked?: boolean }

// text: a box with this text opens the menu instead of the ⋯ button
const props = defineProps<{ items: MenuItem[]; label: string; text?: string }>();
const emit = defineEmits<{ select: [index: number] }>();

const open = ref(false);
const up = ref(false);
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
// highlight that glides from the previous entry to the one under the mouse / with focus
const pill = ref<{ top: number; height: number; danger: boolean } | null>(null);
const pillSnap = ref(true);

function mark(event: Event) {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!target || target.disabled) return;
  if (event.type === 'mouseover' && document.activeElement !== target) { target.focus(); return; }
  pillSnap.value = !pill.value;
  pill.value = { top: target.offsetTop, height: target.offsetHeight, danger: target.classList.contains('danger') };
}

function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) close(false);
}
function key(event: KeyboardEvent) {
  // Esc closes only the menu, not a window around it (capture phase runs before the window's listener)
  if (event.key === 'Escape') { event.stopPropagation(); close(true); }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const entries = [...(menu.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const at = entries.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? (at + 1) % entries.length : (at - 1 + entries.length) % entries.length;
    entries[next]?.focus();
  }
}

async function toggle() {
  if (open.value) { close(true); return; }
  // room below? otherwise open upwards, the origin follows
  const rect = button.value!.getBoundingClientRect();
  let bottom = window.innerHeight, top = 0;
  for (let el = root.value?.parentElement; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') { const box = el.getBoundingClientRect(); bottom = Math.min(bottom, box.bottom); top = Math.max(top, box.top); break; }
  }
  up.value = bottom - rect.bottom < 44 * props.items.length + 24 && rect.top - top > bottom - rect.bottom;
  pill.value = null;
  open.value = true;
  document.addEventListener('click', outside, true);
  document.addEventListener('keydown', key, true);
  await nextTick();
  menu.value?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
}

function close(focusButton: boolean) {
  if (!open.value) return;
  open.value = false;
  document.removeEventListener('click', outside, true);
  document.removeEventListener('keydown', key, true);
  if (focusButton) button.value?.focus();
}

function choose(index: number) {
  close(true);
  emit('select', index);
}

onBeforeUnmount(() => close(false));
</script>

<template>
  <div ref="root" class="a-menu-root">
    <button v-if="text" ref="button" type="button" class="a-menu-box" :aria-label="`${label}: ${text}`" aria-haspopup="menu" :aria-expanded="open" @click="toggle">{{ text }}</button>
    <button v-else ref="button" type="button" class="a-icon-button a-menu-button" v-tip="open ? undefined : label" :aria-label="label" aria-haspopup="menu" :aria-expanded="open" @click="toggle">⋯</button>
    <Transition name="a-menu">
      <div v-if="open" ref="menu" class="a-menu" :class="{ up }" role="menu" @mouseover="mark" @focusin="mark">
        <span v-if="pill" class="a-menu-pill" :class="{ danger: pill.danger, snap: pillSnap }" aria-hidden="true"
          :style="{ transform: `translateY(${pill.top}px)`, height: `${pill.height}px` }" />
        <button v-for="(item, index) in items" :key="item.label" type="button" :role="item.checked === undefined ? 'menuitem' : 'menuitemradio'"
          :aria-checked="item.checked" :class="{ danger: item.danger, 'with-hint': item.hint }" :disabled="item.disabled" @click="choose(index)">
          <span class="a-menu-label"><span v-if="item.checked !== undefined" class="a-menu-check" aria-hidden="true">{{ item.checked ? '✓' : '' }}</span>{{ item.label }}</span>
          <span v-if="item.hint" class="a-menu-hint">{{ item.hint }}</span>
        </button>
      </div>
    </Transition>
  </div>
</template>
