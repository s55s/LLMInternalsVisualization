import type { SectionScript } from '$lib/player/types';

export const summary: SectionScript = {
	id: 'summary',
	title: 'The trade-off map',
	params: { view: 'map', focus: '' },
	beats: [
		{
			id: 'start',
			title: 'The trade-off map',
			card: {
				kicker: 'Wrap-up',
				title: 'The trade-off map',
				text: 'All five techniques side by side.',
				recap: 'Batching: grouping requests serves more users per GPU; continuous batching wastes the least.'
			},
			anim: 1.0,
			minHold: 4500
		},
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
					text: 'Each point shows what one technique does to latency and memory, **compared with not using it**.',
					provenance: 'measured'
				},
				{
					id: 'm2',
					at: 0.7,
					text: 'Lower-left is better on both axes. Quantization moves there; a long context pushes the other way.'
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
					text: 'Real deployments combine these techniques. The effects do not simply multiply, and combinations were **not measured** here.',
					provenance: 'inferred'
				},
				{ id: 'c2', at: 0.7, text: 'Click any point to jump back to its section. Thanks for watching!' }
			]
		}
	]
};
