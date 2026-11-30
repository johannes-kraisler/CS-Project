// Chrome + Safari (WebKit) check of the production build. Not part of the site or its dependencies.
//
//   npm run build && npm run preview          # serves http://localhost:4173/CS-Project/
//   npm i --no-save playwright && npx playwright install chromium webkit
//   node tests/browser-check.mjs [url] [screenshotDir]
//
// In both engines it reports console errors, page errors, failed requests and sideways overflow
// (scrollWidth ≠ viewport width) while scrolling the whole page. At 1440×900 it also answers the
// quiz and adds the answers, then clicks a bar, a map dot and a bubble; at 390×844 it only scrolls
// (the site has no separate phone layout). Exits 1 on problems.
import { chromium, webkit } from 'playwright';

const URL = process.argv[2] ?? 'http://localhost:4173/CS-Project/';
const OUT = process.argv[3] ?? '.';
const SIZES = [
	[1440, 900],
	[390, 844]
];
let problems = 0;

for (const [engine, type] of [
	['chromium', chromium],
	['webkit', webkit]
]) {
	const browser = await type.launch({ headless: true });
	for (const [w, h] of SIZES) {
		const phone = w < 700;
		const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone && engine === 'chromium' });
		const page = await ctx.newPage();
		const log = [];
		page.on('console', (m) => m.type() === 'error' && log.push(`console: ${m.text()}`));
		page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
		page.on('requestfailed', (r) => log.push(`failed: ${r.url()} ${r.failure()?.errorText}`));
		page.on('response', (r) => r.status() >= 400 && log.push(`http ${r.status()}: ${r.url()}`));

		await page.goto(URL, { waitUntil: 'networkidle' });
		await page.waitForTimeout(800);

		// Scroll the whole page slowly, checking for sideways overflow on the way
		const widthBad = new Set();
		const height = await page.evaluate(() => document.documentElement.scrollHeight);
		for (let y = 0; y < height; y += Math.round(h * 0.4)) {
			await page.evaluate((y) => window.scrollTo(0, y), y);
			await page.waitForTimeout(120);
			const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
			if (sw !== cw) widthBad.add(`${sw}≠${cw}`);
		}
		if (widthBad.size) log.push(`scrollWidth: ${[...widthBad].join(', ')}`);

		if (phone) {
			console.log(`${engine} ${w}×${h}: ${log.length ? log.length + ' problem(s)' : 'clean'}`);
			for (const l of log) console.log('   ', l);
			problems += log.length;
			await ctx.close();
			continue;
		}

		// Quiz: answer all four and add
		await page.locator('.quiz').scrollIntoViewIfNeeded();
		for (const [name, i] of [['q-mh', 1], ['q-conn', 4], ['q-place', 0], ['q-hours', 2]]) {
			await page.locator(`input[name="${name}"]`).nth(i).check({ force: true });
		}
		await page.locator('button.add').click({ timeout: 5000 }).catch((e) => log.push(`quiz: ${e.message.split('\n')[0]}`));
		await page.waitForTimeout(400);
		if (!(await page.locator('button.remove').count())) log.push('quiz: answers were not added');

		// One bar, one map dot and one bubble
		const click = async (loc, what) => {
			try {
				await loc.scrollIntoViewIfNeeded();
				await page.waitForTimeout(900);
				await loc.click({ timeout: 4000, force: what === 'map dot' });
			} catch (e) {
				log.push(`${what}: ${e.message.split('\n')[0]}`);
			}
		};
		await click(page.locator('.bars button').first(), 'bar');
		const filtered = await page.locator('.chip').count();
		if (!filtered) log.push('bar: no filter chip after clicking a bar');
		// A dot inside the visible part of the map (the map opens zoomed to campus)
		try {
			await page.locator('.map svg').scrollIntoViewIfNeeded();
			await page.waitForTimeout(900);
			const xy = await page.evaluate(() => {
				const m = document.querySelector('.map svg').getBoundingClientRect();
				const d = [...document.querySelectorAll('circle.dot')].map((c) => c.getBoundingClientRect())
					.find((r) => r.width && r.left > m.left + 10 && r.right < m.right - 10 && r.top > m.top + 40 && r.bottom < m.bottom - 10);
				return d && [d.x + d.width / 2, d.y + d.height / 2];
			});
			if (!xy) log.push('map dot: no dot visible on the map');
			else if (phone) await page.touchscreen.tap(xy[0], xy[1]);
			else await page.mouse.click(xy[0], xy[1]);
			await page.waitForTimeout(300);
		} catch (e) {
			log.push(`map dot: ${e.message.split('\n')[0]}`);
		}
		if (!(await page.locator('.detail-name').count())) log.push('map dot: no place details shown');
		await click(page.locator('g.bubble').first(), 'bubble');
		if (!(await page.locator('.detail b').count())) log.push('bubble: no place list shown');

		await page.screenshot({ path: `${OUT}/${engine}-${w}.png` });
		console.log(`${engine} ${w}×${h}: ${log.length ? log.length + ' problem(s)' : 'clean'}`);
		for (const l of log) console.log('   ', l);
		problems += log.length;
		await ctx.close();
	}
	await browser.close();
}
process.exit(problems ? 1 : 0);
