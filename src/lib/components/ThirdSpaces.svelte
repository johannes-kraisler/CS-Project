<script>
	import { inview } from '#lib/inview.js';
	import { asset } from '$app/paths';

	/**
	 * Full-screen definition slide: a portrait photo taped to the page, next
	 * to a hand-lettered definition of Third Places. Both rise in when the slide scrolls into view.
	 */
	let visible = $state(false);
</script>

<section class="slide" class:visible use:inview={() => (visible = true)}>
	<!-- First, second and third place illustration, faded into the paper behind the slide -->
	<div class="bg" aria-hidden="true" style:background-image="url({asset('three-places.jpg')})"></div>

	<figure class="who">
		<div class="photo">
			<span class="tape tape-l" aria-hidden="true"></span>
			<span class="tape tape-r" aria-hidden="true"></span>
			<img src={asset('ray-oldenburg.jpg')} alt="Ray Oldenburg holding his glasses, in front of bookshelves" width="700" height="986" loading="lazy" />
		</div>
		<!-- Hand-drawn arrow from the name up to the photo -->
		<svg class="arrow" viewBox="0 0 120 90" aria-hidden="true">
			<path pathLength="1" d="M108 82 C 92 50, 60 30, 18 18 M18 18 L 36 10 M18 18 L 30 34" />
		</svg>
		<figcaption class="name"><b>Ray Oldenburg</b>, Sociologist</figcaption>
	</figure>

	<p class="definition">
		<span class="term">Third Places</span> are places outside of the home and workplace where people go to converse with
		others and connect with their community.
	</p>

	<p class="credit mono">
		Photo:
		<a
			href="https://www.wuwm.com/podcast/lake-effect-segments/2017-03-27/ray-oldenburg-on-third-places-today-cities-suburbs-and-hope-for-resurgence-of-the-pub"
			target="_blank"
			rel="noopener noreferrer">WUWM, Lake Effect</a
		>
		· Illustration:
		<a
			href="https://esl.uchicago.edu/2023/11/01/third-places-what-are-they-and-why-are-they-important-to-american-culture/"
			target="_blank"
			rel="noopener noreferrer">UChicago ESL</a
		>
	</p>
</section>

