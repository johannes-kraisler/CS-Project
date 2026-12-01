// Export the cleaned data the site uses, for the process book and for checking.
//
//   npm run export-data
//
// - static/survey_0.csv (never changed) → every row through cleanRow (src/lib/survey0.js) →
//   data/clean/survey_0_clean.csv, one column per Response field.
// - src/lib/data/*.json (the City survey figures used in Chapter 01) → data/clean/city/.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvFormat, csvParse } from 'd3-dsv';
import { cleanRow } from '../src/lib/survey0.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'static', 'survey_0.csv');
const OUT_DIR = join(ROOT, 'data', 'clean');
const CITY_IN = join(ROOT, 'src', 'lib', 'data');
const CITY_OUT = join(OUT_DIR, 'city');

/** Column order of the clean CSV (the Response fields). */
const FIELDS = ['id', 'mentalHealth', 'connection', 'placeName', 'placeType', 'hours', 'hasPlace', 'loneliness', 'age', 'created', 'x', 'y'];

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** Local date and time as YYYY-MM-DD HH:MM:SS (the survey's own clock, no time-zone shift). @param {Date} d */
const formatDate = (d) =>
	`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// cleanRow strips the byte-order mark from the first header itself, as in the browser
const rows = csvParse(readFileSync(RAW, 'utf8')).map((r) => cleanRow(/** @type {Record<string, string>} */ (r)));

const out = rows.map((r) =>
	Object.fromEntries(
		FIELDS.map((f) => {
			const v = r[/** @type {keyof typeof r} */ (f)];
			return [f, v == null ? '' : v instanceof Date ? formatDate(v) : String(v)];
		})
	)
);

mkdirSync(CITY_OUT, { recursive: true });
writeFileSync(join(OUT_DIR, 'survey_0_clean.csv'), csvFormat(out, FIELDS) + '\n');
const city = readdirSync(CITY_IN).filter((f) => f.endsWith('.json'));
for (const f of city) copyFileSync(join(CITY_IN, f), join(CITY_OUT, f));

console.log(`data/clean/survey_0_clean.csv: ${out.length} rows, ${FIELDS.length} columns`);
console.log(`data/clean/city/: ${city.join(', ')}`);
if (out.length !== 25) {
	console.error(`Expected 25 survey rows, got ${out.length}`);
	process.exit(1);
}
