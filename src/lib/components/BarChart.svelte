<script>
	import { inview } from '#lib/inview.js';
	import { CITY_SOURCE } from '#lib/sources.js';
	/**
	 * Horizontal bar chart for one City survey question. Clicking a bar calls `onselect`, which
	 * filters the other chart (as in Chapter 02). The filtered chart gets a `linked` breakdown, e.g.
	 * belonging among people with excellent mental health, shown in place of its age bars. A linked
	 * group can cover several answers (Very strong + Somewhat strong): every answer keeps its row
	 * and label, and the group shares one bracketed bar.
	 * @type {{
	 *   question: { title: string, question: string, base: Record<string, number>,
	 *     unweightedBase: Record<string, number>, noAnswer: Record<string, number>,
	 *     answers: { label: string, counts: Record<string, number> }[] },
	 *   age: string,
	 *   ageLabel: string,
	 *   colors: string[],
	 *   selected?: string[],
	 *   onselect?: (label: string) => void,
	 *   linked?: { note: string, groups: { labels: string[], value: number, color: string }[], noAnswer: number } | null
	 * }}
	 */
	let { question, age, ageLabel, colors, selected = [], onselect, linked = null } = $props();

	/** @param {number} count @param {string} group */
	const pct = (count, group) => (count / question.base[group]) * 100;

	/** @type {{ labels: string[], value: number, overall: number | null, color: string }[]} */
	let groups = $derived(
		linked
			? linked.groups.map((g) => ({ ...g, overall: null }))
			: question.answers.map((a, i) => ({
					labels: [a.label],
					value: pct(a.counts[age], age),
					overall: pct(a.counts.all, 'all'),
					color: colors[i % colors.length]
				}))
	);

	// Shared axis max, rounded up to the next 10%, so bars stay comparable between age groups
	// (a filtered breakdown can go higher, so it widens the axis while it is shown).
	let ageMax = $derived(
		Math.max(...question.answers.flatMap((a) => Object.keys(a.counts).map((g) => pct(a.counts[g], g))))
	);
	let max = $derived(Math.ceil(Math.max(ageMax, ...groups.map((g) => g.value)) / 10) * 10);

	let noAnswer = $derived(linked ? linked.noAnswer : pct(question.noAnswer[age], age));
	let comparing = $derived(!linked && age !== 'all');
	let ready = $state(false); // bars grow in from 0 the first time the chart is seen

	const isOn = (/** @type {string[]} */ labels) => labels.some((l) => selected.includes(l));
</script>

<figure class="chart" use:inview={() => (ready = true)}>
	<figcaption>
		<h2>{question.title}</h2>
		<p class="q">{question.question.replace(/^Q\d+\.\s*/, '')}</p>
		{#if linked}
			<p class="linked-note">{linked.note}</p>
		{/if}
	</figcaption>

	<ul class="rows" aria-label="{question.title}, {linked ? linked.note : ageLabel}">
		{#each groups as g, i (g.labels.join('|'))}
			<li style:--i={i}>
				<button
					type="button"
					class:active={isOn(g.labels)}
					class:dim={selected.length > 0 && !isOn(g.labels)}
					aria-pressed={isOn(g.labels)}
					onclick={() => onselect?.(g.labels[0])}
				>
					<span class="labels" class:brace={g.labels.length > 1}>
						{#each g.labels as label (label)}<span class="label">{label}</span>{/each}
					</span>
					<span class="track">
						<span class="bar" style:width="{ready ? (g.value / max) * 100 : 0}%" style:background-color={g.color}></span>
						{#if comparing && g.overall != null}
							<span class="marker" style:left="{(g.overall / max) * 100}%"></span>
						{/if}
					</span>
					<span class="value">{g.value.toFixed(0)}%</span>
				</button>
			</li>
		{/each}
	</ul>

	<footer>
		<span>Don't know / no answer: {noAnswer.toFixed(0)}%</span>
		{#if comparing}
			<span class="legend"><span class="marker-key"></span>All ages</span>
		{/if}
		<span class="source">{CITY_SOURCE}</span>
	</footer>
</figure>

<style>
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
		line-height: 1.4;
	}
	.linked-note {
		margin: 0.5rem 0 0;
		font-size: 0.85rem;
		line-height: 1.35;
		color: color-mix(in srgb, var(--accent) 75%, var(--ink));
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.3rem;
	}
	/* Same clickable rows as Chapter 02's bar charts */
	.rows button {
		width: 100%;
		display: grid;
		grid-template-columns: minmax(7rem, 9.5rem) 1fr 3rem;
		align-items: center;
		gap: 0.75rem;
		padding: 0.25rem 0.4rem;
		border: 1px solid transparent;
		border-radius: 6px;
		background: none;
		color: var(--fg);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: opacity 250ms ease;
	}
	.rows button:hover {
		border-color: var(--line);
		background: var(--track);
	}
	.rows button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.rows button.active {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 10%, transparent);
	}
	.rows button.dim {
		opacity: 0.45;
	}
	.labels {
		display: grid;
		gap: 0.6rem;
	}
	/* Two answers that share one bar: a bracket joins their labels to it */
	.labels.brace {
		position: relative;
		padding-right: 0.9rem;
	}
	.labels.brace::after {
		content: '';
		position: absolute;
		top: 0.55rem;
		bottom: 0.55rem;
		right: 0;
		width: 0.45rem;
		border: 1.5px solid var(--ink, var(--fg));
		border-left: none;
		border-radius: 0 8px 8px 0;
	}
	.label {
		font-size: 0.875rem;
		line-height: 1.4rem;
	}
	.track {
		position: relative;
		height: 1.4rem;
		background: var(--track);
		border-radius: 4px;
	}
	.bar {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 4px;
		transition: width 900ms var(--ease-out) calc(var(--i) * 70ms);
	}
	.marker {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		background: var(--fg);
		transition: left 900ms var(--ease-out);
	}
	.value {
		text-align: right;
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 1.25rem;
		font-size: 0.75rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.source {
		flex-basis: 100%;
	}
	.legend {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.marker-key {
		width: 2px;
		height: 0.9rem;
		background: var(--fg);
	}
	@media (max-width: 480px) {
		.rows button {
			grid-template-columns: 1fr 2.75rem;
			gap: 0.25rem 0.5rem;
		}
		.labels {
			grid-column: 1 / -1;
		}
		/* Stacked above their shared bar, the two labels need no bracket */
		.labels.brace {
			gap: 0;
			padding-right: 0;
		}
		.labels.brace::after {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bar,
		.marker,
		.rows button {
			transition: none;
		}
	}
</style>
