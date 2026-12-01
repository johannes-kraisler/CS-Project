# Where do we belong?

*How age, community space, and belonging impact mental health in Toronto, and places that can
change this.*

A scrollytelling website about wellbeing, sense of belonging and **Third Places** in Toronto,
drawn in a hand-made "sketchbook" style. It is a University of Toronto course project.

The story has two chapters:

1. **The city.** Weighted results from the City of Toronto Public Survey (7,222 residents): how
   mental health and belonging differ by age, and how belonging relates to mental health and to
   the use of community services.
2. **Our students.** Our own survey of 25 University of Toronto undergraduates (4 November 2026):
   their mental health, connection, time spent at a favourite place, where those places are on a
   map, and which of them are Third Places (Ray Oldenburg's places outside home and work where
   people go to socialize). Readers can add their own answers in a short quiz and see themselves in
   the charts. The answers stay in the browser and are never stored or sent.

**Team:** Anastasiia Lemish, Benny Konishi

## Links

- **Live website:** https://johannes-kraisler.github.io/CS-Project/
- **Video:** _add link_
- **Process book:** [_add link_ (colour-blindness checks are in `docs/process-book/colour-checks/`)](https://docs.google.com/document/d/1RZtR1VfwMnSE_NJVpnt4HA43cE_6OzKDwV5oTQfj_T8/edit?usp=sharing)

## Running it

Requires [Node.js](https://nodejs.org/) (version 24 is used for deployment).

```sh
npm install          # install dependencies
npm run dev          # start the dev server at http://localhost:5173/
npm run build        # build the static site into build/
npm run preview      # preview the build at http://localhost:4173/CS-Project/
```

Type-check with `npx svelte-check --threshold error`.

### Browser check

`tests/browser-check.mjs` loads the production build in Chrome and Safari (WebKit) at desktop
(1440×900) and phone (390×844) sizes. It reports console errors, failed requests and sideways
scrolling, and at desktop size it also fills in the quiz and clicks a bar, a map dot and a bubble.
Playwright is not a project dependency, so install it just for the check:

```sh
npm run build && npm run preview                     # in one terminal
npm i --no-save playwright && npx playwright install chromium webkit
node tests/browser-check.mjs                         # exits 1 if it finds problems
```

### Deployment

Every push to `main` builds the site and publishes it to GitHub Pages through
`.github/workflows/deploy.yml`. Production builds are served under the `/CS-Project` base path
(set in `vite.config.js`), so files in `static/` are loaded with `asset()` from `$app/paths`.

## Libraries used

| Library | Used for |
|---|---|
| [Svelte 5](https://svelte.dev/) and [SvelteKit 3](https://svelte.dev/docs/kit) | Components, reactivity and the static site build (`@sveltejs/adapter-static`) |
| [D3 7](https://d3js.org/) | Scales, shapes, circle packing, map projection, zoom, CSV/JSON loading |
| [Scrollama](https://github.com/russellsamora/scrollama) | Scroll-triggered story steps |
| [Vite](https://vite.dev/) | Dev server and bundling |
| [Google Fonts](https://fonts.google.com/): Caveat, Kalam, Patrick Hand | Hand-lettered display, body and label text |
| [openpyxl](https://openpyxl.readthedocs.io/) (Python) | Data scripts that extract the City survey tables |

Colours use the colour-blind-safe [Okabe-Ito](https://jfly.uni-koeln.de/color/) palette.

## Folder structure

```
.
├── src/
│   ├── routes/
│   │   ├── +page.svelte        # page order: hero, chapter openers, both stories, sources
│   │   ├── +layout.svelte      # fonts and shared SVG "pen wobble" filters
│   │   └── +layout.js          # prerender the site as static HTML
│   └── lib/
│       ├── components/         # story sections and charts (Story, StudentStory, BarChart,
│       │                       #   BelongingLines, SurveyBars, PlacesMap, PlaceCloud, Tooltip, …)
│       ├── data/               # Chapter 01 figures (JSON) extracted from the City survey
│       ├── styles/theme.css    # colour tokens, fonts and shared layout
│       ├── sources.js          # source line shown under every chart
│       └── survey0.js          # cleaning and grouping rules for the student survey
├── static/                     # files served as-is
│   ├── survey_0.csv            # raw student survey (never edited; cleaned in survey0.js)
│   ├── *_Table1–6_Weighted.xlsx  # City of Toronto Public Survey tables
│   ├── toronto-neighbourhoods.geojson
│   └── *.jpg                   # images (Ray Oldenburg, Third Places illustration)
├── scripts/                    # Python scripts that turn the survey tables into src/lib/data/*.json
├── tests/browser-check.mjs     # Chrome + Safari check of the production build
├── docs/process-book/          # process book material (colour-blindness checks)
├── .github/workflows/          # GitHub Pages deployment
├── CLAUDE.md                   # project rules: story structure, data, design and writing style
└── vite.config.js              # SvelteKit/Vite configuration
```

- **Code:** `src/`
- **Data:** raw data in `static/`, processed Chapter 01 data in `src/lib/data/`, and the scripts
  that produce it in `scripts/`
- **Process book:** _add link_; supporting material in `docs/process-book/`

## Data sources

- City of Toronto,
  [Toronto Community Survey Results](https://www.ontariohealthprofiles.ca/toronto-community-survey/#key-results)
  (weighted data tables).
- Our own survey of 25 undergraduate students at the University of Toronto, 4 November 2026.
