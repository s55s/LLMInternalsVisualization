import type { SectionScript } from '$lib/player/types';

export const kvCache: SectionScript = {
	id: 'kv-cache',
	title: 'KV-cache',
	params: {
		view: 'embed',
		which: 'q',
		phase: 'scores',
		cacheMode: 'none',
		nCtx: 4096,
		batch: 1,
		cacheType: 'f16',
		promptSel: 128
	},
	beats: [
		{
			id: 'start',
			title: 'KV-cache',
			card: {
				kicker: 'Part 2 of 5',
				title: 'KV-cache',
				text: 'From token IDs to vectors, how attention works, and why storing keys and values saves so much work.',
				recap: 'Context length: every token of context costs time and memory.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'embeddings',
			title: 'From token IDs to vectors',
			state: { view: 'embed' },
			anim: 3.4,
			notes: [
				{
					id: 'e1',
					anchor: 'emb-matrix',
					text: 'Each token ID selects one row of a big table, the **embedding matrix**.',
					at: 0.1
				},
				{
					id: 'e1b',
					anchor: 'emb-matrix',
					text: 'That row is the token’s [[embedding]]: 2,048 numbers in Qwen3-1.7B. Colours show the real values: blue negative, orange positive.',
					provenance: 'measured'
				}
			],
			label: 'Embedding rows appearing one by one for the tokens of the sample sentence.'
		},
		{
			id: 'embedding-map',
			title: 'Similar words, similar vectors',
			state: { view: 'map' },
			anim: 2.2,
			notes: [
				{
					id: 'e2',
					anchor: 'emb-map',
					text: 'Squashed to 2D, related words land close together: animals, cities, numbers, colours, royalty.',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'layers',
			title: 'Into the layers',
			state: { view: 'layers' },
			anim: 2.0,
			notes: [
				{
					id: 'l1',
					anchor: 'stack',
					text: 'The vectors then flow through a stack of **layers**: 28 in Qwen3-1.7B. Every layer has the same structure, but its own learned weights.'
				},
				{
					id: 'l1b',
					anchor: 'stack',
					text: 'In each layer’s attention block, tokens exchange information. That is where the KV-cache lives, once per layer.'
				}
			]
		},
		{
			id: 'projection',
			title: 'A projection is a matrix multiplication',
			state: { view: 'matvec' },
			anim: 9.4,
			notes: [
				{
					id: 'q1',
					anchor: 'matvec',
					text: 'Each output number pairs every element of $x$ with one column of a learned matrix, multiplies the pairs and adds them up.',
					at: 0.1
				},
				{
					id: 'q1b',
					anchor: 'matvec',
					text: 'Doing that for every column turns the vector $x$ into a new vector $q$.'
				}
			]
		},
		{
			id: 'qkv',
			title: 'Query, key and value',
			state: { view: 'qkv3' },
			anim: 2.0,
			notes: [
				{
					id: 'q2',
					anchor: 'qkv',
					text: 'Three different matrices give three vectors per token: a [[query]], a [[key]] and a [[value]].'
				},
				{
					id: 'q3',
					text: 'Query: “what am I looking for?” Key: “what do I contain?” Value: “what I pass on”.'
				}
			]
		},
		{
			id: 'heads',
			title: 'Several heads at once',
			state: { view: 'heads' },
			anim: 2.8,
			notes: [
				{
					id: 'q4',
					anchor: 'heads',
					text: 'Each vector is cut into **heads**: smaller pieces that each run their own attention, in parallel.',
					provenance: 'computed'
				},
				{
					id: 'q5',
					anchor: 'heads',
					text: 'Qwen3-1.7B has 16 query heads but only 8 key/value heads: pairs of query heads share one ([[gqa|grouped-query attention]]).'
				},
				{ id: 'q6', text: 'Fewer key/value heads means a smaller cache: half the size here.' }
			]
		},
		{
			id: 'qkv-real',
			title: 'The real vectors',
			state: { view: 'qkv-real', which: 'q' },
			anim: 1.0,
			minHold: 6500,
			controls: ['which'],
			ghost: [
				{ at: 2.6, set: { which: 'k' }, control: 'which' },
				{ at: 5.0, set: { which: 'v' }, control: 'which' }
			],
			notes: [
				{
					id: 'r1',
					anchor: 'qkv-real',
					text: 'Here they are for our sentence: queries, then keys, then values, one row per token.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'attn-scores',
			title: 'Attention, step 1: compare',
			state: { view: 'attend', phase: 'scores' },
			anim: 4.4,
			notes: [
				{
					id: 'a1',
					anchor: 'attend',
					text: 'The newest token’s query is compared with every key, one by one: a [[attention|dot product]] gives a score.',
					at: 0.05
				},
				{ id: 'a1b', anchor: 'attend', text: 'A high score means “this earlier token is relevant to me”.' }
			]
		},
		{
			id: 'attn-softmax',
			title: 'Attention, step 2: softmax',
			state: { view: 'attend', phase: 'softmax' },
			anim: 4.4,
			notes: [
				{
					id: 'a2',
					anchor: 'attend',
					text: 'Softmax turns the scores into weights: all positive, adding up to 100%. Big scores get most of the weight.',
					at: 0.1,
					provenance: 'measured'
				}
			]
		},
		{
			id: 'attn-mix',
			title: 'Attention, step 3: mix the values',
			state: { view: 'attend', phase: 'mix' },
			anim: 4.4,
			notes: [
				{
					id: 'a3',
					anchor: 'attend',
					text: 'Each value vector is scaled by its weight and added up. The result is what this token “learned” from its context.',
					at: 0.1
				},
				{
					id: 'a3b',
					kind: 'key',
					text: 'To do this, the model needs the key and value of **every** earlier token.'
				}
			]
		},
		{
			id: 'no-cache',
			title: 'Generating without a cache',
			state: { view: 'gen', cacheMode: 'none' },
			anim: 4.8,
			notes: [
				{
					id: 'n1',
					anchor: 'kv-table',
					text: 'Without a cache, every new token recomputes the keys and values of all earlier tokens, in every layer.',
					at: 0.1
				},
				{
					id: 'n2',
					anchor: 'counter',
					text: 'The work piles up: generating $n$ tokens recomputes about $n^2/2$ rows.'
				}
			]
		},
		{
			id: 'insight',
			title: 'The past never changes',
			state: { view: 'gen', cacheMode: 'insight' },
			anim: 1.0,
			notes: [
				{
					id: 'i1',
					kind: 'key',
					text: 'Because of the causal mask, a token’s key and value never change once computed. So compute them once and **store** them.'
				}
			]
		},
		{
			id: 'with-cache',
			title: 'With a KV-cache',
			state: { view: 'gen', cacheMode: 'cache' },
			anim: 4.8,
			notes: [
				{
					id: 'c1',
					anchor: 'kv-table',
					text: 'With a [[kv-cache|KV-cache]], each step computes the new token only and appends its key and value.',
					at: 0.1
				},
				{ id: 'c2', anchor: 'counter', text: 'One new row per step instead of all of them.' }
			]
		},
		{
			id: 'measured',
			title: 'Measured: time per token',
			state: { view: 'measured' },
			anim: 1.4,
			controls: ['promptSel'],
			notes: [
				{
					id: 'm1',
					anchor: 'chart-latency',
					text: 'Without a cache, each token takes longer than the last. With the cache, the time per token stays nearly flat.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'measured-memory',
			title: 'Measured: what the cache costs',
			state: { view: 'memory' },
			anim: 1.4,
			notes: [
				{
					id: 'm2',
					anchor: 'chart-mem',
					text: 'The price is memory, and it grows with every token in the context.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'formula',
			title: 'How big does the cache get?',
			state: { view: 'formula' },
			anim: 5.0,
			minHold: 4000,
			controls: ['nCtx', 'batch', 'cacheType'],
			ghost: [
				{ at: 7.0, set: { nCtx: 32768 }, control: 'nCtx' },
				{ at: 9.5, set: { batch: 8 }, control: 'batch' }
			],
			notes: [
				{
					id: 'f1',
					anchor: 'formula',
					text: 'Multiply it out: keys and values, for every layer, KV head and number, in bytes, for every token.',
					at: 0.05,
					provenance: 'computed'
				},
				{
					id: 'f2',
					anchor: 'formula',
					text: 'Longer contexts and more simultaneous users multiply the total.'
				}
			]
		},
		{
			id: 'bigger-models',
			title: 'Bigger models, bigger caches',
			state: { view: 'refs' },
			anim: 1.6,
			notes: [
				{
					id: 'b1',
					anchor: 'refs',
					text: 'Larger models have more layers, so their cache per token is larger too.',
					provenance: 'computed'
				},
				{
					id: 'b2',
					text: 'For a 70B model the cache can outgrow the weights. Next: making every number smaller.'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: KV-cache',
			state: { view: 'tradeoff' },
			anim: 1.2,
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'The KV-cache trades a little memory for a lot less work. Every serious inference engine uses it.',
					provenance: 'measured'
				}
			]
		}
	]
};
