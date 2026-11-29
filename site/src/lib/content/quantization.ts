import type { SectionScript } from '$lib/player/types';

export const quantization: SectionScript = {
	id: 'quantization',
	title: 'Quantization',
	params: { view: 'bytes', bits: 8, block: 'typical', scaleMode: 'block', depth: 512, kvCtx: 16384 },
	beats: [
		{
			id: 'bytes',
			title: 'Fewer bytes per number',
			state: { view: 'bytes' },
			anim: 1.6,
			notes: [
				{
					id: 'b1',
					anchor: 'bytes',
					text: 'A 16-bit float takes 2 bytes. [[quantization|Quantization]] stores each weight as an 8-bit (INT8) or 4-bit (INT4) integer instead, plus a little bookkeeping.'
				},
				{
					id: 'b2',
					anchor: 'sizes',
					at: 0.7,
					text: 'The measured model files shrink accordingly.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'interval',
			title: 'Mapping an interval onto a grid',
			state: { view: 'interval', bits: 8, block: 'typical', scaleMode: 'block' },
			anim: 2.4,
			minHold: 4500,
			controls: ['bits'],
			ghost: [{ at: 3.6, set: { bits: 4 }, control: 'bits' }],
			notes: [
				{
					id: 'i1',
					anchor: 'numberline',
					text: 'These are 32 real weights of Qwen3-1.7B. Their range is mapped onto a grid of integers; the step between levels is the [[scale]]. Each weight then **snaps** to the nearest level.',
					provenance: 'computed'
				},
				{
					id: 'i2',
					at: 0.75,
					text: 'INT8 has 255 levels, so the snapping error is tiny. INT4 has only 16: the grid is coarse and the errors grow visibly.'
				}
			]
		},
		{
			id: 'blocks',
			title: 'Why small blocks?',
			state: { view: 'interval', bits: 4, block: 'outlier', scaleMode: 'tensor' },
			anim: 2.0,
			minHold: 4500,
			controls: ['scaleMode'],
			ghost: [{ at: 3.2, set: { scaleMode: 'block' }, control: 'scaleMode' }],
			notes: [
				{
					id: 'k1',
					anchor: 'numberline',
					text: 'One scale for the whole tensor must cover its single largest weight, so most weights crowd into a few levels near zero.'
				},
				{
					id: 'k2',
					at: 0.7,
					text: 'Q8_0 and Q4_0 give every [[block]] of 32 weights its own 16-bit scale, so an outlier only costs precision in its own block. Overhead: 8.5 and 4.5 bits per weight.',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'compute',
			title: 'How the arithmetic changes',
			state: { view: 'compute' },
			anim: 2.4,
			notes: [
				{
					id: 'c1',
					anchor: 'matmul',
					text: 'Weights stay packed in memory. Inside the matrix multiplication each block is expanded on the fly, integer × scale, and multiplied with the activations. On the CPU, activations are quantized to INT8 too so the dot products run on integer instructions.'
				},
				{
					id: 'c2',
					kind: 'key',
					at: 0.75,
					text: '[[decode|Decode]] is [[memory-bound]]: every token reads all weights once. Fewer bytes to read means faster tokens, even though there is extra unpacking work.'
				}
			]
		},
		{
			id: 'measured',
			title: 'Measured: speed, memory, quality',
			state: { view: 'measured', depth: 512 },
			anim: 1.2,
			minHold: 6000,
			controls: ['depth'],
			notes: [
				{
					id: 'm1',
					anchor: 'chart-speed',
					text: 'Decode speed rises as the weights shrink. Prefill, which is limited by arithmetic, benefits less or can even slow down from the unpacking.',
					provenance: 'measured'
				},
				{
					id: 'm2',
					anchor: 'quality',
					at: 0.7,
					text: 'Quality: [[perplexity]] on WikiText-2 and [[kl-divergence|KL divergence]] from the 16-bit model. INT8 is nearly lossless; INT4 costs noticeably more.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'kv-quant',
			title: 'Quantizing the KV-cache',
			state: { view: 'kvq' },
			anim: 1.2,
			minHold: 4000,
			notes: [
				{
					id: 'q1',
					anchor: 'kvq',
					text: 'The same trick works for the [[kv-cache|KV-cache]]: an 8-bit cache halves its memory at long contexts. Speed changes depend on the hardware.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'sq-rtn',
			title: 'Side-quest: RTN vs. calibrated',
			state: { view: 'measured' },
			anim: 0.4,
			minHold: 1800,
			junction: { sideQuest: 'rtn-vs-calibrated' },
			notes: [
				{
					id: 's1',
					text: 'Can we round smarter? The optional side-quest compares plain rounding with calibrated quantization.'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: quantization',
			state: { view: 'tradeoff' },
			anim: 1.0,
			minHold: 4500,
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'Quantization usually wins on both axes: less memory **and** lower latency, paid for in quality. The marker size shows the KL divergence.',
					provenance: 'measured'
				}
			]
		}
	]
};
