import type { SectionScript } from '$lib/player/types';

export const contextLength: SectionScript = {
	id: 'context-length',
	title: 'Context length',
	params: {
		view: 'tokens',
		split: 'subword',
		preset: 'code',
		attnAnim: 'reveal',
		head: 0,
		nSel: 4096,
		variant: 'f16'
	},
	beats: [
		{
			id: 'tokens',
			title: 'Text becomes tokens',
			state: { view: 'tokens' },
			anim: 1.6,
			notes: [
				{
					id: 't1',
					anchor: 'chips',
					text: 'Before a model sees any text, a [[tokenizer]] cuts it into [[token|tokens]] and replaces each one with a number, its ID in a fixed [[vocabulary]].'
				},
				{
					id: 't2',
					anchor: 'rare',
					at: 0.8,
					text: 'Common words are a single token. A rarer word like “unbelievably” is split into pieces the vocabulary does contain, and Qwen splits numbers into single digits.'
				}
			],
			label: 'The sample sentence split into token chips with their IDs.'
		},
		{
			id: 'why-subwords',
			title: 'Why sub-word pieces?',
			state: { view: 'split', split: 'char' },
			anim: 1.2,
			minHold: 4000,
			controls: ['split'],
			ghost: [
				{ at: 1.6, set: { split: 'word' }, control: 'split' },
				{ at: 3.4, set: { split: 'subword' }, control: 'split' }
			],
			notes: [
				{
					id: 'w1',
					anchor: 'split-row',
					text: '**Characters**: a tiny vocabulary, but very long sequences. **Whole words**: short sequences, but millions of possible words and no way to spell a new one.'
				},
				{
					id: 'w2',
					kind: 'key',
					at: 0.9,
					text: 'Sub-words balance the two. Sequence length drives compute and memory (as we will measure); vocabulary size drives the size of the embedding and output layers. Byte fallback means no input is ever “unknown”.'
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
				{
					id: 'sq',
					text: 'Curious how BPE, WordPiece and Unigram tokenizers differ? Take the optional side-quest.'
				}
			]
		},
		{
			id: 'try',
			title: 'Try your own text',
			state: { view: 'try', preset: 'code' },
			anim: 0.8,
			minHold: 3500,
			controls: ['preset', 'custom'],
			ghost: [
				{ at: 1.4, set: { preset: 'hungarian' }, control: 'preset' },
				{ at: 2.8, set: { preset: 'emoji' }, control: 'preset' },
				{ at: 4.2, set: { preset: 'number' }, control: 'preset' }
			],
			notes: [
				{
					id: 'y1',
					anchor: 'try-chips',
					text: 'Code, other languages and numbers tokenize very differently. English prose averages about 4 characters per token; other languages often need far more tokens for the same meaning.'
				}
			]
		},
		{
			id: 'window',
			title: 'The context window',
			state: { view: 'window' },
			anim: 1.6,
			notes: [
				{
					id: 'c1',
					anchor: 'tape',
					text: 'The [[context-window|context window]] is the maximum number of tokens the model can attend to: prompt and generated tokens together.',
					provenance: 'computed'
				},
				{
					id: 'c2',
					at: 0.8,
					text: 'Our sample sentence uses a tiny sliver. A long document, a chat history or a codebase can fill tens of thousands of tokens.'
				}
			]
		},
		{
			id: 'attention',
			title: 'How the model reads its context',
			state: { view: 'attention', attnAnim: 'reveal' },
			anim: 3.2,
			controls: ['head'],
			notes: [
				{
					id: 'a1',
					anchor: 'attn',
					text: 'Through [[attention]], every token looks back at all earlier tokens and decides how much each one matters. The [[causal-mask|causal mask]] hides the future.',
					provenance: 'measured'
				},
				{
					id: 'a2',
					at: 0.85,
					text: 'These are the real attention weights of one head in layer 14 of Qwen3-1.7B for our sentence. Many heads lean heavily on the very first token, a well-known “attention sink”.'
				}
			]
		},
		{
			id: 'phases',
			title: 'Prefill in parallel, decode one by one',
			state: { view: 'attention', attnAnim: 'phases' },
			anim: 4.0,
			notes: [
				{
					id: 'p1',
					anchor: 'attn',
					text: 'During [[prefill]] all prompt rows are computed at once. During [[decode]] each new token adds **one row**, which must look at every earlier token.'
				},
				{
					id: 'p2',
					kind: 'key',
					at: 0.8,
					text: 'So prefill work grows with the square of the prompt length, and each decode step grows with the context it has to read.'
				}
			]
		},
		{
			id: 'costs',
			title: 'What a growing context costs',
			state: { view: 'costs' },
			anim: 1.2,
			minHold: 6000,
			controls: ['variant'],
			notes: [
				{
					id: 'k1',
					anchor: 'chart-prefill',
					text: 'Prefill time grows with prompt length, and for long prompts faster than linearly, because attention compares every token with every earlier one.',
					provenance: 'measured'
				},
				{
					id: 'k2',
					anchor: 'chart-kv',
					at: 0.6,
					text: 'The [[kv-cache|KV-cache]] grows linearly: about 112 KiB per token for this model in 16-bit. Dashed lines extrapolate beyond what we measured.',
					provenance: 'measured'
				}
			]
		},
		{
			id: 'aside-hybrid',
			title: 'Aside: how newer models avoid this',
			state: { view: 'costs' },
			anim: 0.6,
			minHold: 2000,
			aside: { id: 'hybrid', title: 'How newer models avoid this (Qwen3.5)' },
			notes: [
				{
					id: 'h1',
					anchor: 'aside',
					text: 'Some 2026 models replace most attention layers with linear-attention layers that keep a fixed-size state. Open the aside to compare measured memory.'
				}
			]
		},
		{
			id: 'tradeoff',
			title: 'Trade-off: context length',
			state: { view: 'tradeoff' },
			anim: 1.0,
			minHold: 4500,
			controls: ['nSel', 'variant'],
			ghost: [
				{ at: 1.2, set: { nSel: 1024 }, control: 'nSel' },
				{ at: 2.6, set: { nSel: 16384 }, control: 'nSel' }
			],
			notes: [
				{
					id: 'x1',
					anchor: 'tradeoff',
					text: 'More context means more memory **and** more latency, on both axes at once. Nothing is free here; the next sections show how to claw it back.',
					provenance: 'measured'
				},
				{
					id: 'x2',
					kind: 'key',
					at: 0.8,
					text: 'Context length is the root cost driver: the KV-cache, quantization and batching sections all deal with its consequences.'
				}
			]
		}
	]
};
