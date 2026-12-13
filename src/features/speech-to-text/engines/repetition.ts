/**
 * Whisper-style decoders sometimes get stuck repeating the same few characters ("ก็ก็ก็…").
 * These helpers spot such loops in decoded text (any script, no tokenizer needed) and trim them.
 */

// A unit of 1–50 characters repeated back to back at least 4 times in total.
const RUN = /(.{1,50}?)\1{3,}/gsu
// Shorter runs are left alone, e.g. Thai laughter "5555" or "ๆ ๆ".
const MIN_LOOP_CHARS = 24

/** Characters that sit inside a looping run, 0 = clean. Lower is better when comparing attempts. */
export function loopChars(text: string): number {
  let total = 0
  for (const m of text.matchAll(RUN)) if (m[0].length >= MIN_LOOP_CHARS) total += m[0].length - m[1].length
  return total
}

export function isLooping(text: string): boolean {
  return loopChars(text) > 0
}

/** Collapses each looping run to a single copy of its unit. */
export function collapseLoops(text: string): string {
  return text.replace(RUN, (run: string, unit: string) => (run.length >= MIN_LOOP_CHARS ? unit : run))
}
