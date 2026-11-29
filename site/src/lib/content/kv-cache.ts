import type { SectionScript } from '$lib/player/types';

export const kvCache: SectionScript = {
	id: 'kv-cache',
	title: 'KV-cache',
	params: { view: 'embed', cacheMode: 'none', nCtx: 4096, batch: 1, cacheType: 'f16', promptSel: 128 },
	beats: [
		{
			id: 'embeddings',
			title: 'From token IDs to vectors',
			state: { view: 'embed' },
			anim: 1.8,
			notes: [
				{
					id: 'e1',
					anchor: 'emb-matrix',
					text: 'Each token ID selects one row of the **embedding matrix**: a list of 2,048 numbers, the token’s [[embedding]]. Shown here: the first 64 numbers of each row, real values from Qwen3-1.7B.',
					provenance: 'measured'
				},
				{
					id: 'e2',
					anchor: 'emb-map',
					at: 0.75,
					text: 'Squashed to 2D, related words sit close together: cities, colours, numbers, animals and verbs each form their own group. Meaning is encoded as direction in this space.'
				}
			],
			label: 'Embedding vectors of the sample sentence as colored strips, and a 2D map of word embeddings.'
		},
		{
			id: 'layers',
			title: 'Into the layers',
			state: { view: 'layers' },
			anim: 1.6,
			notes: [
				{
					id: 'l1',
					anchor: 'stack',
					text: 'The vectors flow through 28 identical **layers**. Each layer has an attention block, where tokens exchange information, and a feed-forward block, where each token is processed on its own.'
				},
				{
					id: 'l2',
					at: 0.7,
					text: 'The KV-cache lives inside every attention block, so its size is multiplied by the number of layers.'
				}
			]
		},
		{
			id: 'qkv',
			title: 'Query, key and value',
			state: { view: 'qkv' },
			anim: 1.8,
			notes: [
				{
					id: 'q1',
					anchor: 'qkv',
					text: 'In each attention block, every token vector $x$ is multiplied by three learned matrices: $q = x W_Q$, $k = x W_K$, $v = x W_V$. A [[query]] asks “what am I looking for?”, a [[key]] says “what do I contain?”, a [[value]] is “what I pass on”.'
				},
				{
					id: 'q2',
					at: 0.75,
					text: 'Qwen3 uses [[gqa|grouped-query attention]]: 16 query heads share 8 key/value heads, which halves the cache. Positions enter by rotating $q$ and $k$ ([[rope|RoPE]]).',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'attention',
			title: 'Attention: scores, softmax, mix',
			state: { view: 'attend' },
			anim: 2.6,
			notes: [
				{
					id: 'a1',
					anchor: 'scores',
					text: 'The newest token’s query is compared with the key of every earlier token: score $= q \\cdot k / \\sqrt{d}$. Softmax turns the scores into weights that sum to 1.'
				},
				{
					id: 'a2',
					anchor: 'mix',
					at: 0.7,
					text: 'The output is the weighted mix of the values. Weights shown are the real ones from layer 14; scores are their logarithms (softmax is invariant to a shift).',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'no-cache',
			title: 'Generating without a cache',
			state: { view: 'gen', cacheMode: 'none' },
			anim: 4.2,
			notes: [
				{
					id: 'n1',
					anchor: 'kv-table',
					text: 'To generate the next token, the model needs the keys and values of **all** earlier tokens. Without a cache it recomputes all of them, at every step and in every layer.'
				},
				{
					id: 'n2',
					anchor: 'counter',
					at: 0.8,
					text: 'The work piles up: generating $n$ tokens recomputes about $n^2/2$ key/value rows.'
				}
			]
		},
		{
			id: 'insight',
			title: 'The past never changes',
			state: { view: 'gen', cacheMode: 'insight' },
			anim: 1.2,
			minHold: 3000,
			notes: [
				{
					id: 'i1',
					kind: 'key',
					text: 'Because of the causal mask, the key and value of a token never change once computed: later tokens cannot influence earlier ones. So compute them once and **store** them.'
				}
			]
		},
		{
			id: 'with-cache',
			title: 'With a KV-cache',
			state: { view: 'gen', cacheMode: 'cache' },
			anim: 4.2,
			notes: [
				{
					id: 'c1',
					anchor: 'kv-table',
					text: 'With a [[kv-cache|KV-cache]], each step computes $q$, $k$, $v$ for the **new token only**, appends $k$ and $v$ to the cache and attends over everything stored.'
				},
				{
					id: 'c2',
					anchor: 'counter',
					at: 0.8,
					text: 'One new row per step instead of all of them: the work per token stays almost constant.'
				}
			]
		},
		{
			id: 'measured',
			title: 'Measured: with vs. without cache',
			state: { view: 'measured' },
			anim: 1.2,
			minHold: 5000,
			controls: ['promptSel'],
			notes: [
				{
					id: 'm1',
					anchor: 'chart-latency',
					text: 'Time per generated token, measured with an explicit generation loop. Without a cache the time per token climbs with every step; with the cache it stays nearly flat.',
					provenance: 'measured'
				},
				{
					id: 'm2',
					anchor: 'chart-mem',
					at: 0.7,
					text: 'The price is memory: the cache holds two vectors per token, per KV head, per layer.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'formula',
			title: 'How big does the cache get?',
			state: { view: 'formula' },
			anim: 2.4,
			minHold: 4000,
			controls: ['nCtx', 'batch', 'cacheType'],
			ghost: [
				{ at: 2.6, set: { nCtx: 32768 }, control: 'nCtx' },
				{ at: 4.0, set: { batch: 8 }, control: 'batch' },
				{ at: 5.4, set: { cacheType: 'q8_0' }, control: 'cacheType' }
			],
			notes: [
				{
					id: 'f1',
					anchor: 'formula',
					text: 'KV bytes $= 2 \\times L \\times H_{kv} \\times d \\times b \\times T \\times B$: keys and values, for every layer, KV head, dimension, byte, token and sequence in the batch.',
					provenance: 'computed'
				},
				{
					id: 'f2',
					at: 0.7,
					text: 'Long contexts and many simultaneous users multiply. For a 70B model the cache can outgrow the weights, which is why the next section shrinks the numbers themselves.'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: KV-cache',
			state: { view: 'tradeoff' },
			anim: 1.0,
			minHold: 4000,
			notes: [
				{
					id: 't1',
					anchor: 'tradeoff',
					kind: 'key',
					text: 'The KV-cache trades memory for latency: a little extra memory removes almost all recomputation. Every serious inference engine uses it.',
					provenance: 'measured'
				}
			]
		}
	]
};
