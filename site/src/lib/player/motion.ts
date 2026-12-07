/** Motion helpers: durations follow the playback speed and collapse under reduced motion. */
import { untrack } from 'svelte';
import { settings } from '$lib/stores/settings.svelte';

/** Duration in ms for Svelte transitions / CSS, scaled by speed (GSAP tweens scale via globalTimeline). */
export function dur(ms: number): number {
	return settings.reducedMotion ? 0 : ms / settings.speed;
}

/** GSAP duration in seconds (globalTimeline.timeScale already applies speed). */
export function gdur(seconds: number): number {
	return settings.reducedMotion ? 0 : seconds;
}

/**
 * Start a GSAP animation from inside an `$effect` without the effect depending on what it animates.
 * Under reduced motion every duration is 0, so GSAP reads and writes the animated state at once,
 * still inside the effect; tracked, that would re-run the effect endlessly. Read everything the
 * effect should depend on before calling this.
 */
export function startAnimation<T>(start: () => T): T {
	return untrack(start);
}
