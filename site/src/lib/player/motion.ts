/** Motion helpers: durations follow the playback speed and collapse under reduced motion. */
import { settings } from '$lib/stores/settings.svelte';

/** Duration in ms for Svelte transitions / CSS, scaled by speed (GSAP tweens scale via globalTimeline). */
export function dur(ms: number): number {
	return settings.reducedMotion ? 0 : ms / settings.speed;
}

/** GSAP duration in seconds (globalTimeline.timeScale already applies speed). */
export function gdur(seconds: number): number {
	return settings.reducedMotion ? 0 : seconds;
}
