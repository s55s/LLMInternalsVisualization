import { describe, expect, it } from 'vitest';
import { isOpen, openWindow, remaining, spaceAction } from '../../src/lib/player/sidequest';
import {
	beatDurationMs,
	clampSpeed,
	countWords,
	DEFINITION_CARD_MS,
	glossaryRefs,
	LOOK_MS,
	MIN_NOTE_MS,
	nextSpeed,
	noteSchedule,
	readingMs,
	SIDE_QUEST_WINDOW_MS,
	TAIL_MS
} from '../../src/lib/player/timing';
import type { Beat } from '../../src/lib/player/types';

const beat = (text: string, extra: Partial<Beat> = {}): Beat => ({
	id: 'b',
	title: 'B',
	notes: [{ id: 'n', text }],
	...extra
});

describe('timing', () => {
	it('counts words ignoring markup and math', () => {
		expect(countWords('A **bold** [[kv-cache|KV-cache]] and $x^2$ word')).toBe(6);
	});
	it('extracts glossary refs', () => {
		expect(glossaryRefs('see [[token]] and [[kv-cache|the cache]]')).toEqual(['token', 'kv-cache']);
	});
	it('a note stays at least the minimum time and longer when it is long', () => {
		expect(readingMs('short')).toBe(MIN_NOTE_MS);
		expect(readingMs(Array(150).fill('word').join(' '))).toBeCloseTo(60_000 + LOOK_MS);
		expect(readingMs('short', 1)).toBe(MIN_NOTE_MS + DEFINITION_CARD_MS);
	});
	it('notes of a beat are shown one after another', () => {
		const b: Beat = {
			id: 'b',
			title: 'B',
			anim: 2,
			notes: [
				{ id: 'a', text: 'first', at: 0.5 },
				{ id: 'b', text: 'second', at: 0 }
			]
		};
		const { slots, total } = noteSchedule(b);
		expect(slots[0]).toEqual({ index: 0, start: 1000, end: 1000 + MIN_NOTE_MS });
		expect(slots[1].start).toBe(slots[0].end); // never before the previous note has been read
		expect(total).toBe(slots[1].end + TAIL_MS);
	});
	it('minHold extends a beat without notes', () => {
		const { total } = noteSchedule({ id: 'b', title: 'B', anim: 1, minHold: 3000 });
		expect(total).toBe(4000 + TAIL_MS);
	});
	it('all parts of a beat scale with speed', () => {
		const b = beat('short', { anim: 1 });
		const one = beatDurationMs(b, 1);
		expect(beatDurationMs(b, 2)).toBeCloseTo(one / 2);
		expect(beatDurationMs(b, 0.5)).toBeCloseTo(one * 2);
	});
	it('clamps and snaps custom speeds', () => {
		expect(clampSpeed(10)).toBe(3);
		expect(clampSpeed(0.01)).toBe(0.25);
		expect(clampSpeed(1.234)).toBe(1.25);
		expect(clampSpeed(Number.NaN)).toBe(1);
	});
	it('steps through presets', () => {
		expect(nextSpeed(1, 1)).toBe(1.25);
		expect(nextSpeed(1, -1)).toBe(0.75);
		expect(nextSpeed(2, 1)).toBe(2.25);
	});
});

describe('side-quest window', () => {
	it('lasts 6 s of real time regardless of speed', () => {
		expect(SIDE_QUEST_WINDOW_MS).toBe(6000);
		const w = openWindow('tokenizers', 3, 1000);
		expect(isOpen(w, 1000)).toBe(true);
		expect(isOpen(w, 6999)).toBe(true);
		expect(isOpen(w, 7000)).toBe(false);
		expect(remaining(w, 4000)).toBeCloseTo(0.5);
	});
	it('Space enters the side-quest only while the window is open', () => {
		const w = openWindow('tokenizers', 3, 0);
		expect(spaceAction(w, 100)).toBe('enter-side-quest');
		expect(spaceAction(w, 6100)).toBe('toggle-play');
		expect(spaceAction(null, 100)).toBe('toggle-play');
	});
});
