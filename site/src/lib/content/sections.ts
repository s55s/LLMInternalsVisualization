/** Site structure and cinematic flow (Specification §8.0). */

export interface SectionMeta {
	id: string;
	/** Route path without base, e.g. '/kv-cache'. */
	path: string;
	title: string;
	short: string;
	/** Number shown in the rail; side-quests use their parent's number plus a letter. */
	number: string;
	sideQuestOf?: string;
	/** Part of cinematic playback (methodology is not). */
	cinematic: boolean;
	minutes: number;
}

export const SECTIONS: SectionMeta[] = [
	{ id: 'intro', path: '/', title: 'Introduction', short: 'Intro', number: '0', cinematic: true, minutes: 3 },
	{
		id: 'context-length',
		path: '/context-length',
		title: 'Context length',
		short: 'Context',
		number: '1',
		cinematic: true,
		minutes: 6
	},
	{
		id: 'tokenizers',
		path: '/context-length/tokenizers',
		title: 'Tokenization methods',
		short: 'Tokenizers',
		number: '1a',
		sideQuestOf: 'context-length',
		cinematic: true,
		minutes: 3
	},
	{
		id: 'kv-cache',
		path: '/kv-cache',
		title: 'KV-cache',
		short: 'KV-cache',
		number: '2',
		cinematic: true,
		minutes: 6
	},
	{
		id: 'quantization',
		path: '/quantization',
		title: 'Quantization',
		short: 'Quantization',
		number: '3',
		cinematic: true,
		minutes: 6
	},
	{
		id: 'rtn-vs-calibrated',
		path: '/quantization/rtn-vs-calibrated',
		title: 'RTN vs. calibrated quantization',
		short: 'RTN vs. calibrated',
		number: '3a',
		sideQuestOf: 'quantization',
		cinematic: true,
		minutes: 3
	},
	{
		id: 'speculative-decoding',
		path: '/speculative-decoding',
		title: 'Speculative decoding',
		short: 'Speculative',
		number: '4',
		cinematic: true,
		minutes: 5
	},
	{
		id: 'batching',
		path: '/batching',
		title: 'Batching',
		short: 'Batching',
		number: '5',
		cinematic: true,
		minutes: 5
	},
	{
		id: 'summary',
		path: '/summary',
		title: 'The trade-off map',
		short: 'Summary',
		number: '6',
		cinematic: true,
		minutes: 2
	},
	{
		id: 'methodology',
		path: '/methodology',
		title: 'About the data',
		short: 'Methodology',
		number: '—',
		cinematic: false,
		minutes: 4
	}
];

export const byId = (id: string): SectionMeta => {
	const s = SECTIONS.find((x) => x.id === id);
	if (!s) throw new Error(`unknown section ${id}`);
	return s;
};

/** Main path for cinematic playback (side-quests are entered only through their junction window). */
export const MAIN_PATH = SECTIONS.filter((s) => s.cinematic && !s.sideQuestOf);

export function nextMain(id: string): SectionMeta | undefined {
	const i = MAIN_PATH.findIndex((s) => s.id === id);
	return i >= 0 ? MAIN_PATH[i + 1] : undefined;
}

export function prevMain(id: string): SectionMeta | undefined {
	const i = MAIN_PATH.findIndex((s) => s.id === id);
	return i > 0 ? MAIN_PATH[i - 1] : undefined;
}

export function sideQuestsOf(id: string): SectionMeta[] {
	return SECTIONS.filter((s) => s.sideQuestOf === id);
}
