# Data dictionary

Every data file behind *Where do we belong?*, with its fields, types, allowed values, units and the
cleaning applied. The cleaning rules come from `src/lib/survey0.js` (student survey) and the
`scripts/extract_*.py` scripts (City survey). Values and counts below were read from the files.

**Types:** nominal (categories without order), ordinal (ordered categories), discrete (counts or
whole numbers), continuous (measured numbers), date, coordinate (longitude / latitude).

| File | What it is | Used by |
|---|---|---|
| `static/survey_0.csv` | Raw student survey export (25 responses, 22 columns), 4 November 2026 | Chapter 02, read in the browser through `cleanRow` |
| `data/clean/survey_0_clean.csv` | The same 25 responses after `cleanRow` | Exported for checking (`npm run export-data`); the site does not read it |
| `src/lib/data/survey-by-age.json` | City survey Q1, Q2, Q3 by age group (weighted) | Chapter 01 age bar charts |
| `src/lib/data/mental-health-by-belonging.json` | City survey Q1 by sense of belonging (weighted) | Chapter 01 line chart, mental health |
| `src/lib/data/belonging-by-services.json` | City survey Q3 by use of community services (weighted) | Chapter 01 line chart, services; "What we can do" card |
| `static/toronto-neighbourhoods.geojson` | Outlines of Toronto's 158 neighbourhoods | Chapter 02 map |
| `static/22-083858-01-06_City of Toronto Public Survey_Table*.xlsx` | City of Toronto Public Survey tables (7,222 residents) | Source of the three JSON files |

`data/clean/city/*.json` are byte-for-byte copies of `src/lib/data/*.json`, made by
`npm run export-data`.

---

## 1. `static/survey_0.csv` (raw)

25 rows, one per student, 22 columns. The file is never edited; all cleaning happens in `cleanRow`.
It starts with a byte-order mark, which `cleanRow` strips from the first header.

