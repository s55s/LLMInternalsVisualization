import type { SectionScript } from '$lib/player/types';

export const intro: SectionScript = {
	id: 'intro',
	title: 'Introduction',
	params: { view: 'welcome', annotate: false },
	beats: [
		{
			id: 'welcome',
			title: 'What happens when an LLM answers?',
			state: { view: 'welcome' },
			anim: 1.0,
			notes: [
				{
					id: 'w1',
					text: 'This tutorial opens up a small language model, **Qwen3-1.7B**, and shows what it costs to run, based on real measurements: how long you wait, and how much memory it needs. Where another model is used, the text says so.'
				},
				{
					id: 'w2',
					text: 'Every number comes from real experiments on a desktop PC, and is labelled [[measured|Measured]], [[computed|Computed]] or [[inferred|Inferred]].'
				}
			],
			label: 'Title card: a visual, measured guide to LLM inference.'
		},
		{
			id: 'latency',
			title: 'How long you wait',
			state: { view: 'generate' },
			anim: 6.4,
			notes: [
				{
					id: 'l1',
					anchor: 'stream',
					text: 'When you ask a model something, you first wait for the answer to start: the [[ttft|time to first token]].',
					at: 0.02
				},
				{
					id: 'l2',
					anchor: 'stream',
					text: 'Then it streams in [[token]] by token. The gap between tokens is the [[itl|time per token]].'
				},
				{
					id: 'l3',
					anchor: 'model',
					text: 'That is because the model writes one token at a time: each new token is appended, and the whole text is fed back in to predict the next.'
				}
			],
			label: 'A short wait, then the tokens of a sentence appear one after another from a model box.'
		},
		{
			id: 'phases',
			title: 'Where the wait comes from',
			state: { view: 'timeline', annotate: true },
			anim: 3.6,
			notes: [
				{
					id: 'p1',
					anchor: 'prefill',
					text: '[[prefill|Prefill]] processes the whole prompt in one parallel pass: that is your time to first token.',
					at: 0.1
				},
				{
					id: 'p2',
					anchor: 'decode',
					text: '[[decode|Decode]] then produces one token per step, re-reading all the model’s weights each time: that is the time per token.',
					provenance: 'measured'
				},
				{
					id: 'p3',
					kind: 'key',
					text: 'Every technique in this tutorial targets one or both of these.'
				}
			],
			label:
				'Measured timeline for GPU and CPU: one long prefill block (the time to first token) followed by many short decode steps (the time per token).'
		},
		{
			id: 'memory',
			title: 'Where the memory goes',
			state: { view: 'memory' },
			anim: 1.8,
			notes: [
				{
					id: 'm1',
					anchor: 'mem-weights',
					text: 'Most memory holds the **weights**: 1.7 billion numbers, 2 bytes each.'
				},
				{
					id: 'm2',
					anchor: 'mem-kv',
					text: 'The [[kv-cache|KV-cache]] grows with every token of context, and with every simultaneous user.'
				}
			],
			label: 'Measured memory breakdown of the main model on the GPU: weights, KV-cache, compute buffers.'
		},
		{
			id: 'map',
			title: 'Five techniques, one trade-off',
			state: { view: 'map' },
			anim: 2.0,
			notes: [
				{
					id: 'mp1',
					text: 'Each technique moves you on the same two axes: **latency** and **memory**.'
				},
				{
					id: 'mp2',
					text: 'In charts, solid lines are measured, thin lines computed, dashed lines inferred.'
				}
			]
		},
		{
			id: 'start',
			title: 'Choose how to watch',
			state: { view: 'start' },
			anim: 0.8,
			notes: [
				{
					id: 's1',
					text: '**Explore** at your own pace, or sit back in **Cinematic** mode. You can switch at any time.'
				}
			]
		}
	]
};
