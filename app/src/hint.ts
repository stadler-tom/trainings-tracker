// Long press on a control shows an explanation at the top of the screen (v-hint="'text'").
// A short tap keeps doing what it always did; the long press itself triggers nothing.
// The hint stays until the next tap anywhere, and that tap does nothing else either.

import { ref, type Directive } from 'vue';

export const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 10;           // px: moving further means scrolling, not pressing

/** The hint on screen, null when none. */
export const currentHint = ref<string | null>(null);

export function showHint(text: string) {
  currentHint.value = text;
}

export function hideHint() {
  currentHint.value = null;
}

/** Swallows the click that follows a long press, so the control does not react to it. */
function swallowNextClick() {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', swallow, { capture: true, once: true });
  // no click comes when the finger moved off the control: drop the trap soon after
  setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 600);
}

interface HintState {
  text: string;
  timer: number | null;
  x: number;
  y: number;
  cleanup: () => void;
}
const states = new WeakMap<HTMLElement, HintState>();

export const vHint: Directive<HTMLElement, string> = {
  mounted(el, binding) {
    const state: HintState = { text: binding.value, timer: null, x: 0, y: 0, cleanup: () => {} };
    const cancel = () => {
      if (state.timer !== null) clearTimeout(state.timer);
      state.timer = null;
    };
    const down = (event: PointerEvent) => {
      if (event.button > 0) return;
      cancel();
      state.x = event.clientX;
      state.y = event.clientY;
      state.timer = window.setTimeout(() => {
        state.timer = null;
        swallowNextClick();
        showHint(state.text);
      }, LONG_PRESS_MS);
    };
    const move = (event: PointerEvent) => {
      if (state.timer !== null && Math.hypot(event.clientX - state.x, event.clientY - state.y) > MOVE_TOLERANCE) cancel();
    };
    // iOS shows its own menu or a text selection on a long press: not on controls with a hint
    const noMenu = (event: Event) => event.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', cancel);
    el.addEventListener('contextmenu', noMenu);
    el.classList.add('has-hint');
    state.cleanup = () => {
      cancel();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', cancel);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('pointerleave', cancel);
      el.removeEventListener('contextmenu', noMenu);
    };
    states.set(el, state);
  },
  updated(el, binding) {
    const state = states.get(el);
    if (state) state.text = binding.value;
  },
  beforeUnmount(el) {
    states.get(el)?.cleanup();
    states.delete(el);
  },
};

declare module 'vue' {
  interface GlobalDirectives {
    vHint: typeof vHint;
  }
}
