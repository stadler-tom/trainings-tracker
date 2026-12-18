<script setup lang="ts">
// Line chart over time with optional marks (records, tests, single weighings). Plain SVG, no library.
// The drawing uses the real width of its box, so it fills wide screens without growing taller.
// Hovering shows the day nearest to the mouse with a guide line and an info box (info lines of its points).
// Lines are drawn as monotone curves: smooth, but never above or below the real values between two points.
// Lines with a name (and the marks with markToggle) get a button to show or hide them.
// New data draws the lines from left to right; the guide line and the info box glide to the hovered day.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { formatIsoDate } from '../format';

export interface ChartPoint { date: string; value: number; info?: string[] }   // info: lines of the hover box
export interface ChartMark extends ChartPoint { shape: 'circle' | 'square' | 'ring'; color: string; size?: number }

const props = defineProps<{
  lines: { points: ChartPoint[]; color: string; dots?: boolean; width?: number; opacity?: number; name?: string }[];
  marks?: ChartMark[];
  markToggle?: string;             // name of the button that shows or hides the marks
  label: string;                   // accessible description
  from: string;                    // x axis from this day …
  to: string;                      // … to this day
  digits?: number;                 // decimals of the y labels; default: 1 for small ranges
}>();

const H = 280, X0 = 64, Y0 = 16, Y1 = 248;
const box = ref<HTMLElement | null>(null);
const width = ref(900);
let observer: ResizeObserver | null = null;
onMounted(() => {
  if (!box.value) return;
  width.value = Math.max(320, Math.round(box.value.clientWidth));
  observer = new ResizeObserver(([entry]) => { width.value = Math.max(320, Math.round(entry.contentRect.width)); });
  observer.observe(box.value);
});
onBeforeUnmount(() => observer?.disconnect());

const day = (iso: string) => Date.parse(iso) / 86_400_000;

// shown or hidden by the buttons; the y axis keeps its range so the picture does not jump
const hidden = ref(new Set<string>());
function toggle(name: string) {
  const next = new Set(hidden.value);
  if (next.has(name)) next.delete(name); else next.add(name);
  hidden.value = next;
}
const toggles = computed(() => [
  ...props.lines.filter((l) => l.name).map((l) => ({ name: l.name!, color: l.color, mark: false, opacity: l.opacity ?? 1, height: Math.max(2, Math.round((l.width ?? 2.5) * 1.2)) })),
  ...(props.markToggle && props.marks?.length ? [{ name: props.markToggle, color: props.marks[0].color, mark: true, opacity: 1, height: 9 }] : []),
]);
const isShown = (name?: string) => !name || !hidden.value.has(name);

