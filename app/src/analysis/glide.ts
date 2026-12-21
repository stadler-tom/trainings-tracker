// v-glide on a segment group: the highlight pill glides to the pressed button (analysis and phone app).
// The front edge leaves first and the back edge catches up, so the pill stretches briefly.
import type { Directive } from 'vue';

// the phone app has no --a-spring: it falls back to its own --spring (same curve)
const FRONT = '300ms var(--a-spring, var(--spring))';
const BACK = '440ms var(--a-spring, var(--spring)) 50ms';

interface GlideState { pill: HTMLElement; observer: MutationObserver; resize: ResizeObserver; left: number | null; glidingUntil: number }
const GLIDE_MS = 600;
const states = new WeakMap<HTMLElement, GlideState>();

// mode 'keep': only follow a size change (e.g. the bold pressed button gets wider), keep a running glide
function place(el: HTMLElement, state: GlideState, animate: boolean | 'keep') {
  const button = el.querySelector<HTMLElement>('button[aria-pressed="true"]');
  const pill = state.pill;
  if (!button) { pill.style.opacity = '0'; state.left = null; return; }
  const left = button.offsetLeft;
  const right = el.clientWidth - left - button.offsetWidth;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animate === 'keep') {
    // a size change during a glide keeps it running, any other one just snaps
    if (performance.now() > state.glidingUntil) pill.style.transition = 'none';
  } else if (!animate || still || state.left === null || left === state.left) {
    pill.style.transition = 'none';
  } else {
    // moving right: the right edge is the front; moving left: the left edge is
    pill.style.transition = left > state.left ? `right ${FRONT}, left ${BACK}` : `left ${FRONT}, right ${BACK}`;
    state.glidingUntil = performance.now() + GLIDE_MS;
  }
  pill.style.opacity = '1';
  pill.style.left = `${left}px`;
  pill.style.right = `${right}px`;
  pill.style.top = `${button.offsetTop}px`;
  pill.style.height = `${button.offsetHeight}px`;
  state.left = left;
}

export const vGlide: Directive<HTMLElement> = {
  mounted(el) {
    const pill = document.createElement('span');
    pill.className = 'a-pill';
    pill.setAttribute('aria-hidden', 'true');
    el.classList.add('a-glide');
    el.prepend(pill);
    const state: GlideState = {
      pill,
      left: null,
      glidingUntil: 0,
      observer: new MutationObserver(() => place(el, state, true)),
      resize: new ResizeObserver(() => place(el, state, 'keep')),
    };
    state.observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'], childList: true });
    state.resize.observe(el);
    states.set(el, state);
    place(el, state, false);
  },
  unmounted(el) {
    const state = states.get(el);
    state?.observer.disconnect();
    state?.resize.disconnect();
    states.delete(el);
  },
};
