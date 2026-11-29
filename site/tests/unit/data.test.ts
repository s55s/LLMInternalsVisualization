import Ajv2020 from 'ajv/dist/2020';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fmtBytes, kvBytes, kvBytesPerToken, linearFit, pickBackend } from '../../src/lib/data/helpers';

const schema = JSON.parse(
	readFileSync(new URL('../../../schemas/site-data.schema.json', import.meta.url), 'utf8')
);
const dataDir = new URL('../../src/lib/data/', import.meta.url);
const ajv = new Ajv2020({ allErrors: true, strict: false });

describe('site data files validate against schemas/site-data.schema.json', () => {
	const files = readdirSync(dataDir).filter((f) => f.endsWith('.json'));
	it('has data files', () => expect(files.length).toBeGreaterThan(0));
	it.each(files)('%s', (f) => {
		const name = f.replace(/\.json$/, '');
		const ref = schema.properties[name]?.$ref;
		expect(ref, `no schema entry for ${name}`).toBeDefined();
		const validate = ajv.compile({ $defs: schema.$defs, $ref: ref });
		const ok = validate(JSON.parse(readFileSync(new URL(f, dataDir), 'utf8')));
		expect(ok, JSON.stringify(validate.errors?.slice(0, 3))).toBe(true);
	});
});

describe('computed formulas', () => {
	const qwen = {
		model: 'q',
		repo: 'q',
		layers: 28,
		hidden: 2048,
		heads: 16,
		kv_heads: 8,
		head_dim: 128,
		vocab: 151936,
		full_attention_layers: 28
	};
	it('KV bytes per token match the measured 112 KiB for Qwen3-1.7B', () => {
		expect(kvBytesPerToken(qwen)).toBe(112 * 1024);
		expect(kvBytes(qwen, 1024)).toBe(112 * 1024 * 1024);
		expect(kvBytes(qwen, 1024, 2, 'q8_0')).toBeCloseTo(2 * 1024 * 2 * 28 * 8 * 128 * (34 / 32));
	});
	it('hybrid models only count full-attention layers', () => {
		expect(kvBytesPerToken({ ...qwen, full_attention_layers: 7 })).toBe(28 * 1024);
	});
	it('helpers', () => {
		expect(fmtBytes(1536)).toBe('1.5 KiB');
		expect(pickBackend(['cpu', 'vulkan'], 'gpu')).toBe('vulkan');
		expect(pickBackend(['cpu'], 'gpu')).toBe('cpu');
		expect(linearFit([1, 2, 3], [2, 4, 6])).toEqual({ a: 0, b: 2 });
	});
});
