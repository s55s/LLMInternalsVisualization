/**
 * Player engine (Specification §9): one global instance drives both Explore and Cinematic modes.
 *
 * Each beat gets a GSAP timeline that schedules note reveals, ghost interactions and the reading
 * hold. gsap.globalTimeline.timeScale(speed) scales every animation and hold uniformly. The
 * side-quest window runs on real time (performance.now) and does not scale with speed.
 */
import { browser } from '$app/environment';
import { goto, replaceState } from '$app/navigation';
import { base } from '$app/paths';
import { page } from '$app/state';
import { byId, nextMain, type SectionMeta } from '$lib/content/sections';
import { settings } from '$lib/stores/settings.svelte';
import { gsap } from 'gsap';
import { isOpen, openWindow, remaining, spaceAction, type SideQuestWindow } from './sidequest';
import { animSeconds, clampSpeed, glossaryRefs, noteSchedule } from './timing';
import type { Beat, Mode, Note, SectionScript } from './types';

class Player {
	mode = $state<Mode>('explore');
	playing = $state(false);
	script = $state<SectionScript | null>(null);
	beatIndex = $state(0);
	/** Scene parameters: section defaults ⊕ beat state ⊕ visitor/ghost changes. */
	params = $state<Record<string, unknown>>({});
	/** The note currently shown (one at a time; notes are sub-steps of a beat). */
	visibleNotes = $state<Note[]>([]);
	noteIndex = $state(-1);
	/** Glossary definitions to show as cards (cinematic, first occurrence). */
	definitionCards = $state<string[]>([]);
	/** Beat progress 0..1 (for the scrubber). */
	progress = $state(0);
	/** Seconds into the current beat, at 1× (the beat's own clock: it stops when playback pauses). */
	time = $state(0);
	/** Control currently being demonstrated by a ghost interaction. */
	ghostControl = $state<string | null>(null);
	/** Cinematic playback paused because the visitor touched a control. */
	interrupted = $state(false);
	sideQuestWindow = $state<SideQuestWindow | null>(null);
	windowRemaining = $state(0);
	/** Where to return after a side-quest. */
	returnTo = $state<{ section: string; beat: number } | null>(null);
	/** Remembered beat per section for Explore mode. */
	visited = $state<Record<string, number[]>>({});

	private tl: gsap.core.Timeline | null = null;
	private seenTerms = new Set<string>();
	private windowTimer: ReturnType<typeof setInterval> | null = null;
	private hiddenPaused = false;
	/** The visitor picked a note via the dots: the beat's note schedule no longer overrides it. */
	private notePicked = $state(false);
	/** When each note of the current beat appears, in seconds at 1×. */
	private noteStarts: number[] = [];

	get beat(): Beat | null {
		return this.script?.beats[this.beatIndex] ?? null;
	}

	get section(): SectionMeta | null {
		return this.script ? byId(this.script.id) : null;
	}

	/**
	 * The beat's clock for scenes that pace their steps on it, so they follow pause, replay and the
	 * notes. A note the visitor picked counts as reached: the scene shows at least what that note describes.
	 */
	get sceneTime(): number {
		const picked = this.notePicked && this.noteIndex >= 0 ? (this.noteStarts[this.noteIndex] ?? 0) : 0;
		return Math.max(this.time, picked);
	}

	get beatCount(): number {
		return this.script?.beats.length ?? 0;
	}

	get isSideQuest(): boolean {
		return !!this.section?.sideQuestOf;
	}

	get windowOpen(): boolean {
		return this.windowRemaining > 0;
	}

	// ------------------------------------------------------------------ lifecycle

	/** Called by each section page on mount. */
	load(script: SectionScript, beatId?: string | null): void {
		this.kill();
		this.script = script;
		const pending = takePendingBeat();
		const idx = pending ?? (beatId ? script.beats.findIndex((b) => b.id === beatId) : -1);
		this.beatIndex = Math.min(script.beats.length - 1, Math.max(0, idx));
		this.params = { ...script.params };
		this.enterBeat(this.mode === 'explore' || this.playing);
	}

	unload(script: SectionScript): void {
		if (this.script?.id === script.id) this.kill();
	}

	private kill(): void {
		this.tl?.kill();
		this.tl = null;
		this.visibleNotes = [];
		this.definitionCards = [];
		this.ghostControl = null;
	}

	// ------------------------------------------------------------------ beats

	private stateFor(index: number): Record<string, unknown> {
		// Scripted state accumulates: a beat inherits state set by earlier beats unless it overrides it.
		const s: Record<string, unknown> = { ...(this.script?.params ?? {}) };
		for (let i = 0; i <= index; i++) Object.assign(s, this.script?.beats[i]?.state ?? {});
		return s;
	}

