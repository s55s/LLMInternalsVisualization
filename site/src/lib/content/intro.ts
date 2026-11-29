import type { SectionScript } from '$lib/player/types';

export const intro: SectionScript = {
	id: 'intro',
	title: 'Introduction',
	params: { view: 'welcome', tokens: 0 },
	beats: [
		{
			id: 'welcome',
			title: 'What happens when an LLM answers?',
			state: { view: 'welcome' },
			anim: 0.8,
			minHold: 2500,
			notes: [
				{
					id: 'w1',
					text: 'This tutorial opens up a small language model and **measures** what it costs to run it: how long you wait, and how much memory it needs.'
				},
				{
					id: 'w2',
					text: 'Every number you will see comes from real experiments on a desktop PC, and is labelled [[measured|Measured]], [[computed|Computed]] or [[inferred|Inferred]].',
					at: 0.8
				}
			],
			label: 'Title card: a visual, measured guide to LLM inference.'
		},
		{
			id: 'generate',
			title: 'One token at a time',
			state: { view: 'generate' },
			anim: 3.2,
			notes: [
				{
					id: 'g1',
					anchor: 'stream',
					text: 'A language model writes text one [[token]] at a time. Each new token is appended and the whole text is fed back in to predict the next one.'
				}
			],
			label: 'Tokens of a sentence appear one after another from a model box.'
		},
		{
			id: 'phases',
			title: 'Prefill, then decode',
			state: { view: 'timeline', annotate: false },
			anim: 2.4,
			notes: [
				{
					id: 'p1',
					anchor: 'prefill',
					text: '[[prefill|Prefill]]: the whole prompt is processed in one parallel pass. Lots of arithmetic, done once.'
				},
				{
					id: 'p2',
					anchor: 'decode',
					text: '[[decode|Decode]]: then one token per step. Every step re-reads all model weights from memory, so it is limited by memory speed, not arithmetic.',
					at: 0.7,
					provenance: 'measured'
				}
			],
			label: 'Measured timeline: one long prefill block followed by many short decode steps, for GPU and CPU.'
		},
		{
			id: 'latency',
			title: 'What “latency” means',
			state: { view: 'timeline', annotate: true },
			anim: 1.2,
			notes: [
				{
					id: 'l1',
					anchor: 'ttft',
					text: '[[ttft|Time to first token]] is how long you stare at an empty screen. [[itl|Inter-token latency]] is how fast the answer then streams in.'
				},
				{
					id: 'l2',
					kind: 'key',
					text: 'Prefill drives the wait for the first token; decode drives the streaming speed. The techniques in this tutorial target one or both.',
					at: 0.8
				}
			]
		},
		{
			id: 'memory',
			title: 'Where the memory goes',
			state: { view: 'memory' },
			anim: 1.4,
			notes: [
				{
					id: 'm1',
					anchor: 'mem-weights',
					text: 'Most memory holds the **weights**: about 1.7 billion numbers, 2 bytes each at 16-bit precision.'
				},
				{
					id: 'm2',
					anchor: 'mem-kv',
					text: 'The [[kv-cache|KV-cache]] grows with every token of context. At 1K tokens it is small, but it scales with context length and with the number of users.',
					at: 0.7
				}
			],
			label: 'Measured memory breakdown of the main model on the GPU: weights, KV-cache, compute buffers.'
		},
		{
			id: 'map',
			title: 'Five techniques, one trade-off',
			state: { view: 'map' },
			anim: 1.6,
			notes: [
				{
					id: 'mp1',
					text: 'Each technique moves you on the same two axes: **latency** and **memory**. Some win on both, most trade one for the other.'
				},
				{
					id: 'mp2',
					text: 'Charts use line style for provenance: solid = measured, thin = computed, dashed = inferred. Hover a badge for details.',
					at: 0.7
				}
			]
		},
		{
			id: 'start',
			title: 'Choose how to watch',
			state: { view: 'start' },
			anim: 0.6,
			minHold: 2000,
			notes: [
				{
					id: 's1',
					text: '**Explore** at your own pace and play with the settings, or sit back in **Cinematic** mode. Both use the same screens; you can switch at any time.'
				}
			]
		}
	]
};
