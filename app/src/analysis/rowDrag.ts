// Drag and drop for the exercise rows in the day window: a row can be grabbed anywhere except on its buttons
// and inputs; it follows the pointer after 5 px, the other rows make room with a spring, and on release it
// springs into its slot. Moving goes step by step through move(index, ±1), so superset blocks stay together
// exactly as with "Nach oben" / "Nach unten" in the ⋯ menu.
import { nextTick, onBeforeUnmount, type Ref } from 'vue';

const THRESHOLD = 5;

export function useRowDrag(container: Ref<HTMLElement | null>, ids: () => string[], move: (index: number, direction: -1 | 1) => void) {
  let id = '';
  let startY = 0;
  let originTop = 0;
  let dragging = false;
  let stepping = false;
  let lastY = 0;
  let row: HTMLElement | null = null;

  const rowOf = (rowId: string) => container.value?.querySelector<HTMLElement>(`[data-row="${CSS.escape(rowId)}"]`) ?? null;
  const rows = () => [...(container.value?.querySelectorAll<HTMLElement>('[data-row]') ?? [])];

  function follow() {
    if (!row) return;
    row.style.transform = `translateY(${lastY - startY - (row.offsetTop - originTop)}px) scale(1.02)`;
  }

  /** One step up or down; the other rows glide from their old place (FLIP). */
  async function step(direction: -1 | 1) {
    stepping = true;
    const before = new Map(rows().map((el) => [el.dataset.row!, el.offsetTop]));
    move(ids().indexOf(id), direction);
    await nextTick();
    for (const el of rows()) {
      if (el.dataset.row === id) continue;
      const delta = (before.get(el.dataset.row!) ?? el.offsetTop) - el.offsetTop;
      if (!delta) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${delta}px)`;
      void el.offsetHeight;                       // apply the start position before the transition
      el.style.transition = '';
      el.style.transform = '';
    }
    row = rowOf(id);
    follow();
    stepping = false;
  }

  function onMove(event: PointerEvent) {
    lastY = event.clientY;
    if (!dragging) {
      if (Math.abs(lastY - startY) < THRESHOLD) return;
      dragging = true;
      row?.classList.add('dragging');
    }
    follow();
    if (stepping || !row) return;
    // the dragged row's middle passes the middle of a neighbour: swap with it
    const list = ids();
    const index = list.indexOf(id);
    const middle = originTop + (lastY - startY) + row.offsetHeight / 2;
    const next = index < list.length - 1 ? rowOf(list[index + 1]) : null;
    const prev = index > 0 ? rowOf(list[index - 1]) : null;
    if (next && middle > next.offsetTop + next.offsetHeight / 2) step(1);
    else if (prev && middle < prev.offsetTop + prev.offsetHeight / 2) step(-1);
  }

  function onUp() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    document.body.style.removeProperty('user-select');
    if (row) {
      row.classList.remove('dragging');
      row.style.transform = '';                   // springs into its slot (transition from the CSS)
    }
    dragging = false;
    row = null;
  }

  function onPointerDown(event: PointerEvent, rowId: string) {
    if (event.button !== 0 || (event.target as Element).closest('button, input, select, textarea, a')) return;
    id = rowId;
    row = event.currentTarget as HTMLElement;
    startY = lastY = event.clientY;
    originTop = row.offsetTop;
    document.body.style.setProperty('user-select', 'none');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  onBeforeUnmount(onUp);
  return { onPointerDown };
}
