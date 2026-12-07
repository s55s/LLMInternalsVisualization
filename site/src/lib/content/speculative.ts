import type { SectionScript } from '$lib/player/types';

export const speculative: SectionScript = {
	id: 'speculative-decoding',
	title: 'Speculative decoding',
	params: {
		view: 'opportunity',
		scenario: 'all_accepted',
		category: 'predictable',
		target: 'qwen3-1.7b',
		mode: 'greedy',
		chart: 'speed'
	},
	beats: [
		{
			id: 'start',
			title: 'Speculative decoding',
			card: {
				kicker: 'Part 4 of 5',
				title: 'Speculative decoding',
				text: 'A small model guesses, a big model checks: faster tokens, the same output.',
				recap:
					'Quantization: fewer bits per number means less memory and faster tokens, at some cost in quality.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'opportunity',
			title: 'Idle compute during decode',
			state: { view: 'opportunity' },
			anim: 1.8,
			notes: [
				{
					id: 'o1',
					anchor: 'step-cost',
					text: 'Decode is [[memory-bound]]: each step is dominated by reading the weights.',
					provenance: 'measured'
				},
				{
					id: 'o1b',
					anchor: 'step-cost',
					text: 'So processing several tokens in one step costs barely more than processing one.'
				}
			]
		},
		{
			id: 'idea',
			title: 'Draft, then verify',
			state: { view: 'idea' },
			anim: 1.6,
			notes: [
				{
					id: 'i1',
					anchor: 'models',
					text: 'A small [[draft-model|draft model]] quickly guesses the next few tokens.'
				},
				{
					id: 'i2',
					anchor: 'models',
					text: 'The big [[target-model|target model]] checks all the guesses in a single pass.'
				}
			]
		},
		{
			id: 'all-accepted',
			title: 'Scenario: every guess accepted',
			state: { view: 'trace', scenario: 'all_accepted', mode: 'greedy' },
			// Note times follow the trace steps in SpecScene: drafts 0.9 s apart from 0.8 s, the target's pass
			// 2 s after the last recorded draft, the decision 3 s later and the committed tokens 3 s after that.
			// Here: verify 5.5 s, decide 8.5 s, commit 11.5 s.
			anim: 12.5,
			notes: [
				{
					id: 'a1',
					anchor: 'draft-lane',
					text: 'The draft proposes its guesses one after another.',
					at: 0.05
				},
				{
					id: 'a2',
					anchor: 'verify',
					text: 'The target checks all positions at once, and agrees with every guess.',
					at: 0.44,
					provenance: 'measured'
				},
				{
					id: 'a3',
					at: 0.92,
					text: 'All guesses are kept, plus one **bonus** token from the target itself: several tokens for the price of one step.'
				}
			]
		},
		{
			id: 'partial',
			title: 'Scenario: partial acceptance',
			state: { view: 'trace', scenario: 'partial' },
			// verify 3.7 s, decide 6.7 s, commit 9.7 s (see the first scenario)
			anim: 10.5,
			notes: [
				{
					id: 'p1',
					anchor: 'verify',
					text: 'Guesses are checked from left to right.',
					at: 0.36,
					provenance: 'measured'
				},
				{
					id: 'p2',
					at: 0.64,
					text: 'At the first disagreement, the remaining guesses are thrown away and the target’s own token is used instead.'
				},
				{
					id: 'p3',
					kind: 'key',
					text: 'The output is exactly what the target would have written on its own.'
				}
			]
		},
		{
			id: 'first-rejected',
			title: 'Scenario: the first guess is wrong',
			state: { view: 'trace', scenario: 'first_rejected' },
			// verify 2.8 s, decide 5.8 s, commit 8.8 s (see the first scenario)
			anim: 9.5,
			notes: [
				{
					id: 'f1',
					anchor: 'verify',
					text: 'Worst case: the very first guess is wrong.',
					at: 0.3,
					provenance: 'measured'
				},
				{
					id: 'f2',
					at: 0.93,
					text: 'The drafting was wasted, but the target pass still produces one correct token. Nothing is lost except time.'
				}
			]
		},
		{
			id: 'sampling',
			title: 'Scenario: random sampling',
			state: { view: 'trace', scenario: 'probabilistic_accept', mode: 'sampling' },
			// verify 3.7 s, decide 6.7 s, commit 9.7 s (see the first scenario)
			anim: 10.5,
			notes: [
				{
					id: 's1',
					anchor: 'verify',
					text: 'When the output is sampled randomly, a guess is accepted with probability $\\min(1, p/q)$.',
					at: 0.36,
					provenance: 'measured'
				},
				{
					id: 's2',
					text: '$p$ is how likely the target finds the token, $q$ how likely the draft found it. A random number decides.'
				},
				{
					id: 's3',
					text: 'This rule keeps the output statistically identical to sampling from the target alone.'
				}
			]
		},
		{
			id: 'speedup',
			title: 'Measured: how much faster?',
			state: { view: 'drivers', mode: 'greedy', chart: 'speed', category: 'predictable' },
			anim: 1.4,
			minHold: 3000,
			controls: ['category', 'target', 'mode'],
			ghost: [{ at: 4.0, set: { category: 'unpredictable' }, control: 'category' }],
			notes: [
				{
					id: 'd1',
					anchor: 'chart-speed',
					text: 'Speedup for predictable text, such as code or lists.',
					provenance: 'measured'
				},
				{
					id: 'd1b',
					anchor: 'chart-speed',
					text: 'For creative text, guesses fail more often, and the gain shrinks or turns into a loss.'
				}
			]
		},
		{
			id: 'acceptance',
			title: 'Measured: how often guesses are right',
			state: { view: 'drivers', chart: 'accept' },
			anim: 1.4,
			controls: ['category'],
			notes: [
				{
					id: 'd2',
					anchor: 'chart-accept',
					text: 'The longer the guess, the more likely one of its tokens is wrong. Too many draft tokens waste work.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'bigger-target',
			title: 'A bigger gap helps',
			state: { view: 'drivers', chart: 'speed', target: 'qwen3-4b', category: 'predictable' },
			anim: 1.4,
			controls: ['target'],
			notes: [
				{
					id: 'd3',
					anchor: 'chart-speed',
					text: 'With a bigger target (4B) each target step is more expensive, so successful guesses save more.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'memory',
			title: 'The memory cost',
			state: { view: 'memory', target: 'qwen3-1.7b' },
			anim: 1.4,
			notes: [
				{
					id: 'm1',
					anchor: 'mem',
					text: 'The draft model needs its own weights and its own KV-cache, on top of the target’s.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: speculative decoding',
			state: { view: 'tradeoff' },
			anim: 1.2,
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'Speculative decoding buys lower latency with extra memory, without changing the output.',
					provenance: 'measured'
				},
				{
					id: 't2',
					text: 'How much it buys depends on how predictable the text is, and on how much cheaper the draft is than the target.'
				}
			]
		}
	]
};
