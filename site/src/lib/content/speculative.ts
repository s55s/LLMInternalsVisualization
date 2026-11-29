import type { SectionScript } from '$lib/player/types';

export const speculative: SectionScript = {
	id: 'speculative-decoding',
	title: 'Speculative decoding',
	params: {
		view: 'opportunity',
		scenario: 'all_accepted',
		category: 'predictable',
		target: 'qwen3-1.7b',
		mode: 'greedy'
	},
	beats: [
		{
			id: 'opportunity',
			title: 'Idle compute during decode',
			state: { view: 'opportunity' },
			anim: 1.4,
			notes: [
				{
					id: 'o1',
					anchor: 'step-cost',
					text: 'Decode is [[memory-bound]]: each step is dominated by reading the weights. Processing several tokens in one step costs barely more than processing one.',
					provenance: 'measured'
				},
				{
					id: 'o2',
					at: 0.75,
					kind: 'key',
					text: 'So if we had good guesses for the next few tokens, the big model could check them all at once.'
				}
			]
		},
		{
			id: 'idea',
			title: 'Draft, then verify',
			state: { view: 'idea' },
			anim: 1.4,
			notes: [
				{
					id: 'i1',
					anchor: 'models',
					text: 'A small [[draft-model|draft model]] (Qwen3-0.6B) quickly guesses $k$ tokens. The [[target-model|target model]] (Qwen3-1.7B) verifies all $k$ in a single forward pass. Both share the same tokenizer.'
				}
			]
		},
		{
			id: 'all-accepted',
			title: 'Scenario: every guess accepted',
			state: { view: 'trace', scenario: 'all_accepted', mode: 'greedy' },
			anim: 4.4,
			minHold: 3000,
			notes: [
				{
					id: 'a1',
					anchor: 'draft-lane',
					text: 'The draft proposes its tokens one after another. Cheap: the draft is about 3× smaller.'
				},
				{
					id: 'a2',
					anchor: 'verify',
					at: 0.65,
					text: 'The target agrees with every guess, so all are kept, plus one **bonus** token from the target’s own prediction at the end. Several tokens for the price of one target step.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'partial',
			title: 'Scenario: partial acceptance',
			state: { view: 'trace', scenario: 'partial' },
			anim: 4.4,
			minHold: 3000,
			notes: [
				{
					id: 'p1',
					anchor: 'verify',
					text: 'Guesses are checked left to right. At the first disagreement the rest are thrown away and the target’s own token is used instead. The output is exactly what the target would have produced alone.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'first-rejected',
			title: 'Scenario: the first guess is wrong',
			state: { view: 'trace', scenario: 'first_rejected' },
			anim: 4.4,
			minHold: 3000,
			notes: [
				{
					id: 'f1',
					anchor: 'verify',
					text: 'Worst case: the very first guess is rejected. The draft’s work is wasted, but the target pass still yields one correct token, so we are only slower by the cost of drafting.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'sampling',
			title: 'Scenario: sampling (probabilistic acceptance)',
			state: { view: 'trace', scenario: 'probabilistic_accept', mode: 'sampling' },
			anim: 4.4,
			minHold: 4500,
			notes: [
				{
					id: 's1',
					anchor: 'verify',
					text: 'With random sampling a draft token is accepted with probability $\\min(1, p/q)$: $p$ from the target, $q$ from the draft. Here the target likes the token less than the draft did, yet the random draw $r$ still accepted it.',
					provenance: 'measured'
				},
				{
					id: 's2',
					at: 0.75,
					text: 'On rejection, the replacement is sampled from the leftover distribution $\\max(0, p - q)$. Together this guarantees the output follows the target’s distribution exactly.'
				}
			]
		},
		{
			id: 'drivers',
			title: 'What decides the speedup',
			state: { view: 'drivers', mode: 'greedy' },
			anim: 1.2,
			minHold: 6000,
			controls: ['category', 'target', 'mode'],
			ghost: [
				{ at: 2.0, set: { category: 'unpredictable' }, control: 'category' },
				{ at: 4.0, set: { target: 'qwen3-4b' }, control: 'target' }
			],
			notes: [
				{
					id: 'd1',
					anchor: 'chart-speed',
					text: 'Predictable text (code, lists) is accepted far more often than creative text, so the speedup depends on the content. Too many draft tokens waste work when acceptance is low.',
					provenance: 'measured'
				},
				{
					id: 'd2',
					at: 0.7,
					text: 'A bigger gap between draft and target size gives a bigger win: compare the 1.7B and the 4B target.'
				}
			]
		},
		{
			id: 'memory',
			title: 'The memory cost',
			state: { view: 'memory' },
			anim: 1.2,
			notes: [
				{
					id: 'm1',
					anchor: 'mem',
					text: 'The draft model needs its own weights and its own KV-cache, in addition to the target’s.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: speculative decoding',
			state: { view: 'tradeoff' },
			anim: 1.0,
			minHold: 4500,
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'Speculative decoding buys lower latency with extra memory, and the output is unchanged. How much it buys depends on how predictable the text is.',
					provenance: 'measured'
				}
			]
		}
	]
};
