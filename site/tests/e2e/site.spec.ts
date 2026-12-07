import { expect, test, type Page } from '@playwright/test';
import { speculative } from '../../src/lib/content/speculative';
import { noteSchedule } from '../../src/lib/player/timing';

/** The player fills in the section title once the page has hydrated and loaded its script. */
async function hydrated(page: Page) {
	await expect(page.locator('.where .sec')).not.toBeEmpty();
}

const ROUTES = [
	'/',
	'/context-length/',
	'/context-length/tokenizers/',
	'/kv-cache/',
	'/quantization/',
	'/quantization/rtn-vs-calibrated/',
	'/speculative-decoding/',
	'/batching/',
	'/summary/',
	'/methodology/'
];

function collectErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	return errors;
}

for (const route of ROUTES) {
	test(`renders ${route} without errors`, async ({ page }) => {
		const errors = collectErrors(page);
		await page.goto(route);
		await expect(page.locator('.stage')).toBeVisible();
		await expect(page.getByRole('region', { name: 'Playback' })).toBeVisible();
		await page.waitForTimeout(800);
		expect(errors).toEqual([]);
	});
}

test('every beat of every section can be reached directly', async ({ page }, info) => {
	test.setTimeout(240_000);
	const errors = collectErrors(page);
	for (const route of ROUTES.slice(1, -1)) {
		await page.goto(route);
		await hydrated(page);
		const count = Number((await page.locator('.where .count').textContent())?.split('/')[1]);
		for (let i = 1; i < count; i++) {
			await page.getByRole('button', { name: 'Next beat' }).click();
			if (info.project.name === 'mobile') {
				const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
				expect(overflow, `${route} step ${i + 1}`).toBeLessThanOrEqual(1);
			}
		}
		await expect(page.locator('.where .count')).toHaveText(`${count}/${count}`);
	}
	expect(errors).toEqual([]);
});

test('deep link opens the requested beat', async ({ page }) => {
	await page.goto('/kv-cache/#formula');
	await expect(page.locator('.where .beat')).toContainText('How big does the cache get?');
});

test('a finished beat in Explore mode offers a replay', async ({ page }) => {
	await page.goto('/quantization/#start');
	await hydrated(page);
	const play = page.locator('.playerbar button.play');
	await expect(play).toHaveAttribute('aria-label', 'Replay', { timeout: 15000 });
	await play.click();
	await expect(play).toHaveAttribute('aria-label', 'Pause');
});

