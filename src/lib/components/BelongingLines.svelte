<script>
	import { untrack } from 'svelte';
	import { inview } from '#lib/inview.js';
	import { reducedMotion } from '#lib/motion.js';
	import Tooltip, { clearsTip, tipAtElement, tipAtPointer } from './Tooltip.svelte';
	/**
	 * Two lines across the categories of one question: % with a strong and % with a weak sense
	 * of belonging in each category. The viewer picks a category (buttons or clicking the chart)
	 * to highlight it and see a plain-language summary.
	 * @type {{
	 *   id: string,
	 *   title: string,
	 *   intro: string,
	 *   pickerLegend: string,
	 *   points: { label: string, n: number, strong: number, weak: number }[],
	 *   heading: (label: string) => string,
	 *   initial?: string,
	 *   selected?: string,
	 *   compact?: boolean,
	 *   caption?: string[],
	 *   footer?: string,
	 *   yMax?: number,
	 *   yTicks?: number[],
	 *   nouns?: [string, string],
	 *   lineLabels?: [string, string],
	 *   phrases?: [string, string],
	 *   xLabel?: string,
 *   yLabel?: string,
 *   source?: string,
	 *   you?: { label: string, connection: number } | null,
	 *   namedBand?: boolean
	 * }}
	 */
	let {
		id,
		title,
		intro,
		pickerLegend,
		points,
		heading,
		initial,
		selected = $bindable(initial ?? points[points.length - 1].label),
		compact = false,
		caption = [],
		footer = '',
		yMax = 90,
		yTicks = [0, 20, 40, 60, 80],
		nouns = ['person', 'people'],
		lineLabels = ['Strong belonging', 'Weak belonging'],
		// Used in the summary sentence after "feel" (strong first, weak second).
		phrases = ['a strong sense of belonging', 'a weak sense of belonging'],
		// Optional title under the category axis
		xLabel = '',
		// Rotated title left of the percentage ticks
		yLabel = '% of people in group',
		// Source and sample, shown under the chart
		source = '',
		// The reader's own answer (from the quiz): a "you are here" arrow at their category,
		// on the strong line (4–5), the weak line (1–2) or between them (3)
		you = null,
		// Band subtitle names the bigger group ("feel weakly connected") instead of "feel weak than strong"
		namedBand = false
	} = $props();

	/** @param {number} n */
	const count = (n) => `${n.toLocaleString()} ${n === 1 ? nouns[0] : nouns[1]}`;

	const W = 760;
	const H = 380;
	const X_LABEL_SPACE = 30; // extra room below the chart when there's an axis title
	const pad = { top: 60, right: 130, bottom: 52, left: 68 };
	const innerW = W - pad.left - pad.right;
	const innerH = H - pad.top - pad.bottom;

	// When `points` changes (e.g. the story moves to a new question) the frame stays put and its
	// contents are rewritten: the old title, lines and summary fade out, then the new ones draw in.
	let shownPoints = $state.raw(untrack(() => points));
	let swapping = $derived(shownPoints !== points);
	let leaving = $state(false);

	let step = $derived(innerW / shownPoints.length);
	/** @param {number} i */
	const cx = (i) => pad.left + step * (i + 0.5);
	/** @param {number} v */
	const y = (v) => pad.top + innerH - (v / yMax) * innerH;
	/** @param {number[]} vs */
	const pathOf = (vs) => vs.map((v, i) => `${i ? 'L' : 'M'}${cx(i)},${y(v)}`).join(' ');

	const STRONG = 'var(--good-2)';
	const WEAK = 'var(--bad-2)';
	let lines = $derived([
		{ key: 'strong', label: lineLabels[0], values: shownPoints.map((p) => p.strong), color: STRONG },
		{ key: 'weak', label: lineLabels[1], values: shownPoints.map((p) => p.weak), color: WEAK }
	]);

	let last = $derived(shownPoints.length - 1);

	// Groups this small are too few to read much into: their points and labels are drawn faded
	const MIN_N = 3;
	let hasSmall = $derived(shownPoints.some((p) => p.n < MIN_N));

	// While the old contents fade out, keep showing what was there before the swap.
	let held = $state.raw(untrack(() => ({ title, intro, heading, xLabel, label: selected })));
	let shownTitle = $derived(swapping ? held.title : title);
	let shownIntro = $derived(swapping ? held.intro : intro);
	let shownHeading = $derived(swapping ? held.heading : heading);
	let shownXLabel = $derived(swapping ? held.xLabel : xLabel);
	let selLabel = $derived(swapping ? held.label : selected);

	let sel = $derived(shownPoints.find((p) => p.label === selLabel) ?? shownPoints[last]);
	let selIndex = $derived(shownPoints.indexOf(sel));

	/** @param {{ strong: number, weak: number }} p */
	const comparison = (p) => {
		const weakMore = p.weak > p.strong;
		const hi = Math.max(p.strong, p.weak);
		const lo = Math.min(p.strong, p.weak);
		const more = weakMore ? 'weak' : 'strong';
		const less = weakMore ? 'strong' : 'weak';
		if (hi === 0) {
			return { kind: 'neither', big: 'In between', small: 'none feel strong or weak', weakMore, more, less, hi, ratio: 1 };
		}
		if (lo > 0 && hi / lo < 1.15) {
			return { kind: 'even', big: 'About even', small: 'strong and weak are close', weakMore, more, less, hi, ratio: 1 };
		}
		if (lo === 0) {
			return { kind: 'zero', big: `${hi.toFixed(0)}% vs 0%`, small: `feel ${more}; none feel ${less}`, weakMore, more, less, hi, ratio: Infinity };
		}
		const ratio = hi / lo;
		const r = ratio.toFixed(1).replace(/\.0$/, '');
		const small = namedBand ? `feel ${weakMore ? phrases[1] : phrases[0]}` : `feel ${more} than ${less}`;
		return { kind: 'ratio', big: `${r}× more`, small, weakMore, more, less, hi, ratio };
	};
	let cmp = $derived(comparison(sel));

	// Direct labels at the end of the lines: pushed apart when the two lines end close together
	let endY = $derived.by(() => {
		const s = y(shownPoints[last].strong);
		const w = y(shownPoints[last].weak);
		if (Math.abs(s - w) >= 18) return { strong: s, weak: w };
		const mid = (s + w) / 2;
		const strongUp = shownPoints[last].strong >= shownPoints[last].weak;
		return { strong: mid + (strongUp ? -9 : 9), weak: mid + (strongUp ? 9 : -9) };
	});

	// Value labels: each sits above or below its point, wherever its box clears both points in
	// the column, the other value label and the category labels under the axis. Candidate
	// baselines relative to the point, in order of preference (just above, just below, then
	// one step further out for points that sit almost on top of each other).
	const OFFSETS = [-14, 26, -30, 42];
	/** @param {[number, number, number, number]} a @param {[number, number, number, number]} b */
	const overlap = (a, b) =>
		Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
	/** Box of a 14px value label such as "100%". @param {number} i @param {number} base @param {number} v @returns {[number, number, number, number]} */
	const valBox = (i, base, v) => {
		const w = `${v.toFixed(0)}%`.length * 8.5 + 4;
		return [cx(i) - w / 2, base - 13, cx(i) + w / 2, base + 3];
	};
	let valY = $derived.by(() => {
		/** @type {{ strong: number[], weak: number[] }} */
		const out = { strong: [], weak: [] };
		const floor = H - pad.bottom + 4; // the category labels start below this
		shownPoints.forEach((p, i) => {
			// Only one label is drawn when both lines share a value
			const same = Math.abs(p.strong - p.weak) < 0.5;
			/** @type {[number, number, number, number][]} */
			const pts = [p.strong, p.weak].map((v) => [cx(i) - 9, y(v) - 9, cx(i) + 9, y(v) + 9]);
			let best = { c: Infinity, s: OFFSETS[0], w: OFFSETS[0] };
			OFFSETS.forEach((s, si) => {
				(same ? [OFFSETS[0]] : OFFSETS).forEach((w, wi) => {
					const boxes = [valBox(i, y(p.strong) + s, p.strong)];
					if (!same) boxes.push(valBox(i, y(p.weak) + w, p.weak));
					let c = si + (same ? 0 : wi); // small preference for the nearer, upper spots
					for (const b of boxes) {
						for (const q of pts) c += 100 * overlap(b, q);
						if (b[3] > floor) c += 100 * (b[3] - floor) * (b[2] - b[0]);
					}
					if (boxes.length === 2) c += 100 * overlap(boxes[0], boxes[1]);
					if (c < best.c) best = { c, s, w };
				});
			});
			out.strong.push(y(p.strong) + best.s);
			out.weak.push(y(p.weak) + best.w);
		});
		return out;
	});

	/** Axis-aligned boxes [x0, y0, x1, y1] of everything the "you are here" label must not cover. */
	let obstacles = $derived.by(() => {
		/** @type {[number, number, number, number][]} */
		const boxes = [];
		shownPoints.forEach((p, i) => {
			for (const key of /** @type {const} */ (['strong', 'weak'])) {
				const v = p[key];
				boxes.push([cx(i) - 8, y(v) - 8, cx(i) + 8, y(v) + 8]);
				boxes.push(valBox(i, valY[key][i], v));
			}
		});
		for (const ly of [endY.strong, endY.weak]) boxes.push([cx(last) + 20, ly - 9, cx(last) + 150, ly + 9]);
		// Band title and subtitle over the selected column, and the category labels under the axis
		boxes.push([cx(selIndex) - step / 2, pad.top - 50, cx(selIndex) + step / 2, pad.top - 4]);
		boxes.push([pad.left, H - pad.bottom + 6, pad.left + innerW, H]);
		// The y-axis title and percentage ticks
		boxes.push([0, pad.top - 10, pad.left - 4, pad.top + innerH + 10]);
		return boxes;
	});

	let youMark = $derived.by(() => {
		if (!you || swapping) return null;
		const i = shownPoints.findIndex((p) => p.label === you.label);
		if (i < 0) return null;
		const p = shownPoints[i];
		const v = you.connection >= 4 ? p.strong : you.connection <= 2 ? p.weak : (p.strong + p.weak) / 2;
		const x = cx(i);
		const yy = y(v);
		// Try the label diagonally up/down and left/right of the point, then straight above or below;
		// keep the first one that covers the least
		const TW = 96; // "you are here" renders 86 wide at 20px; a little room either side
		const preferLeft = i > last / 2;
		const options = [
			{ dx: preferLeft ? -1 : 1, dy: -1 },
			{ dx: preferLeft ? 1 : -1, dy: -1 },
			{ dx: preferLeft ? -1 : 1, dy: 1 },
			{ dx: preferLeft ? 1 : -1, dy: 1 },
			{ dx: preferLeft ? -1 : 1, dy: 0 },
			{ dx: preferLeft ? 1 : -1, dy: 0 },
			{ dx: 0, dy: -1 },
			{ dx: 0, dy: 1 }
		];
		const M = 4; // breathing room around each obstacle
		const cost = (/** @type {{ dx: number, dy: number }} */ o) => {
			const up = o.dy < 0;
			let box, arrow;
			if (o.dx === 0) {
				box = [x - TW / 2, up ? yy - 80 : yy + 56, x + TW / 2, up ? yy - 56 : yy + 80];
				arrow = [x - 8, up ? yy - 54 : yy + 10, x + 8, up ? yy - 10 : yy + 54];
			} else if (o.dy === 0) {
				// Level with the point, short straight arrow
				box = o.dx > 0 ? [x + 36, yy - 14, x + 36 + TW, yy + 13] : [x - 36 - TW, yy - 14, x - 36, yy + 13];
				arrow = o.dx > 0 ? [x + 10, yy - 7, x + 32, yy + 7] : [x - 32, yy - 7, x - 10, yy + 7];
			} else {
				const x0 = o.dx > 0 ? x + 60 : x - 60 - TW;
				box = [x0, up ? yy - 54 : yy + 28, x0 + TW, up ? yy - 28 : yy + 54];
				arrow = [o.dx > 0 ? x + 10 : x - 60, up ? yy - 32 : yy + 2, o.dx > 0 ? x + 60 : x - 10, up ? yy - 2 : yy + 32];
			}
			let c = 0;
			for (const b of obstacles) {
				for (const r of [box, arrow]) {
					const w = Math.min(r[2], b[2] + M) - Math.max(r[0], b[0] - M);
					const h = Math.min(r[3], b[3] + M) - Math.max(r[1], b[1] - M);
					if (w > 0 && h > 0) c += w * h;
				}
			}
			// Keep it inside the chart
			if (box[0] < 0 || box[2] > W || box[1] < 0) c += 1e5;
			return c;
		};
		const best = options.reduce((a, o) => (cost(o) < cost(a) ? o : a));
		return { x, y: yy, ...best };
	});
	let drawn = $state(false); // lines draw themselves the first time the chart is seen

	/** @type {import('./Tooltip.svelte').Tip | null} */
	let tip = $state(null);
	/** @param {{ label: string, n: number, strong: number, weak: number }} p */
	const tipLines = (p) => [`${lineLabels[0]}: ${p.strong.toFixed(0)}%`, `${lineLabels[1]}: ${p.weak.toFixed(0)}%`, count(p.n)];

	$effect(() => {
		if (!swapping) held = { title, intro, heading, xLabel, label: sel.label };
	});

	$effect(() => {
		const next = points;
		if (untrack(() => next === shownPoints)) return;
		if (reducedMotion()) {
			shownPoints = next;
			return;
		}
		leaving = true;
		/** @type {number} */
		let raf;
		const t = setTimeout(() => {
			// Swap while hidden, with the lines reset to undrawn, then reveal and redraw.
			shownPoints = next;
			drawn = false;
			raf = requestAnimationFrame(() => {
				raf = requestAnimationFrame(() => {
					leaving = false;
					drawn = true;
				});
			});
		}, 320);
		return () => {
			clearTimeout(t);
			cancelAnimationFrame(raf);
		};
	});