	/** Enter the current beat: play it from the start, or wait paused at its start. */
	private enterBeat(autoplay: boolean): void {
		const beat = this.beat;
		if (!beat || !this.script) return;
		this.tl?.kill();
		this.interrupted = false;
		this.ghostControl = null;
		this.visibleNotes = [];
		this.definitionCards = [];
		this.params = { ...this.params, ...this.stateFor(this.beatIndex) };
		this.markVisited();
		this.syncUrl();

		const anim = settings.reducedMotion ? 0.15 : animSeconds(beat);
		// Definition cards (cinematic): each newly introduced glossary term is shown with the note that uses it.
		const defs = (beat.notes ?? []).map((n) => (this.mode === 'cinematic' ? this.newTermsIn(n.text) : []));
		const { slots, total } = noteSchedule(
			beat,
			anim,
			defs.map((d) => d.length)
		);
		const tl = gsap.timeline({
			paused: true,
			onUpdate: () => {
				this.progress = tl.progress();
				this.time = tl.time();
			},
			onComplete: () => this.onBeatComplete()
		});
		this.noteIndex = -1;
		this.notePicked = false;
		this.time = 0;
		this.noteStarts = slots.map((s) => s.start / 1000);
		for (const slot of slots) {
			tl.call(() => !this.notePicked && this.showNote(slot.index, defs[slot.index]), [], slot.start / 1000);
		}
		if (this.mode === 'cinematic') {
			for (const step of beat.ghost ?? []) {
				tl.call(() => this.applyGhost(step.set, step.control ?? null), [], step.at);
			}
			if (beat.junction) {
				tl.call(() => this.openSideQuestWindow(beat.junction!.sideQuest), [], 0);
			}
		}
		// From the beat's start (position 0): appended, it would start after the last note or ghost step.
		tl.to({}, { duration: total / 1000 }, 0);
		this.tl = tl;
		if (autoplay) {
			this.playing = true;
			tl.play(0);
		} else {
			// Paused: wait at the start of the beat (the timeline is created paused), with its first
			// note, so the progress bar matches the screen and Play runs the whole beat.
			this.playing = false;
			this.progress = 0;
			this.showNote(0, defs[0]);
		}
	}

	private newTermsIn(text: string): string[] {
		const out: string[] = [];
		for (const t of glossaryRefs(text)) {
			if (!this.seenTerms.has(t)) {
				this.seenTerms.add(t);
				out.push(t);
			}
		}
		return out.slice(0, 1);
	}

	/** Show note `i` of the current beat (and its definition cards); -1 clears. */
	showNote(i: number, defs: string[] = []): void {
		const note = this.beat?.notes?.[i];
		this.noteIndex = note ? i : -1;
		this.visibleNotes = note ? [note] : [];
		this.definitionCards = defs;
	}

	/** The visitor picks note `i` (note dots); it stays until they pick another or leave the beat. */
	pickNote(i: number): void {
		this.notePicked = true;
		this.showNote(i);
	}

	private applyGhost(set: Record<string, unknown>, control: string | null): void {
		this.ghostControl = control;
		this.params = { ...this.params, ...set };
	}

	private onBeatComplete(): void {
		this.progress = 1;
		this.ghostControl = null;
		if (this.mode === 'cinematic' && this.playing) {
			this.next(true);
		} else {
			this.playing = false;
			// Explore: the last note stays; earlier ones are one click away (note dots).
			if (this.noteIndex < 0) this.showNote((this.beat?.notes ?? []).length - 1, []);
		}
	}

	// ------------------------------------------------------------------ navigation

	goto(index: number): void {
		if (!this.script) return;
		const i = Math.min(this.script.beats.length - 1, Math.max(0, index));
		// A pause the visitor chose survives navigation. In Explore, a beat that has simply finished
		// isn't paused, so moving on plays the next one.
		const finished = this.mode === 'explore' && (this.tl?.progress() ?? 1) >= 1;
		this.beatIndex = i;
		this.enterBeat(this.playing || finished);
	}

	next(auto = false): void {
		if (!this.script) return;
		if (this.beatIndex < this.script.beats.length - 1) {
			this.goto(this.beatIndex + 1);
			return;
		}
		// End of section
		if (this.isSideQuest) {
			this.leaveSideQuest(auto);
			return;
		}
		if (auto || this.mode === 'cinematic') {
			const nxt = nextMain(this.script.id);
			if (nxt) this.navigate(nxt.path);
			else this.playing = false;
		}
	}

	prev(): void {
		if (this.beatIndex > 0) this.goto(this.beatIndex - 1);
	}

	navigate(path: string, hash = ''): void {
		if (!browser) return;
		void goto(`${base}${path === '/' ? '/' : path + '/'}${hash}`);
	}

	// ------------------------------------------------------------------ playback