test('prev/next in Explore mode keep a pause, but move on from a finished beat', async ({ page }) => {
	await page.goto('/quantization/#start');
	await hydrated(page);
	const play = page.locator('.playerbar button.play');
	const count = page.locator('.where .count');
	// a finished beat is not a pause: Next plays the next beat
	await expect(play).toHaveAttribute('aria-label', 'Replay', { timeout: 15000 });
	await page.getByRole('button', { name: 'Next beat' }).click();
	await expect(count).toHaveText(/^2\//);
	await expect(play).toHaveAttribute('aria-label', 'Pause');
	// a pause the visitor chose survives Next and Prev
	await play.click();
	await page.getByRole('button', { name: 'Next beat' }).click();
	await expect(count).toHaveText(/^3\//);
	await expect(play).toHaveAttribute('aria-label', 'Play');
	await expect(page.locator('.tick.cur .fill')).toHaveAttribute('style', /width:\s*0%/);
	await page.getByRole('button', { name: 'Previous beat' }).click();
	await expect(count).toHaveText(/^2\//);
	await expect(play).toHaveAttribute('aria-label', 'Play');
	await play.click();
	await expect(play).toHaveAttribute('aria-label', 'Pause');
});

test('a beat lasts as long as its note schedule', async ({ page }) => {
	const beat = speculative.beats.find((b) => b.id === 'first-rejected')!;
	const expected = noteSchedule(beat).total / 2; // ms of real time at 2×
	await page.goto('/speculative-decoding/#partial');
	await hydrated(page);
	await page.getByRole('button', { name: /^\d/ }).first().click(); // speed menu (e.g. "1×")
	await page.getByRole('menuitemradio', { name: '2×' }).click();
	const play = page.locator('.playerbar button.play');
	await page.getByRole('button', { name: 'Next beat' }).click();
	const t0 = Date.now();
	await expect(play).toHaveAttribute('aria-label', 'Pause');
	await expect(play).toHaveAttribute('aria-label', 'Replay', { timeout: expected + 10_000 });
	const elapsed = Date.now() - t0;
	expect(elapsed).toBeGreaterThan(expected - 500);
	expect(elapsed).toBeLessThan(expected + 1500);
});

test('a note picked in Explore mode is not overridden by the note schedule', async ({ page }) => {
	await page.goto('/quantization/#interval');
	await hydrated(page);
	const dots = page.locator('.caption .dot');
	await expect(dots).toHaveCount(3);
	await dots.nth(2).click();
	// past the slots where the schedule shows notes 1 and 2 of this beat
	await page.waitForTimeout(4000);
	await expect(dots.nth(2)).toHaveAttribute('aria-current', 'step');
	await expect(page.locator('.caption .note').first()).toContainText('255 steps');
});

test('next beat while cinematic is paused waits at the start of that beat', async ({ page }, info) => {
	test.skip(info.project.name === 'mobile', 'the mode switch is tested on desktop');
	await page.goto('/kv-cache/#embedding-map');
	await hydrated(page);
	await page.getByRole('button', { name: /Cinematic/ }).click();
	const play = page.locator('.playerbar button.play');
	await page.waitForTimeout(1500);
	await play.click(); // pause mid-beat
	await page.getByRole('button', { name: 'Next beat' }).click();
	await expect(page.locator('.where .count')).toHaveText(/^4\//);
	await expect(play).toHaveAttribute('aria-label', 'Play');
	await expect(page.locator('.tick.cur .fill')).toHaveAttribute('style', /width:\s*0%/);
	await expect(page.locator('.caption .note').first()).toContainText('stack of layers');
	await play.click(); // plays this beat instead of skipping it
	await expect(play).toHaveAttribute('aria-label', 'Pause');
	await expect(page.locator('.where .count')).toHaveText(/^4\//);
});

test('cinematic mode offers the side-quest and Space enters it', async ({ page }, info) => {
	test.skip(info.project.name === 'mobile', 'keyboard flow is tested on desktop');
	await page.goto('/context-length/#why-subwords');
	await hydrated(page);
	await page.getByRole('button', { name: /Cinematic/ }).click();
	await page.getByRole('button', { name: /^\d/ }).first().click(); // speed menu (e.g. "1×")
	await page.getByRole('menuitemradio', { name: '2×' }).click();
	const prompt = page.getByRole('button', { name: /Side-quest/ });
	await expect(prompt).toBeVisible({ timeout: 30_000 });
	await page.locator('body').press('Space');
	await expect(page).toHaveURL(/\/context-length\/tokenizers\/$/);
	await page.locator('body').press('Escape');
	await expect(page).toHaveURL(/\/context-length\/(#.*)?$/);
});

test('a definition opens with one tap on a phone', async ({ page }, info) => {
	test.skip(info.project.name !== 'mobile', 'touch only');
	await page.goto('/#latency');
	await hydrated(page);
	const term = page.locator('.caption .pop-trigger').first();
	await term.tap();
	await expect(page.locator('.pop-panel')).toBeVisible();
	await term.tap();
	await expect(page.locator('.pop-panel')).toHaveCount(0);
});

test('theme toggle switches between light and dark', async ({ page }) => {
	await page.goto('/');
	await hydrated(page);
	await page.getByRole('button', { name: 'Toggle light/dark theme' }).click();
	const first = await page.locator('html').getAttribute('data-theme');
	await page.getByRole('button', { name: 'Toggle light/dark theme' }).click();
	const second = await page.locator('html').getAttribute('data-theme');
	expect([first, second].sort()).toEqual(['dark', 'light']);
});

test('reduced motion still shows every beat', async ({ browser }, info) => {
	test.skip(info.project.name === 'mobile', 'the beat walk runs on desktop');
	test.setTimeout(240_000);
	const ctx = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await ctx.newPage();
	const errors = collectErrors(page);
	await page.goto('/quantization/#interval');
	await expect(page.getByRole('img', { name: /snapping/ })).toBeVisible();
	// Zero-length animations finish synchronously; no scene may end up in an effect loop.
	for (const route of ROUTES) {
		await page.goto(route);
		await hydrated(page);
		const count = Number((await page.locator('.where .count').textContent())?.split('/')[1]);
		for (let i = 1; i < count; i++) {
			await page.waitForTimeout(150);
			await page.getByRole('button', { name: 'Next beat' }).click();
		}
		await page.waitForTimeout(150);
	}
	expect(errors).toEqual([]);
	await ctx.close();
});

test('on a desktop window every beat fits without page scrolling', async ({ page }, info) => {
	test.skip(info.project.name === 'mobile', 'phones keep the scrolling layout');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1357, height: 948 });
	// Methodology is a long document and scrolls on purpose.
	for (const route of ROUTES.filter((r) => r !== '/methodology/')) {
		await page.goto(route);
		await hydrated(page);
		const count = Number((await page.locator('.where .count').textContent())?.split('/')[1]);
		for (let i = 1; i <= count; i++) {
			await page.waitForTimeout(200);
			const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
			expect(overflow, `${route} beat ${i}`).toBeLessThanOrEqual(1);
			if (i < count) await page.getByRole('button', { name: 'Next beat' }).click();
		}
	}
});

test('a short desktop window gets a dismissible size tip, once per visit', async ({ page }, info) => {
	test.skip(info.project.name === 'mobile', 'phones never get the tip');
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto('/');
	await hydrated(page);
	const tip = page.getByRole('status').filter({ hasText: 'larger window' });
	await expect(tip).toBeVisible();
	await page.getByRole('button', { name: 'Dismiss' }).click();
	await expect(tip).toHaveCount(0);
	await page.reload();
	await hydrated(page);
	await page.waitForTimeout(300);
	await expect(tip).toHaveCount(0);
});

test('a tall enough desktop window gets no size tip', async ({ page }, info) => {
	test.skip(info.project.name === 'mobile', 'desktop only');
	await page.setViewportSize({ width: 1357, height: 948 });
	await page.goto('/');
	await hydrated(page);
	await page.waitForTimeout(300);
	await expect(page.getByRole('status').filter({ hasText: 'larger window' })).toHaveCount(0);
});

test('no horizontal overflow at phone width', async ({ page }, info) => {
	test.skip(info.project.name !== 'mobile', 'mobile only');
	for (const route of ROUTES) {
		await page.goto(route);
		await page.waitForTimeout(400);
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
		expect(overflow, route).toBeLessThanOrEqual(1);
	}
});
