import type { SectionScript } from '$lib/player/types';

export const quantization: SectionScript = {
	id: 'quantization',
	title: 'Quantization',
	params: {
		view: 'bytes',
		bits: 8,
		block: 'typical',
		scaleMode: 'block',
		panel: 'decode',
		depth: 512,
		kvCtx: 16384
	},
	beats: [
		{
			id: 'start',
			title: 'Quantization',
			card: {
				kicker: 'Part 3 of 5',
				title: 'Quantization',
				text: 'Storing every number in fewer bits: what it saves, how it is computed with, and what it costs.',
				recap: 'KV-cache: keeping past keys and values saves work, but the cache grows with every token.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'bytes',
			title: 'Fewer bits per number',
			state: { view: 'bytes' },
			anim: 2.0,
			notes: [
				{
					id: 'b1',
					anchor: 'bytes',
					text: 'Every weight is a number. In 16-bit format each one takes 2 bytes.'
				},
				{
					id: 'b1b',
					anchor: 'bytes',
					text: '[[quantization|Quantization]] stores it in 8 or even 4 bits instead.'
				}
			]
		},
		{
			id: 'sizes',
			title: 'Smaller model files',
			state: { view: 'sizes' },
			anim: 1.6,
			notes: [
				{
					id: 'b2',
					anchor: 'sizes',
					text: 'The measured model files shrink accordingly: from 3.4 GB down to about 1 GB.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'interval',
			title: 'Mapping a range onto a grid',
			state: { view: 'interval', bits: 8, block: 'typical', scaleMode: 'block' },
			anim: 3.2,
			controls: ['bits'],
			notes: [
				{
					id: 'i1',
					anchor: 'numberline',
					text: 'These dots are 32 real weights of Qwen3-1.7B, on a number line.',
					at: 0.05,
					provenance: 'computed'
				},
				{
					id: 'i1b',
					anchor: 'numberline',
					text: 'Their range is divided into equal steps. The step size is the [[scale]]. Each weight snaps to the nearest step.'
				},
				{
					id: 'i1c',
					text: 'With 8 bits there are 255 steps, so the rounding error (red) is tiny: it doesn’t even show up on the chart.'
				}
			]
		},
		{
			id: 'interval-int4',
			title: 'Only 16 steps with 4 bits',
			state: { view: 'interval', bits: 4, block: 'typical', scaleMode: 'block' },
			anim: 3.2,
			controls: ['bits'],
			notes: [
				{
					id: 'i2',
					anchor: 'numberline',
					text: 'With 4 bits there are only 16 steps. The grid is coarse and the errors grow visibly.'
				}
			]
		},
		{
			id: 'outlier-tensor',
			title: 'One outlier can ruin the grid',
			state: { view: 'interval', bits: 4, block: 'outlier', scaleMode: 'tensor' },
			anim: 3.2,
			controls: ['scaleMode'],
			notes: [
				{
					id: 'k1',
					anchor: 'numberline',
					text: 'If one scale has to cover the whole matrix, it must reach its single largest weight.'
				},
				{
					id: 'k1b',
					anchor: 'numberline',
					text: 'Then most weights crowd into a few steps near zero, and precision is lost.'
				}
			]
		},
		{
			id: 'outlier-block',
			title: 'Small blocks, own scales',
			state: { view: 'interval', bits: 4, block: 'outlier', scaleMode: 'block' },
			anim: 3.2,
			controls: ['scaleMode'],
			notes: [
				{
					id: 'k2',
					anchor: 'numberline',
					text: 'Instead, every [[block]] of 32 weights gets its own scale, so an outlier only affects its own block.'
				},
				{
					id: 'k2b',
					text: 'The cost: one 16-bit scale per 32 weights, so INT4 really uses 4.5 bits per weight.',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'compute',
			title: 'Computing with quantized weights',
			state: { view: 'compute' },
			anim: 7.6,
			notes: [
				{
					id: 'c1',
					anchor: 'flow',
					text: 'The weights stay packed in memory. During the multiplication each one is unpacked on the fly: integer × scale.',
					at: 0.05
				},
				{
					id: 'c1b',
					anchor: 'matmul',
					text: 'Then it is multiplied with the activation and added to the running sum, exactly as before.'
				}
			]
		},
		{
			id: 'memory-bound',
			title: 'Why smaller is faster',
			state: { view: 'compute' },
			anim: 0.6,
			notes: [
				{
					id: 'c2',
					kind: 'key',
					text: 'Generating a token reads every weight once. Reading is the bottleneck ([[memory-bound]]), so fewer bytes means faster tokens.'
				}
			]
		},
		{
			id: 'measured-decode',
			title: 'Measured: generation speed',
			state: { view: 'measured', panel: 'decode' },
			anim: 1.4,
			controls: ['depth'],
			notes: [
				{
					id: 'm1',
					anchor: 'chart-speed',
					text: 'Decode speed rises as the weights shrink.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'measured-prefill',
			title: 'Measured: prompt processing',
			state: { view: 'measured', panel: 'prefill' },
			anim: 1.4,
			notes: [
				{
					id: 'm1b',
					anchor: 'chart-prefill',
					text: 'Prefill is limited by arithmetic, not memory. On the GPU it gains nothing, and the unpacking even slows it down. This CPU computes faster with small integers than with 16-bit numbers, so there prefill speeds up too.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'measured-quality',
			title: 'Measured: what it costs in quality',
			state: { view: 'measured', panel: 'quality' },
			anim: 1.4,
			notes: [
				{
					id: 'm2',
					anchor: 'quality',
					text: 'Quality is measured as [[perplexity]] and as [[kl-divergence|KL divergence]] from the 16-bit model.',
					provenance: 'measured'
				},
				{ id: 'm2b', anchor: 'quality', text: 'INT8 is nearly lossless. INT4 costs noticeably more.' }
			]
		},
		{
			id: 'kv-quant',
			title: 'Quantizing the KV-cache',
			state: { view: 'kvq' },
			anim: 1.4,
			notes: [
				{
					id: 'q1',
					anchor: 'kvq',
					text: 'The same trick works for the [[kv-cache|KV-cache]]: an 8-bit cache roughly halves its memory.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'sq-rtn',
			title: 'Side-quest: RTN vs. calibrated',
			state: { view: 'measured', panel: 'quality' },
			anim: 0.4,
			minHold: 1800,
			junction: { sideQuest: 'rtn-vs-calibrated' },
			notes: [{ id: 's1', text: 'Can we round more cleverly? The optional side-quest shows how.' }]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: quantization',
			state: { view: 'tradeoff' },
			anim: 1.2,
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'Quantization usually wins on both axes: less memory **and** lower latency, paid for in quality.',
					provenance: 'measured'
				},
				{ id: 't2', text: 'Bigger markers mean more quality loss (KL divergence).' }
			]
		}
	]
};
