<script module>
	/** U of T St. George campus, [longitude, latitude] */
	export const CAMPUS = /** @type {[number, number]} */ ([-79.3957, 43.6629]);

	/** Great-circle (haversine) distance in km from the campus to [longitude, latitude]. */
	export const kmFromCampus = (/** @type {[number, number]} */ [lon, lat]) => {
		const rad = (/** @type {number} */ d) => (d * Math.PI) / 180;
		const dLat = rad(lat - CAMPUS[1]);
		const dLon = rad(lon - CAMPUS[0]);
		const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(CAMPUS[1])) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
		return 2 * 6371 * Math.asin(Math.sqrt(a));
	};
</script>

<script>
	import { onMount } from 'svelte';
	import { geoMercator, geoPath, json, select, zoom as d3zoom, zoomIdentity } from 'd3';
	import { asset } from '$app/paths';
	import { inview } from '#lib/inview.js';
	import { reducedMotion } from '#lib/motion.js';
	import { NOT_THIRD, PLACE_STYLE, placeStyle } from '#lib/survey0.js';
	import { studentSource } from '#lib/sources.js';
	import Tooltip, { clearsTip, tipAtElement, tipAtPointer } from './Tooltip.svelte';

	/**
	 * Zoomable map of students' favourite places (x / y columns of survey_0.csv, which belong to
	 * the "(1)" place). Dots are coloured by type of place, the same colours as the word cloud.
	 * Zoom: buttons, drag to pan, Ctrl/Cmd + scroll or pinch (plain scrolling keeps scrolling the page).
	 * @type {{
	 *   rows: import('#lib/survey0.js').Response[],
	 *   total: number,
	 *   autoCampus?: boolean
	 * }}
	 */
	// autoCampus: when the map first comes into view, start on the whole city and fly in to campus.
	let { rows, total, autoCampus = false } = $props();
	let seen = $state(false);
	let flown = false;

	const W = 760;
	const H = 500;

	/** @type {any} */
	let geo = $state(null);
	let loadError = $state('');
	let k = $state(1); // current zoom scale, used to keep dots and text the same size on screen
	/** @type {number | null} */
	let selectedId = $state(null);

	/** @type {SVGSVGElement} */
	let svgEl;
	/** @type {any} */
	let zoomBehaviour;

	let located = $derived(rows.filter((r) => r.x != null && r.y != null));

	// Fit the projection to Toronto plus every point (some places are outside the city).
	let projection = $derived.by(() => {
		const p = geoMercator();
		const pts = located.map((r) => /** @type {[number, number]} */ ([r.x, r.y]));
		/** @type {any} */
		const fc = {
			type: 'FeatureCollection',
			features: [...(geo?.features ?? []), ...(pts.length ? [{ type: 'Feature', geometry: { type: 'MultiPoint', coordinates: pts } }] : [])]
		};
		if (fc.features.length) p.fitExtent([[16, 16], [W - 16, H - 16]], fc);
		return p;
	});
	let path = $derived(geoPath(projection));
	// Neighbourhood name positions, shown only when zoomed in enough to read them.
	let hoodLabels = $derived(
		(geo?.features ?? []).map((/** @type {any} */ f) => ({ name: f.properties.name, xy: path.centroid(f) }))
	);

	/** Dot colour = the place type's colour in the word cloud */
	const colorOf = (/** @type {string | null} */ t) => (t ? placeStyle(t).color : 'var(--muted)');
	// Legend: only the place types that appear on the map, in the cloud's order
	let legend = $derived(
		Object.keys(PLACE_STYLE)
			.filter((t) => located.some((r) => r.placeType === t))
			.map((t) => ({ id: t, ...placeStyle(t) }))
	);
	// Two-part legend: Third Place groups, then everything else
	let legendGroups = $derived([
		{ head: 'Third Places', items: legend.filter((g) => g.id !== NOT_THIRD) },
		{ head: 'Not a Third Place', items: legend.filter((g) => g.id === NOT_THIRD) }
	]);

	let points = $derived(
		located.map((r) => {
			const [px, py] = projection([/** @type {number} */ (r.x), /** @type {number} */ (r.y)]) ?? [0, 0];
			return { ...r, px, py };
		})
	);
	// Legend filter: click place types to show only those dots (several can be on; none = all)
	/** @type {string[]} */
	let shownTypes = $state([]);
	const isShown = (/** @type {{ placeType: string | null }} */ p) =>
		!shownTypes.length || shownTypes.includes(p.placeType ?? '');
	const toggleType = (/** @type {string} */ t) =>
		(shownTypes = shownTypes.includes(t) ? shownTypes.filter((x) => x !== t) : [...shownTypes, t]);
	let shownCount = $derived(points.filter(isShown).length);
	// Students whose answer has no location (the reader's quiz answer), so they can't be on the map
	let youUnmapped = $derived(rows.some((r) => r.id === -1 && (r.x == null || r.y == null)));
	let countNote = $derived(
		[shownTypes.length ? 'filtered' : '', youUnmapped ? 'your answer has no location' : ''].filter(Boolean).join('; ')
	);
	let selected = $derived(points.find((p) => p.id === selectedId && isShown(p)) ?? null);
	let campusXY = $derived(projection(CAMPUS) ?? [0, 0]);

	/** @type {import('./Tooltip.svelte').Tip | null} */
	let tip = $state(null);
	/** @param {{ placeName: string, placeType: string | null, connection: number | null }} p */
	const tipText = (p) => /** @type {[string, string[]]} */ ([
		p.placeName || 'Unnamed place',
		[p.placeType ? placeStyle(p.placeType).name : 'Type not given', `Connection: ${p.connection ?? '–'} out of 5`]
	]);

	// d3 ships no types here, and .transition() is added to selections at runtime by d3-transition
	const svgSel = () => /** @type {any} */ (select(svgEl));
	/** @param {number} factor */
	const zoomBy = (factor) => svgSel().transition().duration(350).call(zoomBehaviour.scaleBy, factor);
	const reset = () => svgSel().transition().duration(450).call(zoomBehaviour.transform, zoomIdentity);
	const toCampus = (duration = 650) => {
		const [cx, cy] = campusXY;
		const s = 14;
		svgSel()
			.transition()
			.duration(reducedMotion() ? 0 : duration)
			.call(zoomBehaviour.transform, zoomIdentity.translate(W / 2 - s * cx, H / 2 - s * cy).scale(s));
	};

	onMount(() => {
		json(asset('toronto-neighbourhoods.geojson'))
			.then((g) => (geo = g))
			.catch((e) => (loadError = `Couldn't load the map outline: ${e.message}`));

		zoomBehaviour = /** @type {any} */ (d3zoom())
			.scaleExtent([1, 60])
			.translateExtent([[-W, -H], [2 * W, 2 * H]])
			// Wheel only zooms with Ctrl/Cmd held, so normal scrolling keeps moving the story.
			// Touch: only pinch (two fingers) is captured; one finger scrolls the page.
			.filter((/** @type {any} */ e) => {
				if (e.type === 'wheel') return e.ctrlKey || e.metaKey;
				if (e.type === 'touchstart') return e.touches?.length > 1;
				return !e.button;
			})
			.on('zoom', (/** @type {any} */ e) => {
				select(svgEl).select('g.world').attr('transform', e.transform);
				k = e.transform.k;
			});
		select(svgEl).call(zoomBehaviour).on('dblclick.zoom', null);
		return () => select(svgEl).on('.zoom', null);
	});

	// Scroll-triggered fly-in: city overview first, then a slow zoom to campus once the outline has loaded.
	$effect(() => {
		if (!autoCampus || flown || !seen || !geo) return;
		flown = true;
		const t = setTimeout(() => toCampus(2200), reducedMotion() ? 0 : 1100);
		return () => clearTimeout(t);
	});
