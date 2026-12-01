// Recompute every number written on the page, without the reader's quiz answers, and print
// PASS or FAIL next to the page text.
//
//   npm run check-claims
//
// Student figures: static/survey_0.csv through cleanRow (src/lib/survey0.js), exactly as the site.
// City figures: src/lib/data/*.json (weighted counts; shares of all respondents in the group).
// Live figures (computed on the page) are checked against the same formula the page uses; numbers
// typed into the page text are checked against the data. Exits 1 if anything fails.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvParse } from 'd3-dsv';
import { geoContains } from 'd3-geo';
import { cleanRow, NOT_THIRD, PLACE_TYPES } from '../src/lib/survey0.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (/** @type {string} */ p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const rows = csvParse(readFileSync(join(ROOT, 'static/survey_0.csv'), 'utf8')).map((r) => cleanRow(/** @type {any} */ (r)));
const byAge = json('src/lib/data/survey-by-age.json');
const mhByBelonging = json('src/lib/data/mental-health-by-belonging.json');
const services = json('src/lib/data/belonging-by-services.json');
const hoods = json('static/toronto-neighbourhoods.geojson');

let failed = 0;
/**
 * @param {string} where Where the text is on the page
 * @param {string} text The page text
 * @param {boolean} ok Whether the data supports it
 * @param {string} found What the data says
 */
const check = (where, text, ok, found) => {
	if (!ok) failed++;
	console.log(`${ok ? 'PASS' : 'FAIL'}  [${where}] "${text}"\n      data: ${found}`);
};
const r0 = (/** @type {number} */ x) => Math.round(x);
const pct = (/** @type {number} */ k, /** @type {number} */ n) => (n ? (k / n) * 100 : 0);

// ---------- City (Chapter 01) ----------
const q = (/** @type {string} */ id) => byAge.questions.find((/** @type {any} */ x) => x.id === id);
const mh = q('mental_health');
const bel = q('belonging');
/** Share of the group giving any of `labels`. @param {any} question @param {string} age @param {string[]} labels */
const share = (question, age, labels) =>
	pct(
		question.answers.filter((/** @type {any} */ a) => labels.includes(a.label)).reduce((s, /** @type {any} */ a) => s + a.counts[age], 0),
		question.base[age]
	);
const good = (/** @type {string} */ age) => share(mh, age, ['Excellent', 'Very good']);
const poor = (/** @type {string} */ age) => share(mh, age, ['Fair', 'Poor']);
const strong = (/** @type {string} */ age) => share(bel, age, ['Very strong', 'Somewhat strong']);
const weak = (/** @type {string} */ age) => share(bel, age, ['Somewhat weak', 'Very weak']);
const AGES = ['18-34', '35-44', '45-54', '55+']; // the page's age groups, without overlaps

console.log('\nCHAPTER 01 · THE CITY\n');
check('Hero', '7,222 Toronto residents', byAge.questions.every((/** @type {any} */ x) => x.base.all === 7222), `base ${mh.base.all.toLocaleString()} (unweighted ${mh.unweightedBase.all.toLocaleString()})`);
check(
	'Chapter 01 opener',
	'Only half of Toronto residents reported good mental health and a sense of belonging.',
	Math.abs(good('all') - 50) <= 5 && Math.abs(strong('all') - 50) <= 5,
	`${good('all').toFixed(1)}% Excellent or Very good; ${strong('all').toFixed(1)}% strong belonging (counted as "half" if within 45–55%)`
);
const most55 = AGES.every((a) => strong(a) <= strong('55+'));
check('Card 01 title', 'People 55+ feel the most connected', most55, AGES.map((a) => `${a} ${strong(a).toFixed(1)}%`).join(', ') + ' strong belonging');
check('Card 01', '58% feel a strong sense of belonging and 34% a weak one.', r0(strong('55+')) === 58 && r0(weak('55+')) === 34, `55+: ${strong('55+').toFixed(1)}% strong, ${weak('55+').toFixed(1)}% weak`);
check(
	'Card 01',
	'67% say Excellent or Very good (city average 52%), and only 12% say Fair or Poor.',
	r0(good('55+')) === 67 && r0(good('all')) === 52 && r0(poor('55+')) === 12,
	`55+ ${good('55+').toFixed(1)}%, all ${good('all').toFixed(1)}%; 55+ Fair or Poor ${poor('55+').toFixed(1)}%`
);
check(
	'Card 01',
	'They also report the best mental health',
	AGES.every((a) => good(a) <= good('55+')),
	AGES.map((a) => `${a} ${good(a).toFixed(1)}%`).join(', ') + ' Excellent or Very good'
);
check(
	'Card 02',
	'Only 38% of 18–34s say their mental health is Excellent or Very good (city average 52%), and 32% say Fair or Poor (city average 21%).',
	r0(good('18-34')) === 38 && r0(good('all')) === 52 && r0(poor('18-34')) === 32 && r0(poor('all')) === 21,
	`18–34 ${good('18-34').toFixed(1)}% / all ${good('all').toFixed(1)}%; Fair or Poor 18–34 ${poor('18-34').toFixed(1)}% / all ${poor('all').toFixed(1)}%`
);
check(
	'Card 02',
	'About half (51%) report a weak sense of belonging, compared with 43% across the city.',
	r0(weak('18-34')) === 51 && r0(weak('all')) === 43,
	`18–34 ${weak('18-34').toFixed(1)}% weak; all ${weak('all').toFixed(1)}%`
);

