/** Pure timing rules for beats (Specification §9.3). All functions are unit-tested. */
import type { Beat } from './types';

export const READING_WPM = 220;
export const DEFAULT_MIN_HOLD_MS = 1500;
export const DEFINITION_CARD_MS = 600;
export const DEFAULT_ANIM_S = 1.0;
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

/** Reading hold in ms at 1×: max(minHold, words / wpm) + 600 ms per newly shown definition card. */
export function holdMs(beat: Beat, newDefinitions = 0): number {
	const words = (beat.notes ?? []).reduce((n, note) => n + countWords(note.text), 0);
	const reading = (words / READING_WPM) * 60_000;
	return Math.max(beat.minHold ?? DEFAULT_MIN_HOLD_MS, reading) + newDefinitions * DEFINITION_CARD_MS;
}

export function animSeconds(beat: Beat): number {
	return beat.anim ?? DEFAULT_ANIM_S;
}

/** Total beat duration in ms of real time at the given speed (all parts scale with speed). */
export function beatDurationMs(beat: Beat, speed: number, newDefinitions = 0): number {
	return (animSeconds(beat) * 1000 + holdMs(beat, newDefinitions)) / clampSpeed(speed);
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
