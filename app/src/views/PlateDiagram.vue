<script setup lang="ts">
// Half a bar with the plates of one side, for the plate calculator.
import { computed, useId } from 'vue';
import { isCurlBar, plateLook, splitAtCollar, type PlateLook } from '../plates';
import { formatNumber } from '../training';

const props = defineProps<{ plates: number[]; barKg: number; small?: boolean }>();

const HEIGHT = 130;
const MID = HEIGHT / 2;
const MIN_WIDTH = 320;
const GRIP_END = 60;
const GAP = 1.5;

interface PlacedPlate { kg: number; x: number; look: PlateLook }

const fadeId = `fade-${useId()}`;
const curl = computed(() => isCurlBar(props.barKg));
const bar = computed(() =>
  curl.value
    ? { bundWidth: 8, bundHeight: 24, sleeveHeight: 12, collarHeight: 22 }
    : { bundWidth: 10, bundHeight: 34, sleeveHeight: 18, collarHeight: 28 });

const layout = computed(() => {
  const { inside, outside } = splitAtCollar(props.plates);
  let x = GRIP_END + bar.value.bundWidth + 2;
  const place = (kgs: number[]) => kgs.map((kg): PlacedPlate => {
    const look = plateLook(kg);
    const placed = { kg, x, look };
    x += look.width + GAP;
    return placed;
  });
  const inner = place(inside);
  let collar: number | null = null;
  if (props.plates.length) {
    collar = x;
    x += 10 + GAP;
  }
  const outer = place(outside);
  // the sleeve ends in the middle of the picture unless the plates need more room
  const sleeveEnd = Math.max(MIN_WIDTH / 2, x + 10);
  return { plates: [...inner, ...outer], collar, sleeveEnd, width: Math.max(MIN_WIDTH, sleeveEnd + 2) };
});

const curlGrip = `0,${MID + 5} 14,${MID + 5} 22,${MID - 5} 30,${MID - 5} 38,${MID + 5} 46,${MID + 5} 52,${MID} ${GRIP_END},${MID}`;

function labelY(look: PlateLook): number {
  return look.height >= 100 ? MID - 36 : MID;   // big plates: label above the sleeve
}
</script>

<template>
  <svg
    class="plate-diagram"
    :class="{ small }"
    :viewBox="`0 0 ${layout.width} ${HEIGHT}`"
    role="img"
    :aria-label="plates.length ? `Je Seite ${plates.map(formatNumber).join(' + ')} kg` : 'Stange ohne Scheiben'"
  >
    <defs>
      <linearGradient :id="fadeId" gradientUnits="userSpaceOnUse" x1="0" y1="0" :x2="GRIP_END" y2="0">
        <stop offset="0" class="steel-stop" stop-opacity="0" />
        <stop offset="1" class="steel-stop" stop-opacity="1" />
      </linearGradient>
    </defs>

    <polyline v-if="curl" :points="curlGrip" fill="none" :stroke="`url(#${fadeId})`" stroke-width="6" stroke-linejoin="round" />
    <rect v-else x="0" :y="MID - 4" :width="GRIP_END" height="8" :fill="`url(#${fadeId})`" />

    <rect class="dark-steel" :x="GRIP_END" :y="MID - bar.bundHeight / 2" :width="bar.bundWidth" :height="bar.bundHeight" rx="1.5" />
    <rect class="steel" :x="GRIP_END + bar.bundWidth" :y="MID - bar.sleeveHeight / 2" :width="layout.sleeveEnd - GRIP_END - bar.bundWidth" :height="bar.sleeveHeight" rx="1.5" />

    <g v-for="(p, index) in layout.plates" :key="index">
      <rect :x="p.x" :y="MID - p.look.height / 2" :width="p.look.width" :height="p.look.height" rx="3" :fill="p.look.color" class="plate" />
      <text
        :x="p.x + p.look.width / 2"
        :y="labelY(p.look)"
        :fill="p.look.label"
        :transform="`rotate(-90 ${p.x + p.look.width / 2} ${labelY(p.look)})`"
        text-anchor="middle"
        dominant-baseline="central"
      >{{ formatNumber(p.kg) }}</text>
    </g>

    <rect v-if="layout.collar != null" class="dark-steel" :x="layout.collar" :y="MID - bar.collarHeight / 2" width="10" :height="bar.collarHeight" rx="2" />
  </svg>
</template>

<style scoped>
.plate-diagram { display: block; width: 100%; max-width: 440px; height: auto; margin: 8px 0 4px; }
.plate-diagram.small { max-width: 240px; margin: 4px 0 2px; }
.steel, .steel-stop { fill: var(--muted); stop-color: var(--muted); }
.dark-steel { fill: color-mix(in srgb, var(--text) 70%, var(--bg)); }   /* solid: the sleeve must not show through */
.plate { stroke: rgb(0 0 0 / 35%); stroke-width: 1; }
text { font-size: 11px; font-weight: 600; font-family: inherit; }
</style>
