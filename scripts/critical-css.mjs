#!/usr/bin/env node
/**
 * CRITICAL CSS generator. Run it with `ddev critical`, which builds the production CSS first (see
 * .ddev/commands/web/critical). Settings are in critical.config.js.
 *
 * WHAT IT DOES, for each layout key in critical.config.js:
 *   1. Fetches the layout's sample page from this site (the rendered HTML Craft serves).
 *   2. Cuts the HTML down to what's above the fold: the site header, the page header and the first
 *      `sectionsAboveFold` sections of <main>. Later sections, the footer and modals are removed, and so are the
 *      page's own <link rel="stylesheet">/<style> tags, so only the main stylesheet is considered.
 *   3. Runs `critical` (v9) with its STATIC engine: it keeps only the rules in the built app CSS whose selectors match
 *      something in that trimmed HTML (plus @font-face/@property/:root variables they need). No browser is involved,
 *      so this runs inside the DDEV container in well under a second per page.
 *   4. Puts Tailwind's cascade layer order first (see layerOrder below) and writes src/public/critical/<key>.css with
 *      a header recording which page it came from and a hash of the app CSS it was made from. It also copies the file
 *      into web/dist/critical/ so it's live straight away, without another build.
 *
 * WHY STATIC, NOT A HEADLESS BROWSER: the browser engine needs Playwright plus a ~150MB Chromium download on every
 * developer machine and can't run in the DDEV container as is. Trimming the HTML to the above-the-fold structure gets
 * a similar result. The difference: rules for all breakpoints of the matched elements are kept (a browser would keep
 * only the ones for the viewports it measured), which makes the file a little larger but safe on every screen size.
 *
 * STALENESS: the hash in each file's header is compared with the app CSS on every `npm run build` (the
 * criticalCssCheck() plugin in vite.config.js), which warns when the CSS has changed since the critical CSS was made.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { critical } from 'critical';
import { parseHTML } from 'linkedom';
import config from '../critical.config.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'web/dist');
const ENTRY = 'src/js/app.js'; // the Vite entry whose CSS the layout loads (craft.vite.script in genericPageLayout)

// Base URL of the running site. Inside DDEV this is the project URL; set CRITICAL_BASE_URL to use another
// environment (e.g. a staging site) instead.
const BASE_URL = (process.env.CRITICAL_BASE_URL || process.env.DDEV_PRIMARY_URL || '').replace(/\/$/, '');
if (!BASE_URL) fail('No site URL: run this through `ddev critical`, or set CRITICAL_BASE_URL.');

// ---- 1. The built app CSS, found through Vite's manifest (the same file the site links to) ----
const manifestPath = path.join(DIST, '.vite/manifest.json');
if (!fs.existsSync(manifestPath)) fail('No production build in web/dist. `ddev critical` builds it first.');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const cssFiles = manifest[ENTRY]?.css ?? [];
if (!cssFiles.length) fail(`The manifest lists no CSS for ${ENTRY}.`);
const appCss = cssFiles.map(f => fs.readFileSync(path.join(DIST, f), 'utf8')).join('\n');
const appCssHash = sha1(appCss);

// ---- 2. Cascade layer order ----
// Tailwind puts its CSS in layers (properties, theme, base, components, utilities). Layer priority is decided by the
// order the browser FIRST sees each layer, and the inlined critical CSS is seen before the full stylesheet. If a
// layout's critical CSS happened to have no rules in, say, `base`, the browser would place `base` after `utilities`
// once the full file loads, and the cascade would break. Declaring the full order first prevents that.
const layerNames = [];
for (const m of appCss.matchAll(/@layer\s+([\w\s,.-]+?)\s*[{;]/g)) {
	for (const name of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
		if (!layerNames.includes(name)) layerNames.push(name);
	}
}
const layerOrder = layerNames.length ? `@layer ${layerNames.join(',')};` : '';

// ---- 3. Generate each layout ----
const outDir = path.join(ROOT, config.outDir);
const distOutDir = path.join(DIST, 'critical');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(distOutDir, { recursive: true });

let failures = 0;
for (const [key, layout] of Object.entries(config.layouts)) {
	const url = BASE_URL + layout.url;
	try {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const html = await res.text();
		const { document } = parseHTML(html);

		// Trim to the fold.
		const keepSections = layout.sectionsAboveFold ?? config.sectionsAboveFold ?? 1;
		const main = document.querySelector('main');
		if (!main) throw new Error('no <main> element found');
		let sections = 0;
		for (const child of [...main.children]) {
			if (child.tagName === 'SECTION' && ++sections > keepSections) child.remove();
		}
		for (const sel of config.removeSelectors ?? []) document.querySelectorAll(sel).forEach(el => el.remove());
		// Only the main stylesheet is considered: drop the page's own stylesheets (Formie's, any inlined critical CSS)
		// so critical doesn't fetch or reuse them; the app CSS is passed in directly below.
		document.querySelectorAll('link[rel="stylesheet"], style').forEach(el => el.remove());

		const result = await critical({ html: document.toString(), css: appCss, engine: 'static', minify: true });
		const banner =
			`/* Critical CSS for the "${key}" layout. Generated by \`ddev critical\` from ${layout.url} on ` +
			`${new Date().toISOString().slice(0, 10)}. Don't edit: change critical.config.js and regenerate. ` +
			`source-css-sha1:${appCssHash} */\n`;
		// CHARSET: critical's minifier turns CSS escapes back into raw characters (e.g. the list bullet "\2022" → "•").
		// Re-escape anything non-ASCII so this file stays pure ASCII like the built CSS (vite.config.js, esbuild
		// charset 'ascii'). The 6-digit form needs no terminating space, so it's safe inside strings and selectors.
		const asciiCss = result.css.replace(/[^\x00-\x7f]/gu, ch => '\\' + ch.codePointAt(0).toString(16).padStart(6, '0'));
		const css = banner + layerOrder + asciiCss;

		fs.writeFileSync(path.join(outDir, `${key}.css`), css);
		fs.writeFileSync(path.join(distOutDir, `${key}.css`), css);
		const kb = n => (n / 1024).toFixed(1) + ' KB';
		console.log(
			`✓ ${key.padEnd(10)} ${layout.url.padEnd(20)} ${result.report.rules.kept}/${result.report.rules.total} rules, ` +
			`${kb(Buffer.byteLength(css))} (gzip ~${kb(gzipSize(css))}) vs ${kb(Buffer.byteLength(appCss))} full`,
		);
	} catch (e) {
		failures++;
		console.error(`✗ ${key}: ${url}: ${e.message}`);
	}
}
if (failures) process.exit(1);

function sha1(s) {
	return crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
}
function gzipSize(s) {
	return zlib.gzipSync(s).length; // roughly what it adds to the gzipped HTML of each page
}
function fail(msg) {
	console.error(`✗ ${msg}`);
	process.exit(1);
}
