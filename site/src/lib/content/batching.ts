import type { SectionScript } from '$lib/player/types';

export const batching: SectionScript = {
	id: 'batching',
	title: 'Batching',
	params: { view: 'why', technique: 'static', load: 2, batch: 8, metric: 'e2e' },
	beats: [
		{
			id: 'why',
			title: 'Why batch at all?',
			state: { view: 'why' },
			anim: 1.4,
			minHold: 4500,
			notes: [
				{
					id: 'w1',
					anchor: 'chart-batch',
					text: 'Advancing several sequences together reads the weights once for all of them. Total throughput climbs with the [[batch]] size while each sequence slows down only a little, until the hardware saturates.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'stream',
			title: 'A stream of requests',
			state: { view: 'stream' },
			anim: 1.6,
			notes: [
				{
					id: 's1',
					anchor: 'stream',
					text: 'Real traffic is a stream: requests arrive at random times with very different prompt and answer lengths. How we group them decides latency, throughput and memory.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'static',
			title: 'Static batching',
			state: { view: 'gantt', technique: 'static' },
			anim: 5.0,
			minHold: 3000,
			notes: [
				{
					id: 'st1',
					anchor: 'gantt',
					text: '**Static**: wait until a full batch of requests is queued, then run it to completion. Short prompts are [[padding|padded]] to the longest one and every sequence runs as long as the longest answer.',
					provenance: 'measured'
				},
				{
					id: 'st2',
					at: 0.7,
					text: 'Hatched = padding: real compute and memory spent on nothing. Early arrivals wait for the batch to fill.'
				}
			]
		},
		{
			id: 'dynamic',
			title: 'Dynamic batching',
			state: { view: 'gantt', technique: 'dynamic' },
			anim: 5.0,
			minHold: 2500,
			notes: [
				{
					id: 'd1',
					anchor: 'gantt',
					text: '**Dynamic**: dispatch when the batch is full *or* the oldest request has waited a few milliseconds. Less waiting at low load, but still padded and still run to completion.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'ragged',
			title: 'Ragged batching',
			state: { view: 'gantt', technique: 'ragged' },
			anim: 5.0,
			minHold: 2500,
			notes: [
				{
					id: 'r1',
					anchor: 'gantt',
					text: '**[[ragged|Ragged]]** batching drops the padding: sequences of different lengths are packed back to back and each stops at its own length. The waste disappears, but a finished slot still idles until the whole batch is done.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'continuous',
			title: 'Continuous batching',
			state: { view: 'gantt', technique: 'continuous' },
			anim: 5.0,
			minHold: 3000,
			notes: [
				{
					id: 'c1',
					anchor: 'gantt',
					text: '**[[continuous-batching|Continuous]]** batching admits new requests at every decode step: a finished slot is refilled immediately. No padding, no idle slots, the shortest waits.',
					provenance: 'measured'
				},
				{
					id: 'c2',
					at: 0.75,
					kind: 'key',
					text: 'This is what modern inference servers do (vLLM, TGI, llama.cpp’s server).'
				}
			]
		},
		{
			id: 'compare',
			title: 'Compare the four',
			state: { view: 'compare' },
			anim: 1.2,
			minHold: 6000,
			controls: ['load', 'batch'],
			ghost: [
				{ at: 2.0, set: { load: 0.5 }, control: 'load' },
				{ at: 4.0, set: { load: 4 }, control: 'load' }
			],
			notes: [
				{
					id: 'm1',
					anchor: 'compare',
					text: 'Measured on the same request trace. Under light load the differences are small; under heavy load continuous batching keeps latency low while the others queue up.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: batching',
			state: { view: 'tradeoff' },
			anim: 1.0,
			minHold: 4500,
			controls: ['metric'],
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'Batching mostly buys **throughput**: more users per GPU. Padding wastes memory and compute; ragged and continuous batching keep memory proportional to the real tokens.',
					provenance: 'measured'
				}
			]
		}
	]
};
