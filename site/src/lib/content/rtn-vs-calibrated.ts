import type { SectionScript } from '$lib/player/types';

export const rtnVsCalibrated: SectionScript = {
	id: 'rtn-vs-calibrated',
	title: 'RTN vs. calibrated quantization',
	params: { view: 'errors', show: 'rtn', weighted: false },
	beats: [
		{
			id: 'rtn',
			title: 'Round-to-nearest treats every weight equally',
			state: { view: 'errors', show: 'rtn', weighted: false },
			anim: 1.6,
			notes: [
				{
					id: 'r1',
					anchor: 'err-rtn',
					text: '[[rtn|Round-to-nearest]] picks the scale from the block’s largest weight and rounds each weight independently. Here are the resulting errors for one real INT4 block.',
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
					text: '[[calibration|Calibration]] runs ~100K tokens of text through the model and records how strongly each input channel is activated: the [[imatrix|importance matrix]]. An error on a heavily used channel hurts much more.',
					provenance: 'computed'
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
					text: 'The calibrated quantizer searches for the scale that minimizes the **importance-weighted** error. It may accept larger errors on unimportant weights to protect the important ones.',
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
					text: 'Calibration improves quality at no cost in memory or speed. Popular methods such as GPTQ and AWQ build on the same idea with more elaborate error correction.',
					provenance: 'measured'
				}
			]
		}
	]
};
