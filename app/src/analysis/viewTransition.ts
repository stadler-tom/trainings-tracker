// Soft page changes with the browser's View Transitions (Chrome, Edge, Safari 18); elsewhere, or with reduced
// motion, the change happens at once. An element can be named so it moves to its place on the new page.
import { nextTick } from 'vue';

type WithTransitions = Document & { startViewTransition?: (update: () => Promise<void>) => unknown };

export function withViewTransition(update: () => void, shared?: { element: Element | null; name: string }): void {
  const doc = document as WithTransitions;
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }
  const el = shared?.element as HTMLElement | null | undefined;
  if (el && shared) el.style.setProperty('view-transition-name', shared.name);   // old page: this element …
  doc.startViewTransition(async () => {
    if (el) el.style.removeProperty('view-transition-name');
    update();
    await nextTick();                                                                // … becomes the named one on the new page
  });
}
