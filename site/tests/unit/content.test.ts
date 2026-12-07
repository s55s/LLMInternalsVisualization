import { describe, expect, it } from 'vitest';
import { batching } from '../../src/lib/content/batching';
import { contextLength } from '../../src/lib/content/context-length';
import { GLOSSARY } from '../../src/lib/content/glossary';
import { intro } from '../../src/lib/content/intro';
import { kvCache } from '../../src/lib/content/kv-cache';
import { parseInline, toPlain } from '../../src/lib/content/markdown';
import { quantization } from '../../src/lib/content/quantization';
import { rtnVsCalibrated } from '../../src/lib/content/rtn-vs-calibrated';
import { SECTIONS } from '../../src/lib/content/sections';
import { speculative } from '../../src/lib/content/speculative';
import { summary } from '../../src/lib/content/summary';
import { tokenizers } from '../../src/lib/content/tokenizers';
import { glossaryRefs } from '../../src/lib/player/timing';

const scripts = [
	intro,
	contextLength,
	tokenizers,
	kvCache,
	quantization,
	rtnVsCalibrated,
	speculative,
	batching,
	summary
];

describe('markdown', () => {
	it('parses the inline subset', () => {
		const n = parseInline('a **b** *c* `d` [[token|e]] $f$');
		expect(n.map((x) => x.t)).toEqual([
			'text',
			'b',
			'text',
			'i',
			'text',
			'code',
			'text',
			'term',
			'text',
			'math'
		]);
		expect(toPlain('[[token|tokens]] are **cut**')).toBe('tokens are cut');
		expect(toPlain('**[[ragged|Ragged]]**: no padding')).toBe('Ragged: no padding');
	});
});

describe('section scripts', () => {
	it.each(scripts.map((s) => [s.id, s]))(
		'%s: unique ids, known glossary terms, valid junctions',
		(_id, s) => {
			const beatIds = s.beats.map((b) => b.id);
			expect(new Set(beatIds).size).toBe(beatIds.length);
			const noteIds = s.beats.flatMap((b) => (b.notes ?? []).map((n) => n.id));
			expect(new Set(noteIds).size).toBe(noteIds.length);
			for (const b of s.beats) {
				expect((b.notes ?? []).length).toBeLessThanOrEqual(3);
				for (const n of b.notes ?? []) {
					for (const t of glossaryRefs(n.text)) expect(GLOSSARY[t], `unknown term ${t}`).toBeDefined();
					expect(toPlain(n.text), `markup left in note ${n.id}`).not.toMatch(/\[\[|\]\]|\*\*/);
				}
				if (b.junction) expect(SECTIONS.find((x) => x.id === b.junction!.sideQuest)?.sideQuestOf).toBe(s.id);
			}
			expect(SECTIONS.find((x) => x.id === s.id)).toBeDefined();
		}
	);
	it('every main section ends with a trade-off beat (except intro and summary)', () => {
		for (const s of [contextLength, kvCache, quantization, speculative, batching]) {
			expect(s.beats.at(-1)?.id).toBe('tradeoff');
		}
	});
});
