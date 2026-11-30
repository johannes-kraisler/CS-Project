<script module>
	/**
	 * @typedef {{ x: number, y: number, title: string, lines?: string[], key?: string | number, touch?: boolean }} Tip
	 *   x / y: the point to sit next to, in viewport (client) pixels: the pointer, or the top centre
	 *   of a focused element. `key` identifies the hovered item, so a new item shows again after
	 *   the tooltip was dismissed by scrolling. `touch`: shown by a tap, so it hides by itself.
	 */

	/**
	 * Tip for the pointer position of an event.
	 * @param {PointerEvent | MouseEvent} e @param {string} title @param {string[]} [lines] @param {string | number} [key]
	 * @returns {Tip}
	 */
	export const tipAtPointer = (e, title, lines = [], key = title) => ({
		x: e.clientX,
		y: e.clientY,
		title,
		lines,
		key,
		touch: 'pointerType' in e && e.pointerType === 'touch'
	});

	/**
	 * Whether a pointerleave should clear the tip. A finger "leaves" as soon as it lifts, so a
	 * tapped tooltip stays until the page scrolls, another item is tapped or it times out.
	 * @param {PointerEvent} e
	 */
	export const clearsTip = (e) => e.pointerType !== 'touch';

	/**
	 * Tip for a focused element: placed at the top centre of its box.
	 * @param {Element} el @param {string} title @param {string[]} [lines] @param {string | number} [key]
	 * @returns {Tip}
	 */
	export const tipAtElement = (el, title, lines = [], key = title) => {
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top, title, lines, key };
	};
</script>

<script>
	/**
	 * Sketchbook tooltip shared by every chart. The chart owns a `tip` value (or null) and sets it
	 * on pointer move / focus and clears it on leave / blur. The box is moved to <body>, so a
	 * transformed or clipped ancestor can't trap it, and is placed next to the point, inside the
	 * viewport, and never over a "you are here" marker (anything marked `data-tip-avoid`).
	 * It hides while the page scrolls, so a tap on a phone never gets in the way.
	 * @type {{ tip: Tip | null }}
	 */
	let { tip } = $props();

	let w = $state(0);
	let h = $state(0);
	let pos = $state({ left: -9999, top: -9999 });
	// Set when the page scrolls; cleared when the pointer or focus moves to another item
	let dismissedKey = $state(/** @type {string | number | null} */ (null));
	let shown = $derived(!!tip && (tip.key ?? tip.title) !== dismissedKey);

	/** Move the node to <body> while mounted. @param {HTMLElement} node */
	const portal = (node) => {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	};

	const GAP = 14; // distance from the pointer
	const EDGE = 8; // minimum distance from the viewport edge

	$effect(() => {
		if (!tip || !w || !h) return;
		const vw = document.documentElement.clientWidth;
		const vh = window.innerHeight;
		const avoid = [...document.querySelectorAll('[data-tip-avoid]')].map((el) => el.getBoundingClientRect());
		const { x, y } = tip;
		// Candidate spots, in order of preference: above right, above left, below right, below left
		const spots = [
			{ left: x + GAP, top: y - h - GAP },
			{ left: x - w - GAP, top: y - h - GAP },
			{ left: x + GAP, top: y + GAP },
			{ left: x - w - GAP, top: y + GAP },
			{ left: x - w / 2, top: y - h - GAP },
			{ left: x - w / 2, top: y + GAP }
		].map((s) => ({
			left: Math.min(Math.max(EDGE, s.left), vw - w - EDGE),
			top: Math.min(Math.max(EDGE, s.top), vh - h - EDGE)
		}));
		const covers = (/** @type {{ left: number, top: number }} */ s) =>
			avoid.reduce((sum, r) => {
				const ox = Math.min(s.left + w, r.right + 4) - Math.max(s.left, r.left - 4);
				const oy = Math.min(s.top + h, r.bottom + 4) - Math.max(s.top, r.top - 4);
				return sum + (ox > 0 && oy > 0 ? ox * oy : 0);
			}, 0);
		// The pointer itself must not end up under the box either
		const onPoint = (/** @type {{ left: number, top: number }} */ s) =>
			x >= s.left - 2 && x <= s.left + w + 2 && y >= s.top - 2 && y <= s.top + h + 2 ? 1e6 : 0;
		pos = spots.reduce((best, s) => (covers(s) + onPoint(s) < covers(best) + onPoint(best) ? s : best));
	});

	$effect(() => {
		if (!tip) {
			dismissedKey = null;
			return;
		}
		const key = tip.key ?? tip.title;
		// Small scroll moves don't count: a tap that filters a chart can shift the layout, and the
		// browser's scroll anchoring then nudges the page by a few pixels
		const y0 = scrollY;
		const dismiss = () => (dismissedKey = key);
		const onScroll = () => Math.abs(scrollY - y0) > 40 && dismiss();
		window.addEventListener('scroll', onScroll, { passive: true });
		// A tapped tooltip hides by itself after a few seconds
		const timer = tip.touch ? setTimeout(dismiss, 3500) : undefined;
		return () => {
			window.removeEventListener('scroll', onScroll);
			clearTimeout(timer);
		};
	});
</script>

<div
	class="tooltip"
	class:shown
	use:portal
	bind:clientWidth={w}
	bind:clientHeight={h}
	style:left="{pos.left}px"
	style:top="{pos.top}px"
	aria-hidden="true"
>
	{#if tip}
		<p class="title">{tip.title}</p>
		{#each tip.lines ?? [] as line, i (i)}
			<p>{line}</p>
		{/each}
	{/if}
</div>

<style>
	/* aria-hidden: every item that shows a tooltip already has the same facts in its label */
	.tooltip {
		position: fixed;
		z-index: 50;
		/* Width from the content only, never from where the box sits: otherwise moving it near the
		   right edge would resize it and re-trigger its own placement (a ResizeObserver loop) */
		width: max-content;
		max-width: min(17rem, calc(100vw - 16px));
		padding: 0.4rem 0.65rem 0.45rem;
		background: var(--surface);
		color: var(--ink);
		border: 1.5px solid var(--ink);
		border-radius: var(--wobble-sm);
		box-shadow: 3px 4px 0 var(--ink);
		font: 400 0.9rem / 1.3 var(--font-mono);
		pointer-events: none;
		opacity: 0;
		visibility: hidden;
	}
	.tooltip.shown {
		opacity: 1;
		visibility: visible;
	}
	@media (prefers-reduced-motion: no-preference) {
		.tooltip {
			transition:
				opacity 120ms ease,
				visibility 120ms;
		}
	}
	p {
		margin: 0;
		font-variant-numeric: tabular-nums;
	}
	.title {
		font-size: 1rem;
		font-weight: 700;
		border-bottom: 1.5px dashed color-mix(in srgb, var(--ink) 35%, transparent);
		margin-bottom: 0.15rem;
		padding-bottom: 0.1rem;
	}
</style>
