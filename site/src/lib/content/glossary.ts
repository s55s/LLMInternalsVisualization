/** Glossary (Specification §8.8). Definitions are short, plain-language and self-contained. */

export interface Term {
	term: string;
	def: string;
}

export const GLOSSARY: Record<string, Term> = {
	token: {
		term: 'Token',
		def: 'The unit of text a language model reads and writes: a whole word, part of a word, a punctuation mark or a byte. Each token has an integer ID.'
	},
	tokenizer: {
		term: 'Tokenizer',
		def: 'The fixed algorithm and vocabulary that turns text into token IDs (and back). It is chosen before training and never changes afterwards.'
	},
	vocabulary: {
		term: 'Vocabulary',
		def: 'The complete list of tokens a model knows. Qwen3 has about 152,000.'
	},
	embedding: {
		term: 'Embedding',
		def: 'A vector of numbers that represents a token. The model looks it up by token ID in the embedding matrix; similar tokens end up with similar vectors.'
	},
	'context-window': {
		term: 'Context window',
		def: 'The maximum number of tokens (prompt plus generated text) the model can attend to at once.'
	},
	prefill: {
		term: 'Prefill',
		def: 'The first phase of inference: the whole prompt is processed in one parallel pass. It is limited mostly by compute.'
	},
	decode: {
		term: 'Decode',
		def: 'The second phase of inference: tokens are generated one at a time, each step reading all the weights again. It is limited mostly by memory bandwidth.'
	},
	ttft: {
		term: 'Time to first token (TTFT)',
		def: 'How long a user waits until the first generated token appears. It covers queueing and prefill.'
	},
	itl: {
		term: 'Inter-token latency',
		def: 'The time between two consecutive generated tokens during decode (ms per token).'
	},
	throughput: {
		term: 'Throughput',
		def: 'Useful tokens produced per second, summed over all requests a server handles.'
	},
	latency: {
		term: 'Latency',
		def: 'How long something takes from the user’s point of view: TTFT, time per token, or end-to-end time for a request.'
	},
	attention: {
		term: 'Attention',
		def: 'The operation that lets each token gather information from other tokens, weighted by how relevant they are (softmax of query·key scores).'
	},
	'causal-mask': {
		term: 'Causal mask',
		def: 'A rule that each token may only attend to itself and earlier tokens, never to later ones. This makes generation left-to-right.'
	},
	query: {
		term: 'Query (Q)',
		def: 'A vector computed from a token that expresses “what am I looking for?”. It is compared with the keys of other tokens.'
	},
	key: {
		term: 'Key (K)',
		def: 'A vector computed from a token that expresses “what do I contain?”. Queries are compared against keys.'
	},
	value: {
		term: 'Value (V)',
		def: 'A vector computed from a token that carries the information passed on when another token attends to it.'
	},
	head: {
		term: 'Attention head',
		def: 'One independent attention computation with its own Q/K/V projections. A layer runs several heads in parallel.'
	},
	gqa: {
		term: 'Grouped-query attention (GQA)',
		def: 'Several query heads share one key/value head. Qwen3-1.7B has 16 query heads and 8 KV heads, which halves the KV-cache.'
	},
	'kv-cache': {
		term: 'KV-cache',
		def: 'Memory that stores the keys and values of all previous tokens so they are not recomputed at every decode step.'
	},
	rope: {
		term: 'RoPE',
		def: 'Rotary position embedding: positions are encoded by rotating query and key vectors by an angle that depends on the position.'
	},
	quantization: {
		term: 'Quantization',
		def: 'Storing numbers with fewer bits (e.g. 8 or 4 instead of 16) by mapping a continuous range onto a small grid of integers plus a scale.'
	},
	scale: {
		term: 'Scale',
		def: 'The step size between neighbouring integer levels. Dequantized value = integer × scale.'
	},
	'zero-point': {
		term: 'Zero-point',
		def: 'An integer offset used by asymmetric quantization so the grid can cover ranges not centred on zero. Q8_0 and Q4_0 are symmetric and do not use one.'
	},
	block: {
		term: 'Block',
		def: 'A small group of consecutive weights (32 in Q8_0/Q4_0) that shares one scale, so an outlier only affects its own block.'
	},
	rtn: {
		term: 'Round-to-nearest (RTN)',
		def: 'The simplest quantization: pick the scale from the block’s largest value and round every weight to the nearest level.'
	},
	calibration: {
		term: 'Calibration',
		def: 'Running sample text through the model to learn which weights matter most, then quantizing so that important weights keep more precision.'
	},
	imatrix: {
		term: 'Importance matrix',
		def: 'Per-input-channel statistics (mean squared activation) collected during calibration; llama.cpp uses them to weight quantization error.'
	},
	perplexity: {
		term: 'Perplexity',
		def: 'How surprised a model is by real text (lower is better). It is the exponential of the average negative log-likelihood per token.'
	},
	'kl-divergence': {
		term: 'KL divergence',
		def: 'How different the quantized model’s next-token probabilities are from the original’s, averaged over tokens (0 = identical).'
	},
	'draft-model': {
		term: 'Draft model',
		def: 'A small, fast model that guesses the next few tokens for a larger model to verify.'
	},
	'target-model': {
		term: 'Target model',
		def: 'The large model whose output we actually want. It verifies the draft’s guesses in one forward pass.'
	},
	'acceptance-rate': {
		term: 'Acceptance rate',
		def: 'The fraction of drafted tokens the target model accepts.'
	},
	batch: {
		term: 'Batch',
		def: 'A group of sequences processed together in the same forward pass, so the weights are read once for all of them.'
	},
	padding: {
		term: 'Padding',
		def: 'Filler tokens added so all sequences in a batch have the same length. They cost compute and memory but carry no information.'
	},
	ragged: {
		term: 'Ragged batching',
		def: 'Batching without padding: sequences of different lengths are packed back to back into one flat token batch.'
	},
	'continuous-batching': {
		term: 'Continuous batching',
		def: 'Requests join and leave the running batch at every decode step, so free slots are refilled immediately.'
	},
	'memory-bound': {
		term: 'Memory-bound',
		def: 'Limited by how fast data can be read from memory rather than by arithmetic. Single-sequence decode is memory-bound.'
	},
	'compute-bound': {
		term: 'Compute-bound',
		def: 'Limited by arithmetic throughput. Prefill over many tokens is compute-bound.'
	},
	measured: {
		term: 'Measured',
		def: 'Directly observed in a recorded experiment run on the reference hardware.'
	},
	computed: {
		term: 'Computed',
		def: 'Calculated exactly from known quantities (model configuration, a formula, the real weights). Not a measurement, but exact if the inputs are right.'
	},
	inferred: {
		term: 'Inferred',
		def: 'Estimated, extrapolated or composed from measurements. Useful, but it can be wrong; the method and assumptions are shown.'
	}
};

export function term(id: string): Term | undefined {
	return GLOSSARY[id];
}