</script>

<figure class="chart" class:compact class:drawn class:leaving use:inview={() => (drawn = true)}>
	<figcaption>
		<h2>{shownTitle}</h2>
		{#if shownIntro}<p class="q">{shownIntro}</p>{/if}
	</figcaption>

	{#if !compact}
	<fieldset class="picker">
		<legend>{pickerLegend}</legend>
		<div class="options">
			{#each points as p (p.label)}
				<label class:active={selected === p.label}>
					<input type="radio" name="{id}-pick" value={p.label} bind:group={selected} />
					{p.label}
				</label>
			{/each}
		</div>
	</fieldset>
	{/if}

	<div class="plot">
		<svg
			viewBox="0 0 {W} {H + (xLabel ? X_LABEL_SPACE : 0)}"
			role="img"
			aria-label="{shownTitle}. {shownPoints
				.map((p) => `${shownHeading(p.label)}: ${p.strong.toFixed(0)}% strong belonging, ${p.weak.toFixed(0)}% weak belonging`)
				.join('. ')}"
		>
			<!-- Selected rating -->
			<g class="band-g" class:strong={!cmp.weakMore} style:transform="translateX({(selIndex - last) * step}px)">
				<rect class="band" x={cx(last) - step / 2 + 4} y={pad.top - 52} width={step - 8} height={innerH + 52 + 50} rx="10" />
				<text class="band-title" x={cx(last)} y={pad.top - 30} text-anchor="middle">{cmp.big}</text>
				<text class="band-sub" x={cx(last)} y={pad.top - 12} text-anchor="middle">{cmp.small}</text>
			</g>

			{#each yTicks as t (t)}
				<line class="grid" x1={pad.left} x2={pad.left + innerW} y1={y(t)} y2={y(t)} />
				<text class="tick" x={pad.left - 10} y={y(t)} text-anchor="end" dominant-baseline="middle">{t}%</text>
			{/each}

			{#each shownPoints as p, i (p.label)}
				<text class="xl" class:hl={p.label === selLabel} x={cx(i)} y={H - pad.bottom + 22} text-anchor="middle">{p.label}</text>
				<text class="tick count" class:small={p.n < MIN_N} x={cx(i)} y={H - pad.bottom + 40} text-anchor="middle">{count(p.n)}</text>
			{/each}

			{#if yLabel}
				<text class="axis-title" transform="translate(16,{pad.top + innerH / 2}) rotate(-90)" text-anchor="middle">{yLabel}</text>
			{/if}

			{#if shownXLabel}
				<text class="axis-title" x={pad.left + innerW / 2} y={H + 14} text-anchor="middle">{shownXLabel}</text>
			{/if}

			{#each lines as l (l.key)}
				{@const other = l.key === 'strong' ? lines[1].values : lines[0].values}
				<path class="line" pathLength="1" d={pathOf(l.values)} fill="none" stroke={l.color} stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
				{#each l.values as v, i (i)}
					<circle class="pt" class:small={shownPoints[i].n < MIN_N} style:--d="{300 + (i / Math.max(1, last)) * 1100}ms" cx={cx(i)} cy={y(v)} r="6.5" fill={l.color} stroke="var(--surface)" stroke-width="2.5" />
					{#if !(l.key === 'weak' && Math.abs(v - other[i]) < 0.5)}
						<!-- When both lines share a value, only one label is drawn (in the muted colour). -->
						<text
							style:--d="{400 + (i / Math.max(1, last)) * 1100}ms"
							class="val"
							class:small={shownPoints[i].n < MIN_N}
							x={cx(i)}
							y={(l.key === 'strong' ? valY.strong : valY.weak)[i]}
							text-anchor="middle"
							fill={Math.abs(v - other[i]) < 0.5 ? 'var(--muted)' : l.color}
						>
							{v.toFixed(0)}%
						</text>
					{/if}
				{/each}
				<!-- Direct label at the end of the line -->
				<text class="end" style:--d="1500ms" x={cx(last) + 22} y={l.key === 'strong' ? endY.strong : endY.weak} dominant-baseline="middle" fill={l.color}>{l.label}</text>
			{/each}

			{#if youMark}
				<!-- "You are here": label off to one side (above or below, whichever is clear), arrow curving to the point -->
				<g class="you" data-tip-avoid transform="translate({youMark.x},{youMark.y})" aria-hidden="true">
					{#if youMark.dx === 0}
						<path transform="scale(1,{-youMark.dy})" d="M0 -52 C -6 -40, 6 -24, 0 -12 M0 -12 L -7 -22 M0 -12 L 7 -22" />
						<text x="0" y={youMark.dy < 0 ? -60 : 74} text-anchor="middle">you are here</text>
					{:else if youMark.dy === 0}
						<path transform="scale({youMark.dx},1)" d="M32 0 C 24 -2, 18 2, 11 0 M11 0 L 18 -6 M11 0 L 18 6" />
						<text x={youMark.dx * 38} y="6" text-anchor={youMark.dx < 0 ? 'end' : 'start'}>you are here</text>
					{:else}
						<path transform="scale({youMark.dx},{-youMark.dy})" d="M58 -30 C 44 -28, 26 -18, 13 -4 M13 -4 L 25 -6 M13 -4 L 16 -16" />
						<text x={youMark.dx * 62} y={youMark.dy < 0 ? -34 : 48} text-anchor={youMark.dx < 0 ? 'end' : 'start'}>you are here</text>
					{/if}
				</g>
			{/if}

			<!-- Click (or Tab to and press Enter on) a column to select it; hover, tap or focus shows its numbers -->
			{#each shownPoints as p, i (p.label)}
				<rect
					class="hit"
					x={cx(i) - step / 2}
					y={pad.top - 52}
					width={step}
					height={innerH + 52 + 50}
					role="button"
					tabindex="0"
					aria-label="{shownHeading(p.label)}: {tipLines(p).join(', ')}"
					onclick={() => (selected = p.label)}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							selected = p.label;
						}
					}}
					onpointerover={(e) => (tip = tipAtPointer(e, shownHeading(p.label), tipLines(p), p.label))}
					onpointermove={(e) => (tip = tipAtPointer(e, shownHeading(p.label), tipLines(p), p.label))}
					onpointerleave={(e) => clearsTip(e) && (tip = null)}
					onfocus={(e) => (tip = tipAtElement(e.currentTarget, shownHeading(p.label), tipLines(p), p.label))}
					onblur={() => (tip = null)}
				/>
			{/each}
		</svg>
	</div>

	{#if hasSmall}
		<p class="small-note">Faded points are groups of fewer than {MIN_N} {nouns[1]}.</p>
	{/if}

	<div class="summary" class:strong={!cmp.weakMore} aria-live="polite">
		<p class="summary-head">
			<b>{shownHeading(sel.label)}</b>
			<span>{count(sel.n)}</span>
		</p>
		<div class="summary-bars">
			{#each lines as l (l.key)}
				{@const v = l.values[selIndex]}
				<div class="sbar">
					<span class="sbar-label">{l.label}</span>
					<span class="sbar-track"><span class="sbar-fill" style:width="{v}%" style:background-color={l.color}></span></span>
					<span class="sbar-val" style:color={l.color}>{v.toFixed(0)}%</span>
				</div>
			{/each}
		</div>
		<p class="summary-text">
			{#if cmp.kind === 'neither'}
				None feel {phrases[0]} or {phrases[1]}; everyone here is in between.
			{:else if cmp.kind === 'even'}
				About as many feel {phrases[0]} as feel {phrases[1]}.
			{:else if cmp.kind === 'zero'}
				{cmp.hi >= 99.5 ? 'All' : `About ${Math.round(cmp.hi / 10)} in 10`} feel
				{cmp.weakMore ? phrases[1] : phrases[0]}, and none feel {cmp.weakMore ? phrases[0] : phrases[1]}.
			{:else}
				About {Math.round(cmp.hi / 10)} in 10 feel {cmp.weakMore ? phrases[1] : phrases[0]},
				{cmp.big.replace(' more', '')} as many as feel {cmp.weakMore ? phrases[0] : phrases[1]}.
			{/if}
		</p>
	</div>

	{#if caption.length && !compact}
		<div class="caption">
			<p class="caption-head">Key findings</p>
			<ul>
				{#each caption as line}
					<li>{line}</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if footer && !compact}
		<footer>{footer}</footer>
	{/if}

	{#if source}
		<footer>{source}</footer>
	{/if}
	<Tooltip {tip} />
</figure>

<style>
	.you {
		pointer-events: none;
		/* Theme accent purple (the site's annotation colour), a touch deeper so it reads as text */
		animation: you-in 500ms var(--ease-out) 400ms backwards;
	}
	.you path {
		fill: none;
		stroke: color-mix(in srgb, var(--accent) 80%, var(--ink));
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.you text {
		fill: color-mix(in srgb, var(--accent) 75%, var(--ink));
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 5px;
		font: 700 20px var(--font-display);
	}
	@keyframes you-in {
		from {
			opacity: 0;
		}
	}
	.chart {
		margin: 0;
		display: grid;
		align-content: start;
		gap: 1rem;
		padding: 1.25rem 1.25rem 1rem;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 10px;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font: 600 1.15rem/1.2 var(--font-display);
		text-wrap: balance;
	}
	.q {
		margin: 0.35rem 0 0;
		color: var(--muted);
		font-size: 0.85rem;
		line-height: 1.45;
		max-width: 75ch;
	}
	.plot {
		max-width: 54rem;
	}
	/* Rewriting the contents when the data changes (see `leaving` above). Only what differs
	   between questions fades out and back in; the frame, axis and gridlines stay put. */
	h2,
	.q,
	.xl,
	.count,
	.axis-title,
	.summary-head,
	.sbar-val,
	.summary-text {
		transition: opacity 300ms ease;
	}
	.chart.leaving h2,
	.chart.leaving .q,
	.chart.leaving .xl,
	.chart.leaving .count,
	.chart.leaving .axis-title,
	.chart.leaving .band-g,
	.chart.leaving .line,
	.chart.leaving .pt,
	.chart.leaving .val,
	.chart.leaving .end,
	.chart.leaving .summary-head,
	.chart.leaving .sbar-val,
	.chart.leaving .summary-text {
		opacity: 0;
		/* Fade only, so the lines and band reset instantly while hidden */
		transition: opacity 300ms ease;
	}
	.plot svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}
	/* Entrance: lines draw left to right, then points and labels appear along them */
	.line {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		transition: stroke-dashoffset 1400ms var(--ease-out) 150ms;
	}
	.drawn .line {
		stroke-dashoffset: 0;
	}
	.pt,
	.val,
	.end {
		opacity: 0;
		transition: opacity 400ms ease var(--d, 0ms);
	}
	.drawn .pt,
	.drawn .val,
	.drawn .end {
		opacity: 1;
	}
	/* Groups of fewer than MIN_N people */
	.drawn .pt.small,
	.drawn .val.small {
		opacity: 0.35;
	}
	.count.small {
		font-weight: 700;
	}
	.small-note {
		margin: -0.4rem 0 0;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.band-g {
		--band: var(--bad-2);
		transition:
			transform 300ms ease,
			opacity 300ms ease;
	}
	.band-g.strong {
		--band: var(--good-2);
	}
	.band {
		fill: var(--band);
		fill-opacity: 0.08;
		stroke: var(--band);
		stroke-opacity: 0.45;
		stroke-width: 1.5;
	}
	.hit {
		fill: transparent;
		cursor: pointer;
	}
	.hit:focus {
		outline: none;
	}
	.hit:focus-visible {
		stroke: var(--accent);
		stroke-width: 2.5;
		stroke-dasharray: 6 4;
	}
	.band-title {
		fill: var(--band);
		font-size: 17px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.band-sub {
		fill: var(--muted);
		font-size: 11px;
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
	}
	.tick {
		fill: var(--muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.xl {
		fill: var(--fg);
		font-size: 14px;
	}
	.axis-title {
		fill: var(--muted);
		font-size: 13px;
		font-weight: 600;
		letter-spacing: 0.03em;
	}
	.xl.hl {
		font-weight: 600;
	}
	.val {
		font-size: 14px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.end {
		font-size: 13px;
		font-weight: 600;
	}
	.picker {
		border: 0;
		margin: 0;
		padding: 0;
	}
	.picker legend {
		padding: 0;
		margin-bottom: 0.5rem;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--muted);
	}
	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.options label {
		padding: 0.4rem 0.85rem;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--surface);
		cursor: pointer;
		font-size: 0.85rem;
	}
	.options label:hover {
		border-color: var(--accent);
	}
	.options label.active {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--bg);
		font-weight: 600;
	}
	.options label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.options input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.summary {
		--band: var(--bad-2);
		display: grid;
		gap: 0.6rem;
		padding: 0.9rem 1rem;
		border: 1px solid color-mix(in srgb, var(--band) 45%, transparent);
		background: color-mix(in srgb, var(--band) 7%, transparent);
		border-radius: 8px;
		max-width: 54rem;
	}
	.summary.strong {
		--band: var(--good-2);
	}
	.summary-head {
		margin: 0;
		font-size: 0.95rem;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.6rem;
	}
	.summary-head span {
		font-size: 0.75rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.summary-bars {
		display: grid;
		gap: 0.35rem;
	}
	.sbar {
		display: grid;
		grid-template-columns: 8.5rem 1fr 3rem;
		gap: 0.6rem;
		align-items: center;
		font-size: 0.85rem;
	}
	.sbar-track {
		height: 0.9rem;
		background: var(--track);
		border-radius: 4px;
		overflow: hidden;
	}
	.sbar-fill {
		display: block;
		height: 100%;
		border-radius: 4px;
		transition: width 300ms ease;
	}
	.sbar-val {
		text-align: right;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.summary-text {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.45;
	}
	@media (max-width: 480px) {
		.sbar {
			grid-template-columns: 1fr 2.75rem;
		}
		.sbar-label {
			grid-column: 1 / -1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.band-g,
		.sbar-fill {
			transition: none;
		}
	}
	.caption {
		padding: 0.75rem 0.9rem;
		background: var(--track);
		border-radius: 6px;
		font-size: 0.85rem;
		line-height: 1.45;
	}
	.caption-head {
		margin: 0 0 0.35rem;
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.caption ul {
		margin: 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.3rem;
	}
	footer {
		font-size: 0.75rem;
		color: var(--muted);
		line-height: 1.45;
	}
</style>
