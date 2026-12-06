import type { SectionScript } from '$lib/player/types';

export const contextLength: SectionScript = {
	id: 'context-length',
	title: 'Context length',
	params: {
		view: 'tokens',
		showRare: false,
		split: 'subword',
		preset: 'code',
		attnAnim: 'reveal',
		head: 0,
		chart: 'prefill',
		longHead: '5',
		nSel: 4096,
		variant: 'f16'
	},
	beats: [
		{
			id: 'start',
			title: 'Context length',
			card: {
				kicker: 'Part 1 of 5',
				title: 'Context length',
				text: 'How text becomes tokens, how the model reads them, and what a growing context costs.',
				recap: 'A model writes one token at a time. Every technique trades latency against memory.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'tokens',
			title: 'Text becomes tokens',
			state: { view: 'tokens', showRare: false },
			anim: 2.2,
			notes: [
				{
					id: 't1',
					anchor: 'chips',
					text: 'A [[tokenizer]] cuts the text into [[token|tokens]].'
				},
				{
					id: 't1b',
					anchor: 'chips',
					text: 'Each token is replaced by a number: its ID in a fixed [[vocabulary]]. The model only ever sees these numbers.'
				}
			],
			label: 'The sample sentence split into token chips with their IDs.'
		},
		{
			id: 'tokens-rare',
			title: 'Rare words come in pieces',
			state: { view: 'tokens', showRare: true },
			anim: 1.2,
			notes: [
				{
					id: 't2',
					anchor: 'rare',
					text: 'Common words are one token. A rarer word like “unbelievably” is split into pieces the vocabulary does contain.'
				},
				{ id: 't3', anchor: 'rare', text: 'Qwen also splits every number into single digits.' }
			]
		},
		{
			id: 'split-chars',
			title: 'Option 1: characters',
			state: { view: 'split', split: 'char' },
			anim: 1.6,
			controls: ['split'],
			notes: [
				{
					id: 'w1',
					anchor: 'split-stat',
					text: 'Cut into **characters**: the vocabulary is tiny, but the sequence gets very long.'
				}
			]
		},
		{
			id: 'split-words',
			title: 'Option 2: whole words',
			state: { view: 'split', split: 'word' },
			anim: 1.4,
			controls: ['split'],
			notes: [
				{
					id: 'w2',
					anchor: 'split-stat',
					text: 'Cut into **whole words**: short sequences, but millions of possible words, and no way to handle a word never seen before.'
				}
			]
		},
		{
			id: 'why-subwords',
			title: 'The compromise: sub-words',
			state: { view: 'split', split: 'subword' },
			anim: 1.4,
			controls: ['split'],
			notes: [
				{
					id: 'w3',
					anchor: 'split-stat',
					text: '**Sub-words** sit in between: a fixed vocabulary, reasonably short sequences, and any text can still be spelled out.'
				},
				{
					id: 'w4',
					kind: 'key',
					text: 'Sequence length matters because it drives compute and memory, as this section will measure.'
				}
			]
		},
		{
			id: 'sq-tokenizers',
			title: 'Side-quest: tokenization methods',
			state: { view: 'split', split: 'subword' },
			anim: 0.4,
			minHold: 1800,
			junction: { sideQuest: 'tokenizers' },
			notes: [
				{ id: 'sq', text: 'Curious how BPE, WordPiece and Unigram differ? Take the optional side-quest.' }
			]
		},
		{
			id: 'try',
			title: 'Try your own text',
			state: { view: 'try', preset: 'code' },
			anim: 0.8,
			minHold: 6000,
			controls: ['preset', 'custom'],
			ghost: [
				{ at: 2.5, set: { preset: 'hungarian' }, control: 'preset' },
				{ at: 5.0, set: { preset: 'emoji' }, control: 'preset' },
				{ at: 7.5, set: { preset: 'number' }, control: 'preset' }
			],
			notes: [
				{
					id: 'y1',
					anchor: 'try-chips',
					text: 'Code, other languages and numbers tokenize very differently.'
				},
				{
					id: 'y2',
					anchor: 'try-chips',
					text: 'English prose needs about one token per four characters; many other languages need far more tokens for the same meaning.'
				}
			]
		},
		{
			id: 'window',
			title: 'The context window',
			state: { view: 'window' },
			anim: 1.8,
			notes: [
				{
					id: 'c1',
					anchor: 'tape',
					text: 'The [[context-window|context window]] is the most tokens the model can look at: prompt and answer together.',
					provenance: 'computed'
				},
				{
					id: 'c2',
					text: 'Our sentence uses a tiny sliver. A long chat or a codebase can fill tens of thousands of tokens.'
				}
			]
		},
		{
			id: 'attention',
			title: 'How the model reads its context',
			state: { view: 'attention', attnAnim: 'reveal' },
			anim: 3.6,
			controls: ['head'],
			notes: [
				{
					id: 'a1',
					anchor: 'attn',
					text: 'Through [[attention]], each token looks back at the earlier tokens and weighs how much each matters.',
					provenance: 'measured'
				},
				{
					id: 'a1b',
					anchor: 'attn',
					text: 'The [[causal-mask|causal mask]] hides the future: the upper triangle stays empty.'
				},
				{
					id: 'a2',
					text: 'These are real weights from Qwen3-1.7B. Many heads lean heavily on the first token, a known “attention sink”.'
				}
			]
		},
		{
			id: 'attention-sink',
			title: 'The first token, even deep in a text',
			state: { view: 'attention-long', longHead: '5' },
			anim: 4.4,
			controls: ['longHead'],
			notes: [
				{
					id: 'as1',
					anchor: 'attn-long',
					text: 'Is that only because our sentence is short? Here are tokens from the middle of a longer paragraph.',
					at: 0.05,
					provenance: 'measured'
				},
				{
					id: 'as2',
					anchor: 'attn-long',
					text: 'Even dozens of tokens in, a large share of the attention still goes to the paragraph’s very first token.'
				},
				{
					id: 'as3',
					text: 'A common explanation from research: when a head has nothing specific to look for, it parks its weight on that first token.'
				}
			]
		},
		{
			id: 'phases',
			title: 'Prefill in parallel, decode one by one',
			state: { view: 'attention', attnAnim: 'phases' },
			anim: 4.6,
			notes: [
				{
					id: 'p1',
					anchor: 'attn',
					text: '[[prefill|Prefill]]: all prompt rows are computed at once.',
					at: 0.05
				},
				{
					id: 'p1b',
					anchor: 'attn',
					text: '[[decode|Decode]]: each new token adds **one row**, and that row must look at every earlier token.'
				},
				{
					id: 'p2',
					kind: 'key',
					text: 'So the work grows with the context: longer prompts take longer, and every new token gets a little slower.'
				}
			]
		},
		{
			id: 'cost-prefill',
			title: 'Cost 1: waiting for the first token',
			state: { view: 'costs', chart: 'prefill' },
			anim: 1.4,
			controls: ['variant'],
			notes: [
				{
					id: 'k1',
					anchor: 'chart-prefill',
					text: 'Prefill time grows with the prompt length, and for long prompts faster than linearly.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'cost-decode',
			title: 'Cost 2: slower tokens',
			state: { view: 'costs', chart: 'decode' },
			anim: 1.4,
			controls: ['variant'],
			notes: [
				{
					id: 'k2',
					anchor: 'chart-decode',
					text: 'Each generated token gets slower as the context fills up: it has more to read.',
					provenance: 'measured'
				},
				{ id: 'k2b', text: 'The dashed part extrapolates beyond what we measured.', provenance: 'inferred' }
			]
		},
		{
			id: 'cost-memory',
			title: 'Cost 3: memory',
			state: { view: 'costs', chart: 'kv' },
			anim: 1.4,
			notes: [
				{
					id: 'k3',
					anchor: 'chart-kv',
					text: 'The [[kv-cache|KV-cache]] grows with every token: about 112 KiB per token for this model.',
					provenance: 'measured'
				},
				{
					id: 'k3b',
					text: 'Bigger models need far more per token (thin lines, from their published configs).'
				}
			]
		},
		{
			id: 'aside-hybrid',
			title: 'Aside: how newer models avoid this',
			state: { view: 'costs', chart: 'hybrid' },
			anim: 1.2,
			aside: { id: 'hybrid', title: 'How newer models avoid this (Qwen3.5)' },
			notes: [
				{
					id: 'h1',
					anchor: 'aside',
					text: 'Some 2026 models keep a KV-cache in only a quarter of their layers. The rest carry a fixed-size state.',
					provenance: 'measured'
				},
				{
					id: 'h2',
					text: 'The price: those layers compress the past instead of remembering every token exactly.'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: context length',
			state: { view: 'tradeoff' },
			anim: 1.2,
			minHold: 5000,
			controls: ['nSel', 'variant'],
			ghost: [
				{ at: 2.0, set: { nSel: 1024 }, control: 'nSel' },
				{ at: 4.5, set: { nSel: 16384 }, control: 'nSel' }
			],
			notes: [
				{
					id: 'x1',
					anchor: 'tradeoff',
					text: 'More context costs memory **and** latency at the same time.',
					provenance: 'measured'
				},
				{
					id: 'x2',
					kind: 'key',
					text: 'Context length is the root cost driver. The next sections show how to claw some of it back.'
				}
			]
		}
	]
};
