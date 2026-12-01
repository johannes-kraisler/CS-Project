<script>
	import { inview } from '#lib/inview.js';
	import { CITY_SOURCE } from '#lib/sources.js';
	/**
	 * Horizontal bar chart for one survey question. Clicking a bar calls `onselect`; the parent
	 * can then pass the other chart a `linked` breakdown (e.g. belonging among people with
	 * Excellent mental health), which replaces this chart's age bars until the bar is clicked again.
	 * @type {{
	 *   question: { title: string, question: string, base: Record<string, number>,
	 *     unweightedBase: Record<string, number>, noAnswer: Record<string, number>,
	 *     answers: { label: string, counts: Record<string, number> }[] },
	 *   age: string,
	 *   ageLabel: string,
	 *   colors: string[],
	 *   selected?: string[],
	 *   onselect?: (label: string) => void,
	 *   linked?: { note: string, rows: { label: string, value: number, color: string }[], noAnswer: number } | null
	 * }}
	 */
	let { question, age, ageLabel, colors, selected = [], onselect, linked = null } = $props();

	/** @param {number} count @param {string} group */
	const pct = (count, group) => (count / question.base[group]) * 100;

	/** @type {{ label: string, value: number, overall: number | null, color: string }[]} */
	let rows = $derived(
		linked
			? linked.rows.map((r) => ({ ...r, overall: null }))
			: question.answers.map((a, i) => ({
					label: a.label,
					value: pct(a.counts[age], age),
					overall: pct(a.counts.all, 'all'),
					color: colors[i % colors.length]
				}))
	);

	// Shared axis max, rounded up to the next 10%, so bars stay comparable between age groups
	// (a linked breakdown can go higher, so it widens the axis while it is shown).
	let ageMax = $derived(
		Math.max(...question.answers.flatMap((a) => Object.keys(a.counts).map((g) => pct(a.counts[g], g))))
	);
	let max = $derived(Math.ceil(Math.max(ageMax, ...rows.map((r) => r.value)) / 10) * 10);

	let noAnswer = $derived(linked ? linked.noAnswer : pct(question.noAnswer[age], age));
	let comparing = $derived(!linked && age !== 'all');
	let ready = $state(false); // bars grow in from 0 the first time the chart is seen
</script>

<figure class="chart" use:inview={() => (ready = true)}>
	<figcaption>
		<h2>{question.title}</h2>
		<p class="q">{question.question.replace(/^Q\d+\.\s*/, '')}</p>
	</figcaption>

	{#if linked}
		<p class="linked-note">{linked.note}</p>
	{/if}

	<ul class="bars" aria-label="{question.title}, {linked ? linked.note : ageLabel}">
		{#each rows as row, i (row.label)}
			<li style:--i={i}>
				<button
					type="button"
					class:active={selected.includes(row.label)}
					class:dim={selected.length > 0 && !selected.includes(row.label)}
					aria-pressed={selected.includes(row.label)}
					disabled={!onselect || !!linked}
					onclick={() => onselect?.(row.label)}
				>
					<span class="label">{row.label}</span>
					<span class="track">
						<span class="bar" style:width="{ready ? (row.value / max) * 100 : 0}%" style:background-color={row.color}></span>
						{#if comparing && row.overall != null}
							<span class="marker" style:left="{(row.overall / max) * 100}%"></span>
						{/if}
					</span>
					<span class="value">{row.value.toFixed(0)}%</span>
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
	.bars {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.6rem;
	}
	.bars button {
		width: 100%;
		display: grid;
		grid-template-columns: minmax(7rem, 9.5rem) 1fr 3rem;
		align-items: center;
		gap: 0.75rem;
		padding: 0.15rem 0.3rem;
		margin: -0.15rem -0.3rem;
		box-sizing: content-box;
		border: 1.5px solid transparent;
		border-radius: var(--wobble-sm, 6px);
		background: none;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		transition: opacity 250ms ease;
	}
	.bars button:disabled {
		cursor: default;
	}
	.bars button:not(:disabled):hover,
	.bars button.active {
		border-color: var(--accent);
	}
	.bars button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.bars button.dim {
		opacity: 0.4;
	}
	.linked-note {
		margin: -0.4rem 0 0;
		font-size: 0.85rem;
		line-height: 1.35;
		color: color-mix(in srgb, var(--accent) 75%, var(--ink));
	}
	.label {
		font-size: 0.875rem;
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
		.bars button {
			grid-template-columns: 1fr 2.75rem;
			gap: 0.25rem 0.5rem;
		}
		.label {
			grid-column: 1 / -1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bar,
		.marker,
		.bars button {
			transition: none;
		}
	}
</style>
