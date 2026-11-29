import type { SectionScript } from '$lib/player/types';

export const tokenizers: SectionScript = {
	id: 'tokenizers',
	title: 'Tokenization methods',
	params: { view: 'rows', focus: 'all', text: 'sample' },
	beats: [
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
					text: 'The same sentence, cut up by four real tokenizers. They disagree on where pieces start and end, and on how many pieces are needed.',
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
					text: '**BPE** starts from single bytes and repeatedly merges the most frequent adjacent pair seen in training text, until the vocabulary is full. Frequent words become one token; rare words stay in pieces.'
				},
				{
					id: 'b2',
					at: 0.7,
					text: 'Byte-level BPE (GPT-2, Llama 3, Qwen) can encode any input. Qwen additionally splits numbers into single digits, which keeps arithmetic more regular.'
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
					text: '**WordPiece** (BERT) splits words greedily into the longest known pieces; `##` marks a piece that continues a word. This BERT variant also lowercases everything.'
				},
				{
					id: 'w2',
					at: 0.7,
					text: 'Characters missing from the vocabulary become `[UNK]`: information is simply lost. Byte-level methods avoid that.'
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
					text: '**Unigram** starts from a huge candidate vocabulary and prunes it, keeping the pieces that best explain the training text. It then picks the most probable split; `▁` marks the start of a word.'
				},
				{
					id: 'u2',
					at: 0.7,
					text: 'SentencePiece treats spaces as ordinary symbols, so it works for languages written without spaces between words.'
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
					text: '**Byte-level** models (ByT5) use the raw UTF-8 bytes: 256 byte values plus a few special tokens, nothing to learn, nothing unknown. But sequences get several times longer, and an emoji alone takes 4 tokens.'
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
					text: 'Token counts for the same texts. Longer sequences mean more compute and a bigger KV-cache for the same content, which is exactly the cost the main path measures.',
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
					text: 'Modern LLMs almost all use byte-level BPE or Unigram: a fixed vocabulary of 32K–260K pieces, short sequences for common text, and no unknown inputs.'
				}
			]
		}
	]
};
