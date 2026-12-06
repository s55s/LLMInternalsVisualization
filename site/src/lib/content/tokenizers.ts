import type { SectionScript } from '$lib/player/types';

export const tokenizers: SectionScript = {
	id: 'tokenizers',
	title: 'Tokenization methods',
	params: { view: 'rows', focus: 'all', text: 'sample' },
	beats: [
		{
			id: 'start',
			title: 'Tokenization methods',
			card: {
				kicker: 'Side-quest',
				title: 'Tokenization methods',
				text: 'Five real tokenizers, four ideas: how text gets cut into tokens, and what each choice costs.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'overview',
			title: 'One sentence, four tokenizers',
			state: { view: 'rows', focus: 'all', text: 'sample' },
			anim: 1.6,
			controls: ['text'],
			notes: [
				{
					id: 'o1',
					anchor: 'rows',
					text: 'The same sentence, cut up by five real tokenizers. They disagree on where the pieces start and end.',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'bpe',
			title: 'Byte-pair encoding (BPE)',
			state: { focus: 'qwen3-bpe' },
			anim: 1.0,
			notes: [
				{
					id: 'b1',
					anchor: 'row-qwen3-bpe',
					text: '**BPE** starts from single bytes and keeps merging the most frequent neighbouring pair, until the vocabulary is full.'
				},
				{
					id: 'b2',
					at: 0.7,
					text: 'Frequent words become one token; rare words stay in pieces. Any input can be encoded.'
				}
			]
		},
		{
			id: 'wordpiece',
			title: 'WordPiece',
			state: { focus: 'bert-wp' },
			anim: 1.0,
			notes: [
				{
					id: 'w1',
					anchor: 'row-bert-wp',
					text: '**WordPiece** (BERT) splits each word into the longest known pieces. `##` marks a piece that continues a word.'
				},
				{
					id: 'w2',
					at: 0.7,
					text: 'Unknown characters become `[UNK]`: that information is simply lost.'
				}
			]
		},
		{
			id: 'unigram',
			title: 'Unigram (SentencePiece)',
			state: { focus: 't5-unigram' },
			anim: 1.0,
			notes: [
				{
					id: 'u1',
					anchor: 'row-t5-unigram',
					text: '**Unigram** starts from a huge set of candidate pieces and prunes it down to the most useful ones. `▁` marks the start of a word.'
				},
				{
					id: 'u2',
					at: 0.7,
					text: 'Spaces are ordinary symbols here, so it also works for languages written without spaces.'
				}
			]
		},
		{
			id: 'bytes',
			title: 'Byte-level (no vocabulary learning)',
			state: { focus: 'byt5-bytes' },
			anim: 1.0,
			notes: [
				{
					id: 'y1',
					anchor: 'row-byt5-bytes',
					text: '**Byte-level** models (ByT5) simply use the raw bytes: nothing to learn, nothing unknown. But sequences get several times longer.'
				}
			]
		},
		{
			id: 'counts',
			title: 'How many tokens?',
			state: { view: 'counts', focus: 'all' },
			anim: 1.2,
			minHold: 4000,
			notes: [
				{
					id: 'c1',
					anchor: 'counts',
					text: 'Token counts for the same texts. More tokens means more compute and memory for the same content.',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'compare',
			title: 'Trade-offs at a glance',
			state: { view: 'table' },
			anim: 0.8,
			minHold: 4000,
			notes: [
				{
					id: 't1',
					kind: 'key',
					text: 'Modern LLMs almost all use byte-level BPE or Unigram: short sequences for common text, and no unknown inputs.'
				}
			]
		}
	]
};
