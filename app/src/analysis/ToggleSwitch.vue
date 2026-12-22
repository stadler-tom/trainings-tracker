<script setup lang="ts">
// On/off switch for the analysis pages (v-model boolean), with its label beside it.
// The knob glides with the spring curve of the segment pill and stretches on the way, like the pill does.
import { ref } from 'vue';

const on = defineModel<boolean>({ required: true });
defineProps<{ label: string }>();

// "moving" for the length of the glide: the knob is wider while it travels, then springs back to round
const moving = ref(false);
let timer = 0;
function toggle() {
  on.value = !on.value;
  moving.value = true;
  clearTimeout(timer);
  timer = window.setTimeout(() => { moving.value = false; }, 260);
}
</script>

<template>
  <button type="button" role="switch" class="a-switch" :aria-checked="on" @click="toggle">
    <span class="a-switch-track" :class="{ on, moving }" aria-hidden="true"><span class="a-switch-knob"></span></span>
    <span class="a-switch-label">{{ label }}</span>
  </button>
</template>

<style scoped>
.a-switch { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 4px; border: none; background: none;
  font: inherit; font-size: 14px; color: var(--a-text); cursor: pointer; border-radius: 10px; }
.a-switch:focus-visible { outline: 2px solid var(--a-chart); outline-offset: 2px; }
.a-switch-track { position: relative; width: 42px; height: 24px; border-radius: 12px; flex: none;
  background: color-mix(in srgb, var(--a-text) 18%, transparent); transition: background-color 240ms; }
.a-switch-track.on { background: var(--a-chart); }
.a-switch:hover .a-switch-track:not(.on) { background: color-mix(in srgb, var(--a-text) 26%, transparent); }
/* the knob: left edge and width spring separately, so it stretches in the direction of travel and then settles */
.a-switch-knob { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 9px; background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 25%); transition: left 420ms var(--a-spring), width 300ms var(--a-spring); }
.a-switch-track.on .a-switch-knob { left: 21px; }
.a-switch-track.moving .a-switch-knob { width: 24px; }
.a-switch-track.on.moving .a-switch-knob { left: 15px; }
.a-switch:active .a-switch-knob { width: 22px; }
.a-switch:active .a-switch-track.on .a-switch-knob { left: 17px; }
@media (prefers-reduced-motion: reduce) { .a-switch-knob { transition: none; } }
</style>
