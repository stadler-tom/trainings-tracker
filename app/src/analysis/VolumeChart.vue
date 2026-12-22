<script setup lang="ts">
// Volume per session (kg × reps) of one exercise in a time range, deload included, the newest one highlighted.
// Used by the exercise page and, per exercise of a chosen day, by the overview.
import { computed, ref } from 'vue';
import { formatIsoDate } from '../format';
import { sessionText, type ExerciseStats } from './analysis';

const props = defineProps<{ stats: ExerciseStats; from: string; height?: number }>();

const bars = computed(() => {
  const list = props.stats.sessions.filter((x) => x.date >= props.from);
  if (!list.length) return null;
  const max = Math.max(...list.map((x) => x.volume), 1);
  return list.map((x, i) => ({
    height: `${((100 * x.volume) / max).toFixed(1)}%`,
    // share of the drop sets, drawn lighter on top of the bar
    dropShare: `${((100 * x.drops.reduce((sum, d) => sum + d.kg * d.reps, 0)) / Math.max(x.volume, 1)).toFixed(1)}%`,
    last: i === list.length - 1,
    date: x.date,
    // lines of the hover box, like the points of the e1RM chart
    info: [`Volumen ${Math.round(x.volume).toLocaleString('de-DE')} kg`, sessionText(x),
      ...(x.drops.length ? [`davon Drop ${Math.round(x.drops.reduce((sum, d) => sum + d.kg * d.reps, 0)).toLocaleString('de-DE')} kg`] : []), ...(x.deload ? ['Deload'] : []),
      ...(x.limited !== null ? [x.limited ? `eingeschränkt: ${x.limited}` : 'eingeschränkt'] : [])],
  }));
});

// hover box: follows the mouse and may overlap the bars (left of the mouse near the right edge)
const barsBox = ref<HTMLElement | null>(null);
const hoveredBar = ref<{ index: number; style: Record<string, string> } | null>(null);
function onBarMove(index: number, event: MouseEvent) {
  const box = barsBox.value!.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const top = `${Math.max(y - 14, 0)}px`;
  hoveredBar.value = {
    index,
    style: x > box.width - 200
      // left: auto, or the stylesheet's left: 0 stretches the box from the left edge to here
      ? { left: 'auto', right: `${box.width - x + 14}px`, top, transform: 'translateY(-100%)' }
      : { left: `${x + 14}px`, top, transform: 'translateY(-100%)' },
  };
}
</script>

<template>
  <div v-if="bars?.some((b) => b.dropShare !== '0.0%')" class="a-legend">
    <span><span class="a-dot" style="width: 10px; height: 10px; border-radius: 2px; background: color-mix(in srgb, var(--a-chart) 35%, var(--a-surface))"></span>Anteil Drop-Sätze</span>
  </div>
  <div v-if="bars" ref="barsBox" style="position: relative" @mouseleave="hoveredBar = null">
    <div role="img" :aria-label="`Säulenchart Volumen je Einheit, ${stats.exercise.name}`"
      :style="{ height: `${height ?? 180}px`, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: bars.length > 20 ? '2px' : '2%', borderBottom: '1px solid var(--a-line)' }">
      <div v-for="(b, i) in bars" :key="i" class="a-bar-col" @mousemove="onBarMove(i, $event)"
        :style="{ flex: '1 1 0', maxWidth: '25%', height: b.height, background: b.last ? 'var(--a-chart)' : 'var(--a-neutral)', borderRadius: '3px 3px 0 0',
          outline: hoveredBar?.index === i ? '2px solid var(--a-text)' : 'none', outlineOffset: '1px' }">
        <div v-if="b.dropShare !== '0.0%'" class="a-bar-drop"
          :style="{ height: b.dropShare, background: 'color-mix(in srgb, var(--a-chart) 35%, var(--a-surface))', borderRadius: '3px 3px 0 0' }"></div>
      </div>
    </div>
    <div v-if="hoveredBar" class="a-chart-info" :style="hoveredBar.style" role="status">
      <strong>{{ formatIsoDate(bars[hoveredBar.index].date) }}</strong>
      <div v-for="line in bars[hoveredBar.index].info" :key="line">{{ line }}</div>
    </div>
  </div>
  <p v-else class="a-note">Keine Einheit in diesem Zeitraum.</p>
</template>
