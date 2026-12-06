/** Section scripts: ordered beats with notes, scripted state and optional ghost interactions (§9.1). */

export type NoteKind = 'info' | 'key' | 'data';
export type Provenance = 'measured' | 'computed' | 'inferred';

export interface Note {
	id: string;
	/** Markdown subset: **bold**, *italic*, `code`, [[glossary-term]] or [[term|label]], $math$. */
	text: string;
	/** `data-anchor` value of the stage element this note points at. */
	anchor?: string;
	kind?: NoteKind;
	/** Appearance time as a fraction of the beat's entry animation (0..1). Default 0.35. */
	at?: number;
	provenance?: Provenance;
}

export interface GhostStep {
	/** Seconds after the beat starts (at 1× speed). */
	at: number;
	/** Scene parameters to set, as if the visitor had used a control. */
	set: Record<string, unknown>;
	/** Control id to highlight while applying. */
	control?: string;
}

export interface Beat {
	id: string;
	title: string;
	/** Scene parameters for this beat (scripted state). Merged over the section defaults. */
	state?: Record<string, unknown>;
	notes?: Note[];
	/** Entry animation length in seconds at 1× (default 1.0). */
	anim?: number;
	/** Minimum reading hold in ms (default 1500). */
	minHold?: number;
	/** Interactive controls available in Explore mode for this beat. */
	controls?: string[];
	/** Scripted control demo for Cinematic mode. */
	ghost?: GhostStep[];
	/** Side-quest junction (§9.4). */
	junction?: { sideQuest: string };
	/** Collapsible aside (Explore) / brief collapsed card (Cinematic). */
	aside?: { id: string; title: string };
	/** Text alternative for the visual state of this beat. */
	label?: string;
	/** Title card shown instead of the scene (start of a section). */
	card?: { kicker: string; title: string; text: string; recap?: string };
}

export interface SectionScript {
	id: string;
	title: string;
	/** Default scene parameters; beats override, visitors change them in Explore mode. */
	params: Record<string, unknown>;
	beats: Beat[];
}

export type Mode = 'explore' | 'cinematic';
