import { describe, expect, it } from 'vitest';
import { isOpen, openWindow, remaining, spaceAction } from '../../src/lib/player/sidequest';
import {
	beatDurationMs,
	clampSpeed,
	countWords,
	glossaryRefs,
	holdMs,
	nextSpeed,
	SIDE_QUEST_WINDOW_MS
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
	it('hold is at least the minimum and grows with reading time', () => {
		expect(holdMs(beat('short'))).toBe(1500);
		const long = beat(Array(220).fill('word').join(' '));
		expect(holdMs(long)).toBeCloseTo(60_000);
		expect(holdMs(beat('short'), 2)).toBe(1500 + 1200);
	});
	it('all parts of a beat scale with speed', () => {
		const b = beat('short', { anim: 1 });
		expect(beatDurationMs(b, 1)).toBe(2500);
		expect(beatDurationMs(b, 2)).toBe(1250);
		expect(beatDurationMs(b, 0.5)).toBe(5000);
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
