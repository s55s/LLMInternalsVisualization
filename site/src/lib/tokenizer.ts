/** Lazily loaded Qwen3 tokenizer for “try your own text” (§8.1 beat 4). Loaded only on first use. */
import { base } from '$app/paths';

export interface LiveToken {
	id: number;
	text: string;
}

type Encoder = (text: string) => LiveToken[];
let loading: Promise<Encoder> | null = null;

export function loadTokenizer(): Promise<Encoder> {
	if (!loading) {
		loading = (async () => {
			const [{ Tokenizer }, json, cfg] = await Promise.all([
				import('@huggingface/tokenizers'),
				fetch(`${base}/tokenizer/qwen3/tokenizer.json`).then((r) => {
					if (!r.ok) throw new Error(`tokenizer.json: HTTP ${r.status}`);
					return r.json();
				}),
				fetch(`${base}/tokenizer/qwen3/tokenizer_config.json`).then((r) => (r.ok ? r.json() : {}))
			]);
			const tok = new Tokenizer(json, cfg);
			return (text: string) => {
				const enc = tok.encode(text, { add_special_tokens: false });
				return enc.ids.map((id: number) => ({ id, text: tok.decode([id]) }));
			};
		})();
		loading.catch(() => (loading = null));
	}
	return loading;
}