**General rules (`cleanRow`):**
- Only the "(1)" columns (the student's favourite place) are used. **The "(2)" columns are
  ignored:** they describe a *second* favourite place, which only 10 of 25 students named, and
  the story compares one favourite place per student, so mixing in second places would count some
  students twice.
- Multi-select answers keep the **first** value (e.g. `4,5_-_Very_connected` → 4).
- Coded answers become readable labels (e.g. `Less_than_3` → "Less than 3 hours"); unknown codes
  have `_` replaced by spaces.
- Empty answers become `null` (empty in the clean CSV).

| Column | Description | Type | Allowed values / range (as found) | Units | Cleaning rule → clean field |
|---|---|---|---|---|---|
| `ObjectID` | Response number | discrete | 1–25, unique | – | Number → `id` |
| `GlobalID` | Survey platform ID | nominal | 25 unique UUIDs | – | **Ignored** (not needed; `ObjectID` identifies rows) |
| `How lonely do you feel? (0 - not at all, 10 - absolutely)` | Self-rated loneliness | ordinal | 0–10 (found 1–9) | scale points | First value, number → `loneliness` |
| `What is the name of your favorite place to socialize? (1)` | Favourite place, free text | nominal | 25 different names, e.g. "Hart House", "Madison Pub", "no" | – | Trimmed; long answers shortened (`NAME_SHORT`, e.g. "…cool events…" → "Cool events") → `placeName` |
| `How many hours weekly do you spend here? (1)` | Weekly time at the favourite place | ordinal | `Less_than_3`, `3-5`, `5-8`, `Greater_than_8` (one multi-select `5-8,Greater_than_8`) | hours per week | First value, recoded (`HOURS`) → `hours` |
| `What is the name of another favorite place to socialize? (2)` | Second favourite place | nominal | 10 answered, 15 empty | – | **Ignored** ("(2)" column) |
| `How many hours weekly do you spend here? (2)` | Time at the second place | ordinal | same codes; 14 empty | hours per week | **Ignored** ("(2)" column) |
| `CreationDate` | When the response was submitted | date | 11/4/2026 6:10:24 PM – 11/4/2026 10:25:00 PM | local time | Parsed with `%m/%d/%Y %I:%M:%S %p` → `created` |
| `Creator` | Platform account | nominal | all empty | – | **Ignored** |
| `EditDate` | Last edit time | date | same as `CreationDate` | local time | **Ignored** |
| `Editor` | Platform account | nominal | all empty | – | **Ignored** |
| `What is your age?` | Age group | ordinal | `18-25` (19), `26-35` (4), `36_or_greater` (2) | years | Recoded (`AGE`) → `age` |
| `In general, how would you rate your mental health?` | Self-rated mental health | ordinal | `Excellent`, `Very_good`, `Good`, `Fair`, `Poor` | – | Recoded (`MENTAL`) → `mentalHealth` |
| `Do you have a place you regularly go to socialize, outside of home, school, and work?` | Yes / no | nominal | `Yes` (14), `No` (11) | – | Kept as is → `hasPlace`. **Not used on the page:** many students answered "No" while still naming a café, park or lounge, so the page counts the "Not a Third Place" group instead |
| `How connected do you feel to the people at this place? (1)` | Connection at the favourite place | ordinal | `1_-_Not_connected_at_all`, `2`, `3`, `4`, `5_-_Very_connected`; 3 multi-selects | 1–5 scale | Leading digit of the first value → `connection` |
| `What type of place is this? (1)` | Ticked type of place | nominal | `Campus_space_(lounge_study_spac`, `Café_or_restaurant`, `Club_cultural_or_community_grou`, `Gym_or_recreation_centre`, `Library`, `Park_or_outdoor_space`, `Religious_or_spiritual_space`, `other`; 2 multi-selects | – | First value, recoded (`PLACE_TYPE`), then grouped into a Third Place group (see `placeType` below) |
| `Other - What type of place is this? (1)` | Free text when "other" was ticked | nominal | "The Bar", "Video game "; 23 empty | – | **Ignored**; the place **name** decides the group instead (`NAME_GROUP`) |
| `How connected do you feel to the people at this place? (2)` | Connection at the second place | ordinal | as (1); 15 empty | 1–5 scale | **Ignored** ("(2)" column) |
| `What type of place is this? (2)` | Type of the second place | nominal | as (1); 15 empty | – | **Ignored** ("(2)" column) |
| `Other - What type of place is this? (2)` | Free text for the second place | nominal | "Home"; 24 empty | – | **Ignored** ("(2)" column) |
| `x` | Longitude of the favourite place (1) | coordinate | −79.729 to −79.245 | decimal degrees (WGS 84) | Number → `x` |
| `y` | Latitude of the favourite place (1) | coordinate | 43.486 to 43.861 | decimal degrees (WGS 84) | Number → `y` |

---

## 2. `data/clean/survey_0_clean.csv`

25 rows, one column per `Response` field, written by `scripts/export_clean_data.mjs`. Empty cells
are `null`. Percentages on the page are unweighted shares of the students who answered.

| Field | Description | Type | Allowed values / range (as found) | Units | Cleaning rule |
|---|---|---|---|---|---|
| `id` | Response number | discrete | 1–25 | – | `ObjectID` as a number |
| `mentalHealth` | Self-rated mental health | ordinal | Excellent (6), Very good (2), Good (10), Fair (6), Poor (1) | – | `MENTAL` recode; shown best to worst |
| `connection` | Connection to people at the favourite place | ordinal | 1 (4), 2 (3), 3 (6), 4 (9), 5 (3) | 1–5 scale | First value's digit. **Strongly connected = 4–5, weakly connected = 1–2** |
| `placeName` | Favourite place name | nominal | 25 names | – | Trimmed; `NAME_SHORT` |
| `placeType` | Third Place group of the favourite place | nominal | Campus social space (4), Pub, bar, café (3), Friend's place (2), Gym or rec centre (3), Park or outdoors (2), Club or community group (2), Religious space (1), Events (1), Not a Third Place (7) | – | Ticked type → `TYPE_GROUP`; the place name overrides it when listed in `NAME_GROUP` (e.g. "Cafe" ticked as Library → Pub, bar, café; Bahen Centre → Not a Third Place; home, school, "no", World of Warcraft → Not a Third Place); Library and Other → Not a Third Place |
| `hours` | Weekly time at the favourite place | ordinal | Less than 3 hours (9), 3–5 hours (6), 5–8 hours (4), More than 8 hours (6) | hours per week | `HOURS` recode. The page groups these as Rarely, Occasionally, Frequently, Very frequently |
| `hasPlace` | Has a regular place to socialize | nominal | Yes (14), No (11) | – | Unchanged; not used on the page |
| `loneliness` | Self-rated loneliness | ordinal | 1–9 found (scale 0–10) | scale points | Number; not used on the page |
| `age` | Age group | ordinal | 18–25 (19), 26–35 (4), 36 or older (2) | years | `AGE` recode; not used on the page |
| `created` | Submission time | date | 2026-11-04 18:10:24 – 2026-11-04 22:25:00 | local time | Parsed, written as `YYYY-MM-DD HH:MM:SS` |
| `x` | Longitude of the favourite place | coordinate | −79.729 to −79.245 | decimal degrees | Number |
| `y` | Latitude of the favourite place | coordinate | 43.486 to 43.861 | decimal degrees | Number |

---

## 3. City of Toronto survey JSON (`src/lib/data/`)

All three are extracted from the weighted Excel tables by `scripts/extract_*.py` (openpyxl). Counts
are **weighted** numbers of respondents unless marked unweighted. Page percentages are shares of
**all** respondents in the group (the base), including "Don't know" and no answer.

### `survey-by-age.json` (from Table2, banner "Age2", columns A and O–S; `extract_age_data.py`)

| Field | Description | Type | Allowed values / range | Units | Cleaning rule |
|---|---|---|---|---|---|
| `source` | Source workbook | nominal | Table2_Weighted.xlsx | – | – |
| `ageGroups[].id` / `.label` | Age groups | ordinal | all (All ages), 18-24, 25-34, 18-34, 35-44, 45-54, 55+ | years | **`18-34` is not written by the script:** it was added as the **sum of the weighted counts** of 18-24 and 25-34 (never an average of percentages); checked for every answer |
| `questions[].id` | Question | nominal | `mental_health` (Q1, sheet 1), `belonging` (Q3, sheet 4), `services` (Q2, sheet 2) | – | – |
| `questions[].title` / `.question` | Short title / full wording | nominal | e.g. "Q1. In general, how is your mental health? Would you say:" | – | Question text from the sheet's 4th row |
| `questions[].base.{age}` | Weighted respondents in the group | continuous | e.g. all 7,222; 18-34 2,267; 55+ 2,581 | weighted respondents | "Base: All respondents" row |
| `questions[].unweightedBase.{age}` | Respondents actually surveyed | discrete | e.g. all 7,222; 18-34 1,660 | respondents | "Unweighted Base" row |
| `questions[].noAnswer.{age}` | Don't know + prefer not to say/answer | continuous | e.g. Q1 all 71 | weighted respondents | Sum of the non-answer rows |
| `questions[].answers[].label` | Answer | ordinal | Q1: Excellent, Very good, Good, Fair, Poor. Q3: Very strong, Somewhat strong, Somewhat weak, Very weak. Q2: Never, Occasionally (1–6), Frequently (7–12), Very frequently (13+) | – | Source labels shortened (e.g. "Excellent (5)" → "Excellent") |
| `questions[].answers[].counts.{age}` | Respondents giving the answer | continuous | 0 – base | weighted respondents | Copied from the answer row |

### `mental-health-by-belonging.json` (from Table1, sheet 1, banner "Belonging"; `extract_belonging_mental_health.py`)

| Field | Description | Type | Allowed values / range | Units | Cleaning rule |
|---|---|---|---|---|---|
| `question` | Q1 wording | nominal | "Q1. In general, how is your mental health? Would you say:" | – | – |
| `groups[]` | Columns | nominal | strong (Strong sense of belonging), weak (Weak sense of belonging), all | – | Strong = Very + Somewhat strong; Weak = Somewhat + Very weak (the table's banner) |
| `base.{group}` | Weighted respondents | continuous | all 7,222; strong 3,638; weak 3,101 | weighted respondents | "Base: All respondents" |
| `unweightedBase.{group}` | Respondents surveyed | discrete | all 7,222; strong 3,695; weak 3,035 | respondents | "Unweighted Base" |
| `answers[].label` / `.counts.{group}` | Mental health rating and its count | ordinal / continuous | Excellent … Poor; e.g. Excellent all 1,726 | weighted respondents | Labels shortened. The page divides `strong` and `weak` by `all` for each rating |
| `nets[]` | Top 2 / bottom 2 boxes | ordinal / continuous | "Excellent or very good" (all 3,771), "Fair or poor" (all 1,497) | weighted respondents | From the "Top/Bottom 2 Box (Net)" rows |

### `belonging-by-services.json` (from Table1, sheet 4, banner "Used service 12m"; `extract_services_belonging.py`)

| Field | Description | Type | Allowed values / range | Units | Cleaning rule |
|---|---|---|---|---|---|
| `groups[].label` | Use of community services in the past 12 months | ordinal | Never, Occasionally (1–6), Frequently (7–12), Very frequently (13+) | times in 12 months | Banner header "Occassionally" (sic) mapped to "Occasionally" |
| `groups[].base` | Weighted respondents | continuous | 605 – 3,478 | weighted respondents | "Base: All respondents" |
| `groups[].unweighted` | Respondents surveyed | discrete | 624 – 3,556 | respondents | "Unweighted Base". The line chart labels its points with this unweighted count |
| `groups[].veryStrong` / `.strong` / `.weak` | Share with very strong / strong / weak belonging | continuous | 0–100 (e.g. strong 42.4 → 69.9) | % of the group's weighted base | "Very Strong (4)", "Strong (Net)", "Weak (Net)" ÷ base × 100 |
| `spearman` | Rank correlation of service use and belonging | continuous | 0.185 | – | Weighted Spearman from the Q2 × Q3 cross-tab, excluding Don't know / no answer |
| `note` | How `spearman` was computed | nominal | text | – | – |

---

## 4. `static/toronto-neighbourhoods.geojson`

A GeoJSON `FeatureCollection` of 158 neighbourhood outlines, drawn under the student map.

| Field | Description | Type | Allowed values / range | Units | Cleaning rule |
|---|---|---|---|---|---|
| `features[].properties.name` | Neighbourhood name | nominal | 158 names, e.g. "South Eglinton-Davisville", "University", "Annex" | – | None; used as the hover label and the zoomed-in map label |
| `features[].geometry` | Outline | coordinate | `MultiPolygon` for every feature | decimal degrees (longitude, latitude) | None; projected with d3 `geoMercator` fitted to the city |

---

## 5. City of Toronto Public Survey tables (`static/*.xlsx`)

`22-083858-01-06_City of Toronto Public Survey_…` from the City of Toronto (7,222 residents,
weighted results). Each `Table1`–`Table6_Weighted` workbook has an `Index` sheet and one sheet per
table (49 tables, sheets `1`, `2`, …): the same questions, cross-tabulated by different column
groups ("banners"). Rows are answers; columns are groups of respondents; cells are weighted counts.

| Workbook | Banners (column groups) | Used |
|---|---|---|
| `Table0_data_map.xlsx` | Not a table: `Variable Information` (296 variables, e.g. `Q1`, `Q2`, `Q3`, `MRK_NEIGHBOURHOOD`) and `Variable Values` (answer codes) | Reference only |
| `Table1_Weighted.xlsx` | Total, Used service 12m, Belonging, Service satisfaction, Personal safety satisfaction, Experienced / Witnessed incident 12m, Know how / Feel comfortable to report, Disability, Born in Canada, Time in Canada, Gender, Religion 1–2, HH Income | Sheet 1 × Belonging; sheet 4 × Used service 12m |
| `Table2_Weighted.xlsx` | Total, Ethnicity, Age1, Age2, Disability1–2, Gender, Completion Type | Sheets 1, 2, 4 × Age2 |
| `Table3`–`Table6_Weighted.xlsx` | Total plus neighbourhoods (Agincourt North … Yorkdale-Glen Park, split across the four files) | Not used |

Fields of the tables the site uses:

| Field (row or column) | Description | Type | Allowed values / range | Units | Cleaning rule |
|---|---|---|---|---|---|
| Q1 rows (sheet 1) | "In general, how is your mental health?" | ordinal | Excellent (5), Very good (4), Good (3), Fair (2), Poor (1), Don't know, Prefer not to say; nets Top 2 Box, Bottom 2 Box | weighted respondents | Labels shortened; non-answers summed into `noAnswer` |
| Q2 rows (sheet 2) | "How frequently have you used a community-based service or program in your neighbourhood in the past 12 months?" | ordinal | Never (0 times), Occasionally (1-6), Frequently (7-12), Very Frequently (13+), Don't Know, Prefer not to answer | weighted respondents | As Q1 |
| Q3 rows (sheet 4) | "How would you describe your sense of belonging to your local community?" | ordinal | Very Strong (4), Somewhat Strong (3), Somewhat Weak (2), Very Weak (1), Strong (Net), Weak (Net), Don't Know, Prefer not to answer | weighted respondents | As Q1; Strong/Weak (Net) used for the services chart |
| `Unweighted Base` row | Respondents surveyed in each column | discrete | e.g. Total 7,222 | respondents | Copied |
| `Base: All respondents` row | Weighted respondents in each column | continuous | e.g. Total 7,222 | weighted respondents | Copied; the denominator of every page percentage |
| Age2 columns (Table2, letters A, O–S) | Total, 18-24, 25-34, 35-44, 45-54, 55-100 | ordinal | – | years | 55-100 labelled "55+"; 18-24 and 25-34 summed into 18-34 |
| Belonging columns (Table1) | Strong, Weak | ordinal | – | – | – |
| Used service 12m columns (Table1) | Never, Occassionally (sic), Frequently, Very Frequently | ordinal | – | times in 12 months | – |
| `Variable Values` (Table0) | Answer codes, e.g. Q1 1 = Excellent … 5 = Poor, 6 = Don't know, 7 = Prefer not to say | ordinal | – | – | Reference only |
