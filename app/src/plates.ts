// Drawing data for the plate diagram in the plate calculator: colour and size per plate.

export interface PlateLook {
  color: string;
  label: string;       // text colour on the plate
  height: number;      // in diagram units, the bar sits at height 130
  width: number;
}

const DARK_TEXT = '#1f2937';
const LIGHT_TEXT = '#ffffff';
const RED = '#d7263d';
const BLUE = '#1e5aa8';
const YELLOW = '#e8b400';
const GREEN = '#2e8b3e';
const WHITE = '#f2f2f2';
const GRAY = '#9ca3af';

const BIG = 120;
const MIN_WIDTH = 16;   // wide enough for the weight written on the plate

/** Big plates (25–5 kg) and small plates (2.5–0.5 kg) in the colours of competition plates. */
const LOOKS: Record<string, PlateLook> = {
  '25': { color: RED, label: LIGHT_TEXT, height: BIG, width: 30 },
  '20': { color: BLUE, label: LIGHT_TEXT, height: BIG, width: 26 },
  '15': { color: YELLOW, label: DARK_TEXT, height: BIG, width: 22 },
  '10': { color: GREEN, label: LIGHT_TEXT, height: BIG, width: 19 },
  '5': { color: WHITE, label: DARK_TEXT, height: BIG, width: MIN_WIDTH },
  '2.5': { color: RED, label: LIGHT_TEXT, height: 72, width: MIN_WIDTH },
  '2': { color: BLUE, label: LIGHT_TEXT, height: 68, width: MIN_WIDTH },
  '1.5': { color: YELLOW, label: DARK_TEXT, height: 64, width: MIN_WIDTH },
  '1': { color: GREEN, label: LIGHT_TEXT, height: 60, width: MIN_WIDTH },
  '0.5': { color: WHITE, label: DARK_TEXT, height: 56, width: MIN_WIDTH },
};

/** Look of a plate; weights without a standard colour are gray. */
export function plateLook(kg: number): PlateLook {
  const known = LOOKS[String(kg)];
  if (known) return known;
  return { color: GRAY, label: DARK_TEXT, height: kg >= 5 ? BIG : kg >= 2.5 ? 72 : 60, width: MIN_WIDTH };
}

/** Plates from 2.5 kg go inside the collar, smaller ones outside (competition rule). */
export function splitAtCollar(perSide: number[]): { inside: number[]; outside: number[] } {
  return { inside: perSide.filter((p) => p >= 2.5), outside: perSide.filter((p) => p < 2.5) };
}

/** Bars under 10 kg are drawn as an SZ bar. */
export function isCurlBar(barKg: number): boolean {
  return barKg > 0 && barKg < 10;
}