	play(): void {
		if (!this.tl) return;
		this.playing = true;
		this.interrupted = false;
		this.notePicked = false; // playing hands the notes back to the schedule
		if (this.tl.progress() >= 1) {
			if (this.mode === 'cinematic') this.next(true);
			else this.tl.play(0);
		} else this.tl.play();
	}

	pause(): void {
		this.playing = false;
		this.tl?.pause();
	}

	toggle(): void {
		if (this.playing) this.pause();
		else this.play();
	}

	setMode(mode: Mode): void {
		if (this.mode === mode) return;
		this.mode = mode;
		this.seenTerms.clear();
		if (mode === 'cinematic') {
			this.playing = true;
			this.enterBeat(true);
		} else {
			this.closeSideQuestWindow();
			this.pause();
			this.tl?.progress(1);
		}
	}

	setSpeed(speed: number): void {
		settings.speed = clampSpeed(speed);
		settings.save();
		gsap.globalTimeline.timeScale(settings.speed);
	}

	/** Visitor touched an interactive control. */
	userInteracted(set?: Record<string, unknown>): void {
		if (set) this.params = { ...this.params, ...set };
		if (this.mode === 'cinematic' && this.playing) {
			this.pause();
			this.interrupted = true;
		}
	}

	resumeCinematic(): void {
		this.interrupted = false;
		this.params = { ...this.params, ...this.stateFor(this.beatIndex) };
		this.play();
	}

	scrubTo(fraction: number): void {
		if (!this.script) return;
		const i = Math.round(fraction * (this.script.beats.length - 1));
		this.goto(i);
	}

	// ------------------------------------------------------------------ side-quests

	private openSideQuestWindow(sideQuest: string): void {
		this.sideQuestWindow = openWindow(sideQuest, this.beatIndex + 1, performance.now());
		this.windowRemaining = 1;
		if (this.windowTimer) clearInterval(this.windowTimer);
		this.windowTimer = setInterval(() => {
			const r = remaining(this.sideQuestWindow, performance.now());
			this.windowRemaining = r;
			if (r <= 0) this.closeSideQuestWindow();
		}, 50);
	}

	private closeSideQuestWindow(): void {
		if (this.windowTimer) clearInterval(this.windowTimer);
		this.windowTimer = null;
		this.sideQuestWindow = null;
		this.windowRemaining = 0;
	}

	/** Space key semantics (§9.4). */
	space(): void {
		if (spaceAction(this.sideQuestWindow, performance.now()) === 'enter-side-quest') this.enterSideQuest();
		else this.toggle();
	}

	enterSideQuest(id?: string): void {
		const w = this.sideQuestWindow;
		const sq = id ?? (isOpen(w, performance.now()) ? w.sideQuest : null);
		if (!sq || !this.script) return;
		this.returnTo = { section: this.script.id, beat: w?.resumeBeat ?? this.beatIndex + 1 };
		this.closeSideQuestWindow();
		this.navigate(byId(sq).path);
	}

	leaveSideQuest(auto = false): void {
		const parentId = this.section?.sideQuestOf;
		const target = this.returnTo ?? (parentId ? { section: parentId, beat: 0 } : null);
		this.returnTo = null;
		if (!target) return;
		const parent = byId(target.section);
		const parentBeat = target.beat;
		pendingBeatIndex = parentBeat;
		if (!auto && this.mode === 'explore') this.playing = false;
		this.navigate(parent.path);
	}

	// ------------------------------------------------------------------ misc

	private markVisited(): void {
		if (!this.script) return;
		const id = this.script.id;
		const list = this.visited[id] ?? [];
		if (!list.includes(this.beatIndex)) this.visited = { ...this.visited, [id]: [...list, this.beatIndex] };
		if (browser) {
			try {
				localStorage.setItem('llmvis:visited', JSON.stringify(this.visited));
			} catch {
				/* best effort */
			}
		}
	}

	restoreVisited(): void {
		if (!browser) return;
		try {
			this.visited = JSON.parse(localStorage.getItem('llmvis:visited') || '{}');
		} catch {
			this.visited = {};
		}
	}

	private syncUrl(): void {
		if (!browser || !this.beat) return;
		try {
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- throwaway copy, not reactive state
			const url = new URL(page.url);
			url.hash = this.beatIndex === 0 ? '' : this.beat.id;
			replaceState(url, page.state);
		} catch {
			/* router not ready yet (initial hydration); harmless */
		}
	}

	onVisibilityChange(hidden: boolean): void {
		if (hidden && this.playing && this.mode === 'cinematic') {
			this.pause();
			this.hiddenPaused = true;
		} else if (!hidden && this.hiddenPaused) {
			this.hiddenPaused = false;
		}
	}
}

/** Beat to open when a section page mounts after returning from a side-quest. */
let pendingBeatIndex: number | null = null;
export function takePendingBeat(): number | null {
	const v = pendingBeatIndex;
	pendingBeatIndex = null;
	return v;
}

export const player = new Player();