</script>

<figure class="chart">
	<figcaption>
		<h2>Where students usually connect</h2>
		<p class="sub">Favourite places named by the students we surveyed</p>
	</figcaption>

	<div class="controls">
		<div class="zoom-buttons" role="group" aria-label="Map zoom">
			<button type="button" onclick={() => zoomBy(1.8)} aria-label="Zoom in">+</button>
			<button type="button" onclick={() => zoomBy(1 / 1.8)} aria-label="Zoom out">−</button>
			<button type="button" onclick={() => toCampus()}>Zoom to campus</button>
			<button type="button" onclick={reset}>Reset</button>
		</div>
	</div>

	<div class="map" use:inview={() => (seen = true)}>
		<svg bind:this={svgEl} viewBox="0 0 {W} {H}" role="img" aria-label="Map of {points.length} students' favourite places in and around Toronto">
			<g class="world">
				{#if geo}
					{#each geo.features as f (f.properties.name)}
						<path class="hood" d={path(f)}><title>{f.properties.name}</title></path>
					{/each}
				{/if}

				{#if k >= 5}
					{#each hoodLabels as h (h.name)}
						<text class="hood-label" transform="translate({h.xy[0]},{h.xy[1]}) scale({1 / k})" text-anchor="middle">{h.name}</text>
					{/each}
				{/if}

				<!-- U of T St. George campus marker (label hidden when zoomed in, so it doesn't cover places) -->
				<g class="campus" transform="translate({campusXY[0]},{campusXY[1]}) scale({1 / k})">
					<circle r="22" />
					{#if k < 5}
						<text y="-28" text-anchor="middle">U of T St. George</text>
					{/if}
				</g>

				{#each points as p (p.id)}
					<g transform="translate({p.px},{p.py}) scale({1 / k})" class="pin" class:hidden={!isShown(p)} aria-hidden={!isShown(p)}>
						<circle
							class="dot"
							class:not-third={p.placeType === NOT_THIRD}
							class:sel={p.id === selectedId}
							r={p.id === selectedId ? 9 : 6.5}
							fill={colorOf(p.placeType)}
							role="button"
							tabindex={isShown(p) ? 0 : -1}
							aria-label="{p.placeName || 'Unnamed place'}, {p.placeType ? placeStyle(p.placeType).name : 'type not given'}, connection {p.connection ?? 'unknown'} out of 5"
							onclick={() => (selectedId = p.id === selectedId ? null : p.id)}
							onkeydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.preventDefault();
									selectedId = p.id === selectedId ? null : p.id;
								}
							}}
							onpointerover={(e) => (tip = tipAtPointer(e, ...tipText(p), p.id))}
							onpointermove={(e) => (tip = tipAtPointer(e, ...tipText(p), p.id))}
							onpointerleave={(e) => clearsTip(e) && (tip = null)}
							onfocus={(e) => (tip = tipAtElement(e.currentTarget, ...tipText(p), p.id))}
							onblur={() => (tip = null)}
						></circle>
						{#if p.id === selectedId && isShown(p)}
							<text class="dot-label" y="-14" text-anchor="middle">{p.placeName}</text>
						{/if}
					</g>
				{/each}
			</g>
		</svg>
		<p class="map-hint">Click a category below to show only its places</p>
		{#if loadError}
			<p class="error">{loadError}</p>
		{/if}
	</div>

	<div class="below">
		<div class="legend" role="group" aria-label="Show only these types of place">
			{#each legendGroups as grp (grp.head)}
				{#if grp.items.length}
					<div>
						<p class="legend-head">{grp.head}</p>
						<ul>
							{#each grp.items as g (g.id)}
								{@const on = shownTypes.includes(g.id)}
								<li>
									<button
										type="button"
										class:on
										class:off={shownTypes.length > 0 && !on}
										aria-pressed={on}
										onclick={() => toggleType(g.id)}
										title={on ? 'Click to stop showing only this type' : `Show only ${g.name}`}
									>
										<span class="swatch" class:not-third={g.id === NOT_THIRD} style:background={g.color}></span>{g.name}
									</button>
								</li>
							{/each}
							{#if grp === legendGroups.findLast((x) => x.items.length) && shownTypes.length}
								<li><button type="button" class="all" onclick={() => (shownTypes = [])}>Show all ×</button></li>
							{/if}
						</ul>
					</div>
				{/if}
			{/each}
		</div>
		<p class="count">
			{shownCount} of {total} students' places shown{countNote ? ` (${countNote})` : ''}
		</p>
	</div>

	<div class="detail" aria-live="polite">
		{#if selected}
			<p class="detail-name">{selected.placeName || 'Unnamed place'}</p>
			<p>
				{selected.placeType ?? 'Type not given'} · {selected.hours ?? 'hours not given'} a week ·
				connection <b>{selected.connection ?? '–'}</b> out of 5 · mental health {selected.mentalHealth?.toLowerCase() ?? 'not given'} ·
				loneliness {selected.loneliness ?? '–'} out of 10
			</p>
		{:else}
			<p class="muted">Click a dot to see the place and how that student answered.</p>
		{/if}
	</div>

	<footer>{studentSource(total)}</footer>
	<Tooltip {tip} />
</figure>

<style>
	.chart {
		margin: 0;
		display: grid;
		align-content: start;
		gap: 0.6rem;
		padding: 1.1rem 1.25rem 1rem;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 10px;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font: 600 1.15rem/1.2 var(--font-display);
	}
	.sub {
		margin: 0.3rem 0 0;
		color: var(--muted);
		font-size: 0.85rem;
		line-height: 1.4;
	}
	footer {
		font-size: 0.75rem;
		color: var(--muted);
		line-height: 1.45;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem 1rem;
	}
	.zoom-buttons {
		display: flex;
		gap: 0.3rem;
	}
	.zoom-buttons button {
		min-width: 2.1rem;
		padding: 0.3rem 0.65rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--surface);
		color: var(--fg);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.zoom-buttons button:hover {
		border-color: var(--accent);
	}
	.zoom-buttons button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.map {
		position: relative;
		border: 1px solid var(--line);
		border-radius: 8px;
		overflow: hidden;
		/* Close to the neighbourhood fill, so slivers between the simplified outlines don't show as dark wedges */
		background: color-mix(in srgb, var(--track) 70%, var(--bg));
	}
	/* Short hint in the map's top-right corner, on a slip of paper so the outlines clear behind it */
	.map-hint {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		max-width: 60%;
		margin: 0;
		padding: 0.2rem 0.6rem;
		border-radius: 6px;
		background: var(--surface); /* solid, so the purple hint keeps 4.5:1 */
		font-size: 0.78rem;
		color: color-mix(in srgb, var(--accent) 75%, var(--ink));
		pointer-events: none;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		max-height: 52vh;
		cursor: grab;
		touch-action: pan-y;
	}
	svg:active {
		cursor: grabbing;
	}
	.hood {
		fill: var(--track);
		stroke: var(--line);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.hood-label {
		fill: var(--muted);
		font-size: 11px;
		pointer-events: none;
		opacity: 0.8;
	}
	.campus circle {
		fill: none;
		stroke: var(--accent);
		stroke-width: 1.5;
		stroke-dasharray: 4 3;
	}
	.campus text {
		fill: var(--accent);
		font-size: 11px;
		font-weight: 600;
		pointer-events: none;
	}
	.dot {
		stroke: var(--ink);
		stroke-width: 1.5;
		cursor: pointer;
	}
	/* Not a Third Place: hollow with a dashed outline (like its bubble), so it never relies on grey */
	.dot.not-third {
		fill: var(--surface);
		stroke-dasharray: 2.5 1.5;
	}
	.dot.sel {
		stroke: var(--fg);
		stroke-width: 2.5;
	}
	.dot:focus-visible {
		outline: none;
		stroke: var(--accent);
		stroke-width: 3;
	}
	.dot-label {
		fill: var(--fg);
		font-size: 12px;
		font-weight: 600;
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 3px;
		pointer-events: none;
	}
	.below {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.4rem 1rem;
	}
	/* Two parts across the full width under the map, each with a heading: the Third Place groups
	   in three equal columns, and everything else in a fourth beside them. On a phone they stack,
	   two columns each. */
	.legend {
		flex: 1 1 100%;
		display: grid;
		grid-template-columns: 3fr 1fr;
		gap: 0.3rem 1rem;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.legend > div:last-child:not(:first-child) {
		border-left: 1.5px dashed var(--line);
		padding-left: 0.6rem;
	}
	.legend-head {
		margin: 0 0 0 0.55rem;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--ink);
	}
	.legend ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.1rem 1rem;
	}
	.legend li {
		display: flex;
	}
	.legend > div:last-child:not(:first-child) ul {
		grid-template-columns: minmax(0, 1fr);
	}
	@media (max-width: 560px) {
		.legend {
			grid-template-columns: minmax(0, 1fr);
		}
		.legend ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.legend > div:last-child:not(:first-child) {
			border-left: none;
			padding-left: 0;
		}
	}
	.legend button {
		display: inline-flex;
		align-items: center;
		text-align: left;
		gap: 0.35rem;
		padding: 0.08rem 0.55rem;
		border: 1.5px solid transparent;
		border-radius: 999px;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		transition:
			opacity 200ms ease,
			background 200ms ease,
			border-color 200ms ease;
	}
	.legend button:hover {
		border-color: var(--line);
	}
	.legend button.on {
		border-color: var(--ink);
		background: color-mix(in srgb, var(--oi-yellow) 40%, var(--surface));
		color: var(--ink);
		font-weight: 700;
	}
	.legend button.off {
		opacity: 0.45;
	}
	.legend button.all {
		border-color: var(--line);
		color: var(--ink);
	}
	.legend button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	/* Dots of types not picked in the legend fade away */
	.pin {
		transition: opacity 250ms ease;
	}
	.pin.hidden {
		opacity: 0;
		pointer-events: none;
	}
	.swatch {
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
	}
	.swatch.not-third {
		background: var(--surface) !important;
		border: 1.5px dashed var(--ink);
	}
	.count {
		margin: 0;
		font-size: 0.78rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.detail {
		min-height: 3.2rem;
		padding: 0.6rem 0.8rem;
		background: var(--track);
		border-radius: 6px;
		font-size: 0.85rem;
		line-height: 1.45;
	}
	.detail p {
		margin: 0;
	}
	.detail-name {
		font-weight: 600;
	}
	.muted {
		color: var(--muted);
	}
	.error {
		margin: 0;
		padding: 0.5rem;
		color: var(--bad-2);
		font-size: 0.85rem;
	}
</style>
