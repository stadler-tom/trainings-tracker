// v-count="text": shows a value like "112,5 kg" or "+19,0 kg" and lets its first number roll up to the new
// value (from 0 the first time, then from the value before). Prefix, suffix and German number format stay.
// The directive owns the element's text, so the element is left empty in the template.
import type { Directive } from 'vue';

const DURATION = 700;
const NUMBER = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/;   // German format: 1.234,5 or 112,5 or 85

interface State { value: number | null; frame: number }
const states = new WeakMap<HTMLElement, State>();

export function parseNumber(text: string) {
  const match = NUMBER.exec(text);
  if (!match) return null;
  const raw = match[0];
  const decimals = raw.includes(',') ? raw.split(',')[1].length : 0;
  return {
    before: text.slice(0, match.index), after: text.slice(match.index + raw.length),
    value: Number(raw.replace(/\./g, '').replace(',', '.')), decimals, grouping: raw.includes('.'),
  };
}

function show(el: HTMLElement, text: string) {
  const state = states.get(el) ?? { value: null, frame: 0 };
  states.set(el, state);
  cancelAnimationFrame(state.frame);
  const parts = parseNumber(text);
  const from = state.value ?? 0;
  if (!parts || parts.value === from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = text;
    state.value = parts?.value ?? null;
    return;
  }
  state.value = parts.value;
  const format = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: parts.decimals, maximumFractionDigits: parts.decimals, useGrouping: parts.grouping });
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / DURATION);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = t < 1 ? parts.before + format(from + (parts.value - from) * eased) + parts.after : text;
    if (t < 1) state.frame = requestAnimationFrame(tick);
  };
  state.frame = requestAnimationFrame(tick);
}

export const vCount: Directive<HTMLElement, string> = {
  mounted: (el, binding) => show(el, String(binding.value ?? '')),
  updated: (el, binding) => { if (binding.value !== binding.oldValue) show(el, String(binding.value ?? '')); },
  beforeUnmount: (el) => cancelAnimationFrame(states.get(el)?.frame ?? 0),
};