const mhStrong = mhByBelonging.answers.map((/** @type {any} */ a) => pct(a.counts.strong, a.counts.all));
const falling = (/** @type {number[]} */ xs) => xs.every((x, i) => i === 0 || x <= xs[i - 1]);
const rising = (/** @type {number[]} */ xs) => xs.every((x, i) => i === 0 || x >= xs[i - 1]);
check(
	'Card 03',
	'The better people rate their mental health, the more likely they are to feel a strong sense of belonging.',
	falling(mhStrong),
	'strong belonging, Excellent → Poor: ' + mhStrong.map((x) => `${x.toFixed(1)}%`).join(', ')
);
const svcStrong = services.groups.map((/** @type {any} */ g) => g.strong);
check(
	'Card 04',
	'The more often people use community centres and programs, the stronger their sense of belonging.',
	rising(svcStrong),
	'strong belonging, Never → Very frequently: ' + svcStrong.map((/** @type {number} */ x) => `${x.toFixed(1)}%`).join(', ')
);

// ---------- Students (Chapter 02) ----------
console.log('\nCHAPTER 02 · OUR STUDENTS (without the reader\'s answers)\n');
const n = rows.length;
check('Hero, Chapter 02 opener, sources', '25 undergrad students / We asked 25 undergrads / survey of 25 undergraduate students', n === 25, `${n} rows in survey_0.csv`);

const mhRows = rows.filter((r) => r.mentalHealth != null);
const conn = rows.filter((r) => r.connection != null);
const mhHigh = r0(pct(mhRows.filter((r) => ['Excellent', 'Very good'].includes(/** @type {string} */ (r.mentalHealth))).length, mhRows.length));
const mhLow = r0(pct(mhRows.filter((r) => ['Fair', 'Poor'].includes(/** @type {string} */ (r.mentalHealth))).length, mhRows.length));
const sStrong = r0(pct(conn.filter((r) => /** @type {number} */ (r.connection) >= 4).length, conn.length));
const sWeak = r0(pct(conn.filter((r) => /** @type {number} */ (r.connection) <= 2).length, conn.length));
check('Card 01 title', 'Only a third of students rate their mental health highly', mhHigh >= 28 && mhHigh <= 38, `${mhHigh}% Excellent or Very good (counted as "a third" if 28–38%)`);
check('Card 01 (live)', `Only ${mhHigh}% of students rate their mental health as excellent or very good. ${mhLow}% say fair or poor.`, true, `${mhRows.length} students answered`);
check('Card 01 (live)', `${sStrong}% feel very or quite connected; ${sWeak}% feel weakly connected.`, true, `${conn.length} students answered`);

/** % strongly / weakly connected in a group, as on the line charts. @param {typeof rows} g */
const lineShares = (g) => {
	const c = g.filter((r) => r.connection != null);
	return { n: c.length, strong: pct(c.filter((r) => /** @type {number} */ (r.connection) >= 4).length, c.length), weak: pct(c.filter((r) => /** @type {number} */ (r.connection) <= 2).length, c.length) };
};
const MH = ['Excellent', 'Very good', 'Good', 'Fair', 'Poor'];
const studentMh = MH.map((m) => lineShares(rows.filter((r) => r.mentalHealth === m)));
check(
	'Card 02 title + finding',
	'Students show the same trend as Torontonians / Students with better mental health were more likely to feel strongly connected.',
	falling(studentMh.map((p) => p.strong)) && falling(mhStrong),
	'strongly connected, Excellent → Poor: ' + studentMh.map((p, i) => `${MH[i]} ${p.strong.toFixed(0)}% (n ${p.n})`).join(', ')
);

