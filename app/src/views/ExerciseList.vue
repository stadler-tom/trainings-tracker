<script setup lang="ts">
// List view of a training day: only the exercise names in their order, with the sets done so far.
// ⠿ moves an exercise (or a whole superset by its own ⠿); a tap on a name opens it in the card view.
import { computed, ref } from 'vue';
import type { DraftItem } from '../draft';
import { useRowDrag } from '../analysis/rowDrag';

const props = defineProps<{ items: DraftItem[]; blocks: { start: number; indexes: number[] }[] }>();
const emit = defineEmits<{ open: [index: number]; moveBlock: [index: number, direction: -1 | 1]; moveSingle: [index: number, direction: -1 | 1] }>();

const list = ref<HTMLElement | null>(null);
const blockKey = (start: number) => props.items[start].id;
const blockDrag = useRowDrag(list, () => props.blocks.map((b) => blockKey(b.start)), (index, direction) => emit('moveBlock', props.blocks[index].start, direction), 'block');
const itemDrag = useRowDrag(list, () => props.items.map((i) => i.id), (index, direction) => emit('moveSingle', index, direction), 'item');

const progress = computed(() => props.items.map((item) => {
  const done = item.reps.filter((r) => r.trim() !== '').length;
  return { done, total: item.reps.length, complete: item.reps.length > 0 && done === item.reps.length };
}));
</script>

<template>
  <ol ref="list" class="exercise-list">
    <li v-for="block in blocks" :key="blockKey(block.start)" :data-block="blockKey(block.start)" :class="{ superset: block.indexes.length > 1 }">
      <div v-if="block.indexes.length > 1" class="superset-head">
        <span class="grip" role="img" aria-label="Supersatz verschieben" @pointerdown="blockDrag.onPointerDown($event, blockKey(block.start))">⠿</span>
        <span>🔗 Supersatz</span>
      </div>
      <div v-for="index in block.indexes" :key="items[index].id" :data-item="items[index].id" class="row">
        <span class="grip" role="img" :aria-label="`${items[index].name} verschieben`" @pointerdown="itemDrag.onPointerDown($event, items[index].id)">⠿</span>
        <button class="open" @click="emit('open', index)">
          <span class="nr">{{ index + 1 }}</span>
          <span class="name">{{ items[index].name }}</span>
          <span class="state" :class="{ complete: progress[index].complete }">
            {{ progress[index].done }}/{{ progress[index].total }}<template v-if="progress[index].complete"> ✓</template>
          </span>
        </button>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.exercise-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.superset { display: flex; flex-direction: column; gap: 6px; padding-left: 8px; border-left: 3px solid var(--today); }
.superset-head { display: flex; align-items: center; gap: 4px; font-size: 0.85rem; color: var(--muted); }
.row { min-width: 0; display: flex; align-items: center; gap: 2px; background: var(--surface); border-radius: var(--radius); }
.grip { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; min-height: 52px; font-size: 1.3rem;
  color: var(--muted); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.superset-head .grip { min-height: 36px; }
.open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 14px 0 0; background: none; border: none;
  font: inherit; font-size: 1.05rem; color: var(--text); text-align: left; }
.nr { width: 20px; color: var(--muted); font-size: 0.9rem; }
.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.state { flex: none; font-size: 0.9rem; color: var(--muted); white-space: nowrap; }
.state.complete { color: var(--done); font-weight: 600; }
/* dragging: the grabbed row lifts, the others make room with a spring */
[data-block], [data-item] { transition: transform 340ms var(--spring); }
.dragging { transition: none; position: relative; z-index: 5; box-shadow: 0 8px 24px rgb(0 0 0 / 18%); }
.dragging.row, .dragging .row { background: var(--bg); }
</style>
