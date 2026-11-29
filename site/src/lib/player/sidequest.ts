/** Side-quest window logic (Specification §9.4): a 6-second real-time window, independent of speed. */
import { SIDE_QUEST_WINDOW_MS } from './timing';

export interface SideQuestWindow {
	sideQuest: string;
	/** Beat index in the parent section to resume at after the side-quest. */
	resumeBeat: number;
	opensAt: number;
	closesAt: number;
}

export function openWindow(
	sideQuest: string,
	resumeBeat: number,
	now: number,
	durationMs = SIDE_QUEST_WINDOW_MS
): SideQuestWindow {
	return { sideQuest, resumeBeat, opensAt: now, closesAt: now + durationMs };
}

export function isOpen(w: SideQuestWindow | null, now: number): w is SideQuestWindow {
	return !!w && now >= w.opensAt && now < w.closesAt;
}

/** Fraction of the window remaining (1 → 0), for the countdown ring. */
export function remaining(w: SideQuestWindow | null, now: number): number {
	if (!isOpen(w, now)) return 0;
	return (w.closesAt - now) / (w.closesAt - w.opensAt);
}

export type SpaceAction = 'enter-side-quest' | 'toggle-play';

/** What the Space key does at a given moment. */
export function spaceAction(w: SideQuestWindow | null, now: number): SpaceAction {
	return isOpen(w, now) ? 'enter-side-quest' : 'toggle-play';
}