/** Monotone cubic curve (Fritsch–Carlson) through the points, as SVG path. */
function curve(xy: [number, number][]): string {
  if (!xy.length) return '';
  const f = (n: number) => n.toFixed(1);
  if (xy.length < 3) return 'M' + xy.map(([px, py]) => `${f(px)},${f(py)}`).join(' L');
  const n = xy.length;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = xy[i + 1][0] - xy[i][0];
    slope.push(dx === 0 ? 0 : (xy[i + 1][1] - xy[i][1]) / dx);
  }
  const tangent = xy.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2]
    : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { tangent[i] = 0; tangent[i + 1] = 0; continue; }
    const a = tangent[i] / slope[i], b = tangent[i + 1] / slope[i], sum = a * a + b * b;
    if (sum > 9) { const t = 3 / Math.sqrt(sum); tangent[i] = t * a * slope[i]; tangent[i + 1] = t * b * slope[i]; }
  }
  let d = `M${f(xy[0][0])},${f(xy[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (xy[i + 1][0] - xy[i][0]) / 3;
    d += ` C${f(xy[i][0] + h)},${f(xy[i][1] + tangent[i] * h)} ${f(xy[i + 1][0] - h)},${f(xy[i + 1][1] - tangent[i + 1] * h)} ${f(xy[i + 1][0])},${f(xy[i + 1][1])}`;
  }
  return d;
}

const shownMarks = computed(() => (isShown(props.markToggle) ? props.marks ?? [] : []));

const chart = computed(() => {
  const X1 = width.value - 16;
  const all = [...props.lines.flatMap((l) => l.points), ...(props.marks ?? [])];
  if (!all.length) return null;
  let start = day(props.from);
  let end = day(props.to);
  const single = end <= start;                  // one day only: the point sits in the middle
  if (single) { start -= 1; end = start + 2; }
  const values = all.map((p) => p.value);
  let lo = Math.min(...values), hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.08, 0.5);
  lo -= pad; hi += pad;
  const x = (iso: string) => X0 + ((day(iso) - start) / (end - start)) * (X1 - X0);
  const y = (v: number) => Y1 - ((v - lo) / (hi - lo)) * (Y1 - Y0);
  const digits = props.digits ?? (hi - lo < 8 ? 1 : 0);   // small ranges need a decimal, or labels repeat
  const ticks = [0, 1, 2, 3].map((k) => {
    const v = lo + ((hi - lo) * k) / 3;
    return { y: y(v), label: v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }) };
  });
  const fmt = (n: number) => formatIsoDate(new Date(n * 86_400_000).toISOString().slice(0, 10));
  return {
    X1,
    ticks,
    lines: props.lines.filter((l) => isShown(l.name)).map((l) => ({
      color: l.color,
      width: l.width ?? 2.5,
      opacity: l.opacity ?? 1,
      path: curve(l.points.map((p): [number, number] => [x(p.date), y(p.value)])),
      dots: l.dots ? l.points.map((p) => ({ cx: x(p.date), cy: y(p.value) })) : [],
    })),
    marks: shownMarks.value.map((m) => ({ ...m, cx: x(m.date), cy: y(m.value), r: m.size ?? 5 })),
    // hover targets: one per day, with every shown point and mark of that day
    days: hoverDays(props.lines.filter((l) => isShown(l.name)).flatMap((l) => l.points.map((p) => ({ ...p, color: l.color })))
      .concat(shownMarks.value.map((m) => ({ ...m }))), x, y, digits),
    xLabels: single ? ['', fmt((start + end) / 2), ''] : [fmt(start), fmt((start + end) / 2), fmt(end)],
  };
});

interface HoverDay { cx: number; date: string; dots: { cy: number; color: string }[]; lines: string[] }

function hoverDays(points: (ChartPoint & { color: string })[], x: (iso: string) => number, y: (v: number) => number, digits: number): HoverDay[] {
  const byDate = new Map<string, HoverDay>();
  for (const p of points) {
    const entry = byDate.get(p.date) ?? { cx: x(p.date), date: p.date, dots: [], lines: [] };
    entry.dots.push({ cy: y(p.value), color: p.color });
    const lines = p.info ?? [p.value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 1) })];
    for (const line of lines) if (!entry.lines.includes(line)) entry.lines.push(line);
    byDate.set(p.date, entry);
  }
  return [...byDate.values()].sort((a, b) => a.cx - b.cx);
}

// a new set of points (other exercise, other range) draws the lines again; resizing or hiding a line does not
const drawKey = ref(0);
watch(() => props.lines.map((l) => `${l.points.length}:${l.points[0]?.date}:${l.points[l.points.length - 1]?.date}`).join('|'), () => { drawKey.value++; });

// the day nearest to the mouse, or null while the mouse is outside the chart; the last one stays for the glide
const hovered = ref<HoverDay | null>(null);
const shown = ref<HoverDay | null>(null);
function onMove(event: MouseEvent) {
  const days = chart.value?.days ?? [];
  if (!days.length) return;
  const mx = event.clientX - (event.currentTarget as SVGElement).getBoundingClientRect().left;
  const first = !hovered.value;
  hovered.value = days.reduce((a, b) => (Math.abs(b.cx - mx) < Math.abs(a.cx - mx) ? b : a));
  snap.value = first;            // entering the chart: appear in place, then glide from day to day
  shown.value = hovered.value;
}
const snap = ref(true);
const info = ref<HTMLElement | null>(null);
// the box sits right of the guide line, or left of it near the right edge
const boxX = computed(() => {
  const h = shown.value;
  if (!h) return 0;
  const w = info.value?.offsetWidth ?? 200;
  return h.cx > width.value - 240 ? h.cx - w - 12 : h.cx + 12;
});
</script>

<template>
  <div ref="box" style="width: 100%; position: relative">
    <div v-if="toggles.length" class="a-chart-toggles">
      <button v-for="t in toggles" :key="t.name" type="button" class="a-chart-toggle" :class="{ off: !isShown(t.name) }"
        :aria-pressed="isShown(t.name)" @click="toggle(t.name)">
        <span class="swatch" :class="{ round: t.mark }" :style="{ background: t.color, opacity: t.opacity, height: `${t.height}px` }"></span>{{ t.name }}
      </button>
    </div>
    <svg v-if="chart" :width="width" :height="H" :viewBox="`0 0 ${width} ${H}`" role="img" :aria-label="label" style="display: block; max-width: 100%"
      @mousemove="onMove" @mouseleave="hovered = null">
      <g v-for="(tick, i) in chart.ticks" :key="i">
        <line :x1="X0" :x2="chart.X1" :y1="tick.y" :y2="tick.y" stroke="var(--a-line)" stroke-width="1" />
        <text :x="X0 - 8" :y="tick.y + 4" text-anchor="end" font-size="12" fill="var(--a-muted)">{{ tick.label }}</text>
      </g>
      <g v-for="(l, i) in chart.lines" :key="i">
        <path :key="`${drawKey}-${i}`" class="a-draw" pathLength="1" :d="l.path" fill="none" :stroke="l.color" :stroke-width="l.width" :stroke-opacity="l.opacity" stroke-linejoin="round" stroke-linecap="round" />
        <g :key="`d${drawKey}`" class="a-draw-after">
          <circle v-for="(d, k) in l.dots" :key="k" :cx="d.cx" :cy="d.cy" r="3" :fill="l.color" />
        </g>
      </g>
      <g :key="`m${drawKey}`" class="a-draw-after">
        <template v-for="m in chart.marks" :key="`${m.date}-${m.cx}-${m.cy}-${m.shape}`">
          <circle v-if="m.shape === 'circle'" :cx="m.cx" :cy="m.cy" :r="m.r" :fill="m.color" />
          <circle v-else-if="m.shape === 'ring'" :cx="m.cx" :cy="m.cy" :r="m.r" fill="var(--a-surface)" :stroke="m.color" stroke-width="2" />
          <rect v-else :x="m.cx - m.r" :y="m.cy - m.r" :width="2 * m.r" :height="2 * m.r" :fill="m.color" />
        </template>
      </g>
      <g v-if="shown" class="a-cross" :class="{ snap, off: !hovered }" pointer-events="none" :style="{ transform: `translateX(${shown.cx}px)` }">
        <line x1="0" x2="0" :y1="Y0" :y2="Y1" stroke="var(--a-muted)" stroke-width="1" stroke-dasharray="3 3" />
        <circle v-for="(d, k) in shown.dots" :key="k" class="a-cross-dot" cx="0" cy="0" r="6" fill="none" :stroke="d.color" stroke-width="2"
          :style="{ transform: `translateY(${d.cy}px)` }" />
      </g>
      <text :x="X0" y="272" font-size="12" fill="var(--a-muted)">{{ chart.xLabels[0] }}</text>
      <text :x="(X0 + chart.X1) / 2" y="272" text-anchor="middle" font-size="12" fill="var(--a-muted)">{{ chart.xLabels[1] }}</text>
      <text :x="chart.X1" y="272" text-anchor="end" font-size="12" fill="var(--a-muted)">{{ chart.xLabels[2] }}</text>
    </svg>
    <div v-if="chart && shown" ref="info" class="a-chart-info" :class="{ snap, off: !hovered }" :style="{ transform: `translateX(${boxX}px)` }" role="status">
      <strong>{{ formatIsoDate(shown.date) }}</strong>
      <div v-for="line in shown.lines" :key="line">{{ line }}</div>
    </div>
    <p v-if="!chart" class="a-note" style="min-height: 60px">Keine Daten in diesem Zeitraum.</p>
  </div>
</template>
