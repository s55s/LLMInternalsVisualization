import type { SectionScript } from '$lib/player/types';

export const batching: SectionScript = {
	id: 'batching',
	title: 'Batching',
	params: { view: 'why', technique: 'static', load: 2, batch: 8, metric: 'e2e', cols: 'latency' },
	beats: [
		{
			id: 'start',
			title: 'Batching',
			card: {
				kicker: 'Part 5 of 5',
				title: 'Batching',
				text: 'Serving many users at once: how requests are grouped, and what each way costs.',
				recap:
					'Speculative decoding: idle compute can check guesses, and buy lower latency with a little memory.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'why',
			title: 'Why batch at all?',
			state: { view: 'why' },
			anim: 1.6,
			notes: [
				{
					id: 'w1',
					anchor: 'chart-batch',
					text: 'A [[batch]] advances several sequences in the same step, reading the weights once for all of them.',
					provenance: 'measured'
				},
				{
					id: 'w2',
					anchor: 'chart-batch',
					text: 'Total throughput climbs with the batch size. Each sequence slows down too: only a little for small batches, clearly for large ones.'
				}
			]
		},
		{
			id: 'stream',
			title: 'A stream of requests',
			state: { view: 'stream' },
			anim: 4.0,
			notes: [
				{
					id: 's1',
					anchor: 'stream',
					text: 'Real traffic is a stream: requests arrive at random times, with very different lengths.',
					provenance: 'measured'
				},
				{ id: 's2', text: 'How we group them decides waiting time, throughput and memory.' }
			]
		},
		{
			id: 'static',
			title: 'Static batching',
			state: { view: 'gantt', technique: 'static' },
			anim: 9.6,
			notes: [
				{
					id: 'st1',
					anchor: 'gantt',
					text: '**Static**: wait until the batch is full, then run it to completion.',
					at: 0.05,
					provenance: 'measured'
				},
				{
					id: 'st2',
					anchor: 'gantt',
					text: 'Short requests are [[padding|padded]] to the longest one (hatched): real work spent on nothing.'
				},
				{ id: 'st3', text: 'Early arrivals have to wait until the batch fills up.' }
			]
		},
		{
			id: 'dynamic',
			title: 'Dynamic batching',
			state: { view: 'gantt', technique: 'dynamic' },
			anim: 9.6,
			notes: [
				{
					id: 'd1',
					anchor: 'gantt',
					text: '**Dynamic**: start when the batch is full *or* the oldest request has waited a few milliseconds.',
					at: 0.05,
					provenance: 'measured'
				},
				{
					id: 'd2',
					text: 'Much less waiting when traffic is light. Under heavy load the batches fill anyway, so it behaves like static: still padded, still run to completion.'
				}
			]
		},
		{
			id: 'ragged',
			title: 'Ragged batching',
			state: { view: 'gantt', technique: 'ragged' },
			anim: 9.6,
			notes: [
				{
					id: 'r1',
					anchor: 'gantt',
					text: '**[[ragged|Ragged]]**: no padding. Sequences of different lengths are packed together, and each stops at its own length.',
					at: 0.05,
					provenance: 'measured'
				},
				{
					id: 'r2',
					text: 'The waste disappears, but a finished slot still sits idle until the whole batch is done.'
				}
			]
		},
		{
			id: 'continuous',
			title: 'Continuous batching',
			state: { view: 'gantt', technique: 'continuous' },
			anim: 9.6,
			notes: [
				{
					id: 'c1',
					anchor: 'gantt',
					text: '**[[continuous-batching|Continuous]]**: new requests join at every step, so a free slot is refilled immediately.',
					at: 0.05,
					provenance: 'measured'
				},
				{ id: 'c2', text: 'No padding, no idle slots, the shortest waits.' },
				{
					id: 'c3',
					kind: 'key',
					text: 'This is what modern inference servers do (vLLM, TGI, llama.cpp’s server).'
				}
			]
		},
		{
			id: 'compare-latency',
			title: 'Compare: waiting time',
			state: { view: 'compare', cols: 'latency' },
			anim: 1.8,
			controls: ['load', 'batch'],
			notes: [
				{
					id: 'm1',
					anchor: 'compare',
					text: 'All four on the same request stream: how long users wait.',
					provenance: 'measured'
				},
				{
					id: 'm2',
					text: 'Continuous batching keeps the wait shortest. With static and dynamic batching, everyone waits for the slowest request in their batch.'
				}
			]
		},
		{
			id: 'compare-cost',
			title: 'Compare: throughput and memory',
			state: { view: 'compare', cols: 'cost' },
			anim: 1.8,
			controls: ['load', 'batch'],
			notes: [
				{
					id: 'm3',
					anchor: 'compare',
					text: 'Padding wastes compute and reserves memory for tokens that carry no information.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: batching',
			state: { view: 'tradeoff' },
			anim: 1.2,
			controls: ['metric'],
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'Batching mostly buys **throughput**: more users per GPU.',
					provenance: 'measured'
				},
				{ id: 't2', text: 'Ragged and continuous batching keep memory proportional to the real tokens.' }
			]
		}
	]
};
