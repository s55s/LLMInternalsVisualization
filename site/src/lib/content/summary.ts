import type { SectionScript } from '$lib/player/types';

export const summary: SectionScript = {
	id: 'summary',
	title: 'The trade-off map',
	params: { view: 'map', focus: '' },
	beats: [
		{
			id: 'map',
			title: 'Everything on one map',
			state: { view: 'map' },
			anim: 2.0,
			minHold: 6000,
			notes: [
				{
					id: 'm1',
					anchor: 'map',
					text: 'Each point shows what one technique does to latency and memory **compared with not using it**, measured in its own experiment. Lower-left is better on both axes.',
					provenance: 'measured'
				},
				{
					id: 'm2',
					at: 0.7,
					text: 'Quantization moves down and to the left; the KV-cache trades memory for latency, and so does speculative decoding when the text is predictable; a long context pushes up and to the right.'
				}
			]
		},
		{
			id: 'combine',
			title: 'Combining techniques',
			state: { view: 'map', focus: 'combine' },
			anim: 1.0,
			minHold: 5000,
			notes: [
				{
					id: 'c1',
					kind: 'key',
					text: 'Real deployments stack these: a quantized model with a quantized KV-cache, continuous batching and sometimes a draft model. The effects do not simply multiply, and combinations were **not measured** here.',
					provenance: 'inferred'
				},
				{ id: 'c2', at: 0.7, text: 'Click any point to jump back to its section. Thanks for watching!' }
			]
		}
	]
};
