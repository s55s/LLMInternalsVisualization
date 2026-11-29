/** Visitor settings (§8.9), persisted best-effort in localStorage. */
import { browser } from '$app/environment';
import { clampSpeed } from '$lib/player/timing';

export type Theme = 'system' | 'light' | 'dark';
export type Motion = 'full' | 'reduced';
export type HardwareView = 'gpu' | 'cpu' | 'both';
export type NoteSize = 'sm' | 'md' | 'lg';

const KEY = 'llmvis:settings';

interface Persisted {
	theme: Theme;
	motion: Motion;
	speed: number;
	hardware: HardwareView;
	badges: boolean;
	noteSize: NoteSize;
}

const DEFAULTS: Persisted = {
	theme: 'system',
	motion: 'full',
	speed: 1,
	hardware: 'gpu',
	badges: true,
	noteSize: 'md'
};

function load(): Persisted {
	if (!browser) return { ...DEFAULTS };
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
		return { ...DEFAULTS, ...raw, speed: clampSpeed(Number(raw.speed ?? DEFAULTS.speed)) };
	} catch {
		return { ...DEFAULTS };
	}
}

class Settings {
	theme = $state<Theme>(DEFAULTS.theme);
	motion = $state<Motion>(DEFAULTS.motion);
	speed = $state<number>(DEFAULTS.speed);
	hardware = $state<HardwareView>(DEFAULTS.hardware);
	badges = $state<boolean>(DEFAULTS.badges);
	noteSize = $state<NoteSize>(DEFAULTS.noteSize);
	/** System preference for reduced motion (not persisted). */
	systemReducedMotion = $state(false);

	constructor() {
		Object.assign(this, load());
	}

	get reducedMotion(): boolean {
		return this.motion === 'reduced' || this.systemReducedMotion;
	}

	/** Backend key used to look up data for the chosen hardware view. */
	get primaryHardware(): 'gpu' | 'cpu' {
		return this.hardware === 'cpu' ? 'cpu' : 'gpu';
	}

	save(): void {
		if (!browser) return;
		const data: Persisted = {
			theme: this.theme,
			motion: this.motion,
			speed: this.speed,
			hardware: this.hardware,
			badges: this.badges,
			noteSize: this.noteSize
		};
		try {
			localStorage.setItem(KEY, JSON.stringify(data));
		} catch {
			/* storage unavailable: settings still work for this visit */
		}
	}

	/** Reflect theme/motion/note size on <html> so CSS tokens follow. */
	apply(): void {
		if (!browser) return;
		const root = document.documentElement;
		if (this.theme === 'system') delete root.dataset.theme;
		else root.dataset.theme = this.theme;
		if (this.motion === 'reduced') root.dataset.motion = 'reduced';
		else delete root.dataset.motion;
		root.style.setProperty('--note-scale', { sm: '0.92', md: '1', lg: '1.12' }[this.noteSize]);
	}
}

export const settings = new Settings();
