/**
 * CRITICAL CSS: which pages `ddev critical` generates critical CSS from, and what counts as "above the fold".
 *
 * One critical CSS file is made per LAYOUT KEY (not per page). The layout template inlines the file for the key it
 * renders (templates/_layouts/genericPageLayout.twig: `home` for the Home section, `page` for everything else, or
 * whatever a child template sets in `criticalLayout`). Every page that shares a key shares its file, so point each
 * key at a representative page: the usual site header and page header, with the kind of block that normally starts
 * the page.
 *
 * Generator: scripts/critical-css.mjs (how it works is explained there). Output: src/public/critical/<key>.css,
 * committed to git and copied to web/dist/critical/ by every Vite build (src/public is Vite's publicDir).
 */
export default {
	// Layout key → page to generate from (path on this site) and, optionally, how many page-builder sections below
	// the page header to treat as above the fold (overrides `sectionsAboveFold` below).
	layouts: {
		home: { url: '/' },
		page: { url: '/test-page' },
	},

	// How many <section> blocks at the top of <main> count as above the fold. 1 = the page header plus the first
	// block, which covers a short page header on desktop and the start of the content on mobile. Raise it for
	// layouts with short or no page headers. Everything after it is removed before matching CSS.
	sectionsAboveFold: 1,

	// Parts of the page that are never above the fold, removed before matching CSS so their styles aren't inlined.
	// (Page-load modals open with JavaScript, after the full stylesheet has loaded, so they don't need critical CSS.)
	removeSelectors: ['#site-footer', '.modal-wrapper-outer'],

	// Where the generated files are written (committed). The build copies them to web/dist/critical/.
	outDir: 'src/public/critical',
};
