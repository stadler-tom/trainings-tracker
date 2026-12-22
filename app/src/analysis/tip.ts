import type { Directive } from 'vue';

/**
 * v-tip="'text'": glass tooltip in place of the browser's title box.
 * One shared box, shown below the element after a short pause (above it when there is no room),
 * on hover and on keyboard focus; hidden on leave, blur, click and scroll.
 */

const DELAY = 300;
let box: HTMLDivElement | null = null;
let timer = 0;
let current: HTMLElement | null = null;

type TipElement = HTMLElement & { _tip?: string; _tipOff?: () => void };

function hide() {
  clearTimeout(timer);
  current = null;
  box?.classList.remove('show');
}

function place(el: TipElement) {
  const root = el.closest('.a-root') ?? document.body;
  if (!box) {
    box = document.createElement('div');
    box.className = 'a-tip';
    box.setAttribute('role', 'tooltip');
    box.id = 'a-tip';
  }
  if (box.parentElement !== root) root.appendChild(box);
  box.textContent = el._tip ?? '';
  box.classList.remove('show', 'up');
  box.style.left = '0px';
  box.style.top = '0px';
  const r = el.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const up = r.bottom + 8 + b.height > window.innerHeight - 8;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - b.width / 2), window.innerWidth - b.width - 8);
  box.style.left = `${left}px`;
  box.style.top = `${up ? r.top - 8 - b.height : r.bottom + 8}px`;
  box.classList.toggle('up', up);
  // the box starts from the element: origin at its horizontal centre
  box.style.transformOrigin = `${r.left + r.width / 2 - left}px ${up ? '100%' : '0'}`;
  requestAnimationFrame(() => box?.classList.add('show'));
}

function show(el: TipElement) {
  if (!el._tip) return;
  clearTimeout(timer);
  current = el;
  timer = window.setTimeout(() => current === el && el.isConnected && place(el), DELAY);
}

/** Card headings cut off with "…" show their full text in the same box on hover. */
const HEADINGS = '.a-main :is(.a-card, .a-tile) :is(h2, .a-card-title), .a-main .a-tile > .a-label:first-child';

export function installHeadingTips() {
  document.addEventListener('mouseover', (event) => {
    const el = (event.target as Element | null)?.closest?.(HEADINGS) as TipElement | null;
    if (!el || current === el) return;
    if (el.scrollWidth <= el.clientWidth) return;
    el._tip = el.textContent?.trim() ?? '';
    show(el);
    el.addEventListener('mouseleave', () => { if (current === el) hide(); }, { once: true });
  });
}

export const vTip: Directive<TipElement, string | undefined> = {
  mounted(el, { value }) {
    el._tip = value;
    const enter = () => show(el);
    const leave = () => { if (current === el) hide(); };
    el.addEventListener('mouseenter', enter);
    el.addEventListener('focusin', enter);
    el.addEventListener('mouseleave', leave);
    el.addEventListener('focusout', leave);
    el.addEventListener('pointerdown', leave);
    window.addEventListener('scroll', leave, true);
    el._tipOff = () => {
      el.removeEventListener('mouseenter', enter);
      el.removeEventListener('focusin', enter);
      el.removeEventListener('mouseleave', leave);
      el.removeEventListener('focusout', leave);
      el.removeEventListener('pointerdown', leave);
      window.removeEventListener('scroll', leave, true);
    };
  },
  updated(el, { value }) {
    el._tip = value;
    if (current === el && box?.classList.contains('show')) box.textContent = value ?? '';
  },
  beforeUnmount(el) {
    if (current === el) hide();
    el._tipOff?.();
  },
};