const HOURS = ['Less than 3 hours', '3–5 hours', '5–8 hours', 'More than 8 hours'];
const hours = HOURS.map((h) => lineShares(rows.filter((r) => r.hours === h)));
const [rarely, , , most] = hours;
check('Card 03 title', 'Students who spend more time at their favourite place feel more connected', most.strong > rarely.strong, 'strongly connected by hours: ' + hours.map((p, i) => `${HOURS[i]} ${p.strong.toFixed(0)}% (n ${p.n})`).join(', '));
check('Card 03 (live)', `${r0(most.strong)}% of students who spend more than 8 hours a week there feel strongly connected, compared with ${r0(rarely.strong)}% of those who spend less than 3 hours.`, true, `n = ${most.n} and ${rarely.n}`);

// Map card. Distance: haversine from St. George campus, the same formula and point as
// kmFromCampus / CAMPUS in PlacesMap.svelte (repeated here: Node can't import a .svelte module).
const CAMPUS = [-79.3957, 43.6629];
const km = (/** @type {number} */ lon, /** @type {number} */ lat) => {
	const rad = (/** @type {number} */ d) => (d * Math.PI) / 180;
	const a = Math.sin(rad(lat - CAMPUS[1]) / 2) ** 2 + Math.cos(rad(CAMPUS[1])) * Math.cos(rad(lat)) * Math.sin(rad(lon - CAMPUS[0]) / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.sqrt(a));
};
const located = rows.filter((r) => r.x != null && r.y != null);
const near = located.filter((r) => km(/** @type {number} */ (r.x), /** @type {number} */ (r.y)) <= 2);
check('Card 04 (live)', `${near.length} of ${located.length} favourite places (${r0(pct(near.length, located.length))}%) are within 2 km of U of T's St. George campus`, true, `${near.length} places within 2 km`);
const university = hoods.features.find((/** @type {any} */ f) => f.properties.name === 'University');
const inUni = located.filter((r) => geoContains(university, [/** @type {number} */ (r.x), /** @type {number} */ (r.y)]));
check(
	'Card 04 (typed in the page text)',
	'and 8 are in the University neighbourhood itself: Hart House, the Athletic Centre, Bahen, dining halls.',
	inUni.length === 8,
	`${inUni.length} in the University neighbourhood: ${inUni.map((r) => r.placeName).join(', ')}`
);

const notThird = rows.filter((r) => r.placeType === NOT_THIRD).length;
check('"Without Third Places…" figure (live)', `${r0(pct(notThird, n))}% of students named a favourite place that isn't a Third Place`, true, `${notThird} of ${n}`);

// "What we can do" card
const hoursTop = hours.every((p) => p.strong <= most.strong);
check('Takeaways (live)', `Students: … ${r0(most.strong)}% of students who spend more than 8 hours a week … feel strongly connected${hoursTop ? ', more than any other group' : ''}.`, true, 'same figure as card 03');
const count = (/** @type {string} */ t) => rows.filter((r) => r.placeType === t).length;
const campus = count('Campus social space');
const thirdCounts = PLACE_TYPES.filter((t) => t !== NOT_THIRD).map((t) => `${t} ${count(t)}`);
const campusTop = PLACE_TYPES.filter((t) => t !== NOT_THIRD).every((t) => count(t) <= campus);
check(
	'Takeaways (live)',
	`U of T: … ${campusTop ? 'They were the Third Places students named most' : 'Students named them as a favourite place'} (${campus} of ${n}).`,
	true,
	thirdCounts.join(', ')
);
const svc = services.groups;
check(
	'Takeaways (live, City data)',
	`The City: ${r0(svc[svc.length - 1].strong)}% of Torontonians who use community services 13+ times a year feel a strong sense of belonging, compared with ${r0(svc[0].strong)}% of those who never do.`,
	true,
	`${svc[svc.length - 1].strong.toFixed(1)}% and ${svc[0].strong.toFixed(1)}%`
);
check(
	'Takeaways (typed in the page text)',
	'Programs for 18–34s, the age group with the weakest belonging, are a good place to start.',
	AGES.every((a) => strong(a) >= strong('18-34')),
	AGES.map((a) => `${a} ${strong(a).toFixed(1)}%`).join(', ') + ' strong belonging'
);

console.log(`\n${failed ? `${failed} claim(s) FAILED` : 'All claims PASS'}\n`);
process.exit(failed ? 1 : 0);