<style>
	.slide {
		position: relative;
		min-height: 100vh;
		min-height: 100svh;
		display: grid;
		grid-template-columns: minmax(14rem, 26rem) minmax(0, 36rem);
		justify-content: center; /* photo + text sit as one group in the middle of the page */
		align-items: center;
		gap: clamp(2rem, 6vw, 5rem);
		padding: 4rem 0;
	}

	/* Full window width; white parts of the picture melt into the paper (multiply) */
	.bg {
		position: absolute;
		inset: 0 calc(50% - 50vw);
		/* The picture itself is set inline with asset(), so it also works under the site's base path */
		background: center / contain no-repeat;
		mix-blend-mode: multiply;
		/* Nearly clear behind the definition text so it reads cleanly, full strength elsewhere */
		--fade: radial-gradient(ellipse 26% 32% at 65% 50%, rgb(0 0 0 / 0.12) 55%, #000 100%);
		-webkit-mask-image: var(--fade);
		mask-image: var(--fade);
		opacity: 0;
		transition: opacity 1200ms var(--ease-out);
		pointer-events: none;
	}
	.visible .bg {
		opacity: 0.3;
	}

	.who {
		position: relative;
		margin: 0 0 5.5rem;
	}
	/* Handwritten name under the photo, with an arrow pointing up at it */
	.name {
		position: absolute;
		right: -3.5rem;
		bottom: -5rem;
		rotate: -3deg;
		font: 400 clamp(1.7rem, 2.6vw, 2.3rem) / 1.1 var(--font-display);
		/* Theme purple, a touch deeper so the name stays readable on the paper */
		color: color-mix(in srgb, var(--accent) 80%, var(--ink));
		white-space: nowrap;
		opacity: 0;
		transition: opacity 700ms var(--ease-out) 1400ms;
	}
	.name b {
		font-weight: 700;
	}
	.arrow {
		position: absolute;
		right: -2.6rem;
		bottom: -3rem;
		width: 6.5rem;
		overflow: visible;
	}
	.arrow path {
		fill: none;
		stroke: var(--oi-vermillion); /* theme red, like the red spiral on the title page */
		stroke-width: 4;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		filter: url(#sketch);
		transition: stroke-dashoffset 900ms var(--ease-out) 1000ms;
	}
	.visible .arrow path {
		stroke-dashoffset: 0;
	}
	.visible .name {
		opacity: 1;
	}

	/* The sketch, taped to the page at a slight tilt */
	.photo {
		position: relative;
		margin: 0;
		padding: 0.9rem 0.9rem 2.2rem;
		background: var(--surface);
		border: 2px solid var(--ink);
		border-radius: var(--wobble-sm);
		box-shadow: var(--shadow);
		rotate: -3deg;
		opacity: 0;
		transform: translateY(40px) rotate(-4deg);
		transition:
			opacity 800ms var(--ease-out),
			transform 1000ms var(--ease-out);
	}
	.photo img {
		display: block;
		width: 100%;
		height: auto;
	}
	.tape {
		position: absolute;
		top: -0.9rem;
		width: 5.5rem;
		height: 1.8rem;
		background: color-mix(in srgb, var(--oi-yellow) 55%, transparent);
		border: 1px solid color-mix(in srgb, var(--ink) 15%, transparent);
	}
	.tape-l {
		left: -1.2rem;
		rotate: -28deg;
	}
	.tape-r {
		right: -1.2rem;
		rotate: 24deg;
	}

	.definition {
		position: relative; /* above the background picture */
		margin: 0;
		max-width: 22ch;
		font: 700 clamp(2.2rem, 4.2vw, 3.8rem) / 1.1 var(--font-display);
		color: var(--ink);
		text-wrap: pretty;
		opacity: 0;
		transform: translateY(30px);
		transition:
			opacity 800ms var(--ease-out) 250ms,
			transform 900ms var(--ease-out) 250ms;
	}
	/* "Third Places" gets the yellow highlighter, swept in after the text appears */
	.term {
		background: linear-gradient(100deg, transparent 1%, var(--oi-yellow) 3%, var(--oi-yellow) 97%, transparent 99%)
			no-repeat 0 60% / 0% 80%;
		padding: 0 0.15em;
		transition: background-size 900ms var(--ease-out) 1100ms;
	}

	/* Image credits: small, in the slide's bottom corner, clear of the definition */
	.credit {
		position: absolute;
		right: 0;
		bottom: 1rem;
		margin: 0;
		font-size: 0.75rem;
		color: var(--muted);
	}
	.credit a {
		color: inherit;
		text-underline-offset: 2px;
	}
	.credit a:focus-visible {
		outline: 2px dashed var(--ink);
		outline-offset: 2px;
	}

	.visible .photo {
		opacity: 1;
		transform: none;
	}
	.visible .definition {
		opacity: 1;
		transform: none;
	}
	.visible .term {
		background-size: 100% 80%;
	}

	@media (max-width: 760px) {
		.slide {
			grid-template-columns: 1fr;
			justify-items: center;
			text-align: center;
			gap: 2.5rem;
		}
		.who {
			width: min(13rem, 60vw);
		}
		.bg {
			/* text sits below the photo on phones */
			--fade: radial-gradient(ellipse 60% 22% at 50% 76%, rgb(0 0 0 / 0.12) 55%, #000 100%);
		}
		.name {
			right: -2rem;
		}
		.credit {
			left: 0;
			text-align: center;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.photo,
		.definition,
		.term,
		.name,
		.arrow path {
			transition: none;
		}
	}
</style>
