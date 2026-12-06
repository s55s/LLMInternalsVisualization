import type { SectionScript } from '$lib/player/types';

export const rtnVsCalibrated: SectionScript = {
	id: 'rtn-vs-calibrated',
	title: 'RTN vs. calibrated quantization',
	params: { view: 'errors', show: 'rtn', weighted: false },
	beats: [
		{
			id: 'start',
			title: 'RTN vs. calibrated quantization',
			card: {
				kicker: 'Side-quest',
				title: 'RTN vs. calibrated quantization',
				text: 'Two ways to choose how to round, and why taking the data into account helps.'
			},
			anim: 1.0,
			minHold: 4500
		},
		{
			id: 'rtn',
			title: 'Round-to-nearest treats every weight equally',
			state: { view: 'errors', show: 'rtn', weighted: false },
			anim: 1.6,
			notes: [
				{
					id: 'r1',
					anchor: 'err-rtn',
					text: '[[rtn|Round-to-nearest]] rounds every weight on its own. Here are the rounding errors for one real INT4 block.',
					provenance: 'computed'
				}
			]
		},
		{
			id: 'importance',
			title: 'Calibration: which inputs matter?',
			state: { view: 'errors', show: 'rtn', weighted: true },
			anim: 1.6,
			notes: [
				{
					id: 'c1',
					anchor: 'importance',
					text: '[[calibration|Calibration]] runs sample text through the model and records which inputs are used most: the [[imatrix|importance matrix]].',
					provenance: 'computed'
				},
				{
					id: 'c2',
					anchor: 'importance',
					text: 'An error on a heavily used input hurts much more than one on a rarely used input.'
				}
			]
		},
		{
			id: 'weighted',
			title: 'Minimizing the error that matters',
			state: { view: 'errors', show: 'both', weighted: true },
			anim: 1.8,
			minHold: 4500,
			notes: [
				{
					id: 'w1',
					anchor: 'err-cal',
					text: 'The calibrated quantizer picks the scale that keeps errors small **where it matters**, even if unimportant weights get worse.',
					provenance: 'computed'
				},
				{
					id: 'w2',
					anchor: 'totals',
					at: 0.75,
					text: 'Same format, same size, same speed: only the choice of scale differs.'
				}
			]
		},
		{
			id: 'result',
			title: 'Measured result',
			state: { view: 'result' },
			anim: 1.2,
			minHold: 4500,
			notes: [
				{
					id: 'm1',
					anchor: 'result',
					kind: 'key',
					text: 'Calibration improves quality at no cost in memory or speed. GPTQ and AWQ build on the same idea.',
					provenance: 'measured'
				}
			]
		}
	]
};
