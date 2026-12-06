/** Pure timing rules for beats (Specification §9.3). All functions are unit-tested.
 *
 * A beat shows its notes one at a time. Each note appears no earlier than its `at` point in the entry
 * animation and not before the previous note has had its full reading time, so notes form sub-steps.
 */
import type { Beat } from './types';

/** Comfortable reading speed while also watching an animation (well below silent-reading speed). */
export const READING_WPM = 150;
/** Minimum time a note stays on screen. */
export const MIN_NOTE_MS = 4000;
/** Extra time per note to look at the visual it points to, after reading it. */
export const LOOK_MS = 1500;
/** Extra time for each definition card shown with a note. */
export const DEFINITION_CARD_MS = 1500;
/** Pause after the last note before the next beat starts. */
export const TAIL_MS = 1000;
export const DEFAULT_ANIM_S = 1.4;
export const SIDE_QUEST_WINDOW_MS = 6000;

export const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 3;
export const SPEED_STEP = 0.05;

/** Plain words of a note text, ignoring markdown syntax and math. */
export function countWords(text: string): number {
	const plain = text
		.replace(/\$[^$]*\$/g, ' x ')
		.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
		.replace(/\[\[([^\]]+)\]\]/g, '$1')
		.replace(/[*_`#>]/g, ' ');
	return plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Glossary term ids referenced by a note text ([[term]] or [[term|label]]). */
export function glossaryRefs(text: string): string[] {
	return [...text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)].map((m) => m[1].trim());
}

/** Reading time of one note in ms at 1×. */
export function readingMs(text: string, definitions = 0): number {
	return (
		Math.max(MIN_NOTE_MS, (countWords(text) / READING_WPM) * 60_000 + LOOK_MS) +
		definitions * DEFINITION_CARD_MS
	);
}

export function animSeconds(beat: Beat): number {
	return beat.anim ?? DEFAULT_ANIM_S;
}

export interface NoteSlot {
	index: number;
	start: number;
	end: number;
}

/**
 * When each note of a beat is shown (ms from beat start, at 1×), and the total beat length.
 * `definitions[i]` = number of definition cards shown with note i.
 */
export function noteSchedule(
	beat: Beat,
	animS = animSeconds(beat),
	definitions: number[] = []
): { slots: NoteSlot[]; total: number } {
	const anim = animS * 1000;
	const slots: NoteSlot[] = [];
	let prevEnd = 0;
	(beat.notes ?? []).forEach((n, i) => {
		const start = Math.max((n.at ?? 0.35) * anim, prevEnd);
		const end = start + readingMs(n.text, definitions[i] ?? 0);
		slots.push({ index: i, start, end });
		prevEnd = end;
	});
	const total = Math.max(anim + (beat.minHold ?? 0), prevEnd) + TAIL_MS;
	return { slots, total };
}

/** Time after the entry animation, in ms at 1× (kept for summaries and tests). */
export function holdMs(beat: Beat): number {
	return noteSchedule(beat).total - animSeconds(beat) * 1000;
}

/** Total beat duration in ms of real time at the given speed (all parts scale with speed). */
export function beatDurationMs(beat: Beat, speed: number): number {
	return noteSchedule(beat).total / clampSpeed(speed);
}

export function clampSpeed(speed: number): number {
	if (!Number.isFinite(speed)) return 1;
	const snapped = Math.round(speed / SPEED_STEP) * SPEED_STEP;
	return Math.min(SPEED_MAX, Math.max(SPEED_MIN, Number(snapped.toFixed(2))));
}

export function nextSpeed(speed: number, dir: 1 | -1): number {
	const presets = [...SPEED_PRESETS];
	if (dir > 0) return presets.find((p) => p > speed + 1e-9) ?? clampSpeed(Math.min(SPEED_MAX, speed + 0.25));
	return (
		[...presets].reverse().find((p) => p < speed - 1e-9) ?? clampSpeed(Math.max(SPEED_MIN, speed - 0.25))
	);
}

export function formatSpeed(speed: number): string {
	return `${Number(speed.toFixed(2))}×`;
}

/** Estimated total length of a list of beats at a speed, in ms. */
export function scriptDurationMs(beats: Beat[], speed: number): number {
	return beats.reduce((t, b) => t + beatDurationMs(b, speed), 0);
}
