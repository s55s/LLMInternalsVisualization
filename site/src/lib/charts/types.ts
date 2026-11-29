import type { Provenance } from '$lib/player/types';

export interface ChartPoint {
	x: number;
	y: number | null;
	lo?: number | null;
	hi?: number | null;
	/** Non-ok measurement status (oom/timeout/error) → drawn as a “did not fit” marker. */
	status?: string | null;
}

export interface ChartSeries {
	id: string;
	label: string;
	points: ChartPoint[];
	provenance: Provenance;
	/** CSS color (usually a var(--token)). */
	color: string;
	/** Optional marker shape to separate series without color. */
	marker?: 'circle' | 'square' | 'triangle' | 'diamond';
	/** Faded series (e.g., context for comparison). */
	muted?: boolean;
}
