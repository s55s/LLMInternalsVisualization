// Generates src/lib/data/types.ts from schemas/site-data.schema.json (Specification §6.2).
import { readFileSync, writeFileSync } from 'node:fs';
import { compile } from 'json-schema-to-typescript';

const schemaPath = new URL('../../schemas/site-data.schema.json', import.meta.url);
const out = new URL('../src/lib/data/types.ts', import.meta.url);
const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));

const ts = await compile(schema, 'SiteData', {
	bannerComment:
		'/* eslint-disable */\n/**\n * GENERATED from schemas/site-data.schema.json by scripts/gen-types.mjs. Do not edit.\n */',
	additionalProperties: false,
	unreachableDefinitions: true,
	style: { useTabs: true, singleQuote: true }
});
writeFileSync(out, ts);
console.log(`wrote ${out.pathname}`);
