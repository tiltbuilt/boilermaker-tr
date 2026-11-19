import {defineConfig} from 'vite';
import tailwindcss from '@tailwindcss/vite';
//import critical from 'rollup-plugin-critical';
import manifestSRI from 'vite-plugin-manifest-sri';
import path from 'path';
import fs from 'fs';
import viteCompression from 'vite-plugin-compression2';
import ViteRestart from 'vite-plugin-restart';

/* ICONS: FONT AWESOME AS INLINE SVG
 * Font Awesome icons are output as inline SVG by gMacros.faIcon (templates/_macros/globalMacros.twig) instead of
 * the webfonts. WHY: icon names are picked by editors in the CMS, so the fonts can't be subset to the icons a site
 * uses, and each font holds every icon in its style (Pro: solid 346KB, regular 426KB, brands 117KB, plus ~56KB of
 * CSS). Inline SVG costs ~0.5-1KB per icon actually shown, and nothing extra to download.
 *
 * FONT AWESOME FREE: the boilerplate uses the free edition (1,402 solid, 163 regular, 495 brands icons; all brand
 * icons are free). It installs from the public npm registry (no token), and the packed data files are ~1.6MB in total
 * instead of ~5.5MB for Pro. The Icon field's "Include Pro icons" setting is off so editors only see icons that exist
 * here. To use Pro on a project, see the note in .npmrc and change FA_PACKAGE below.
 *
 * This plugin packs Font Awesome's own per-icon SVG files from the npm package (<FA_PACKAGE>/svgs)
 * into ONE data file per style, web/dist/fa/<style>.json ({ "house": "<svg …>…</svg>", … }), at the end of every
 * production build. The iconvolumesvg module reads it on the server (modules/iconvolumesvg/icons/FontAwesomeSvgs.php,
 * the faSvg() Twig function used by faIcon) and caches each icon.
 * WHY one file per style: copying one SVG file per icon meant ~7,100 files in every deploy; this is 3.
 * WHY web/dist: it's build output (gitignored) that Servd's build step (`npm run build`) is documented to include in
 * the deployed bundle. It's public like any built asset, but nothing links to it (and the webfonts this replaces
 * were public too). The Vite dev server doesn't run this; the DDEV post-start hook builds before starting HMR, and
 * `ddev perf` / `npm run build` refresh it.
 * - FA_STYLES: only these styles are packed. Free only has solid, regular and brands. With Pro, other styles (light,
 *   thin, duotone…) can be added for templates that ask for them (e.g. gMacros.faIcon(icon, 'light')); if a style
 *   isn't packed, or an icon isn't in it, faIcon falls back to solid, then brands. Duotone also needs a little CSS
 *   for the secondary layer (.fa-secondary opacity).
 * - LICENSE: each SVG keeps its embedded "<!--! Font Awesome Free … License … -->" comment, so it is output with
 *   every inlined icon. Font Awesome Free's icons are CC BY 4.0, which requires attribution, and Font Awesome's
 *   guidance is that this embedded comment is sufficient. (It's ~170 bytes per icon and compresses well; the Pro
 *   setup stripped it because the Pro license doesn't require attribution. Keep it with Free.) */
const FA_PACKAGE = '@fortawesome/fontawesome-free';
const FA_STYLES = ['solid', 'regular', 'brands'];

function fontAwesomeSvgs() {
	return {
		name: 'fontawesome-svgs',
		apply: 'build',
		writeBundle() {
			const source = path.resolve(__dirname, 'node_modules', FA_PACKAGE, 'svgs');
			const dest = path.resolve(__dirname, 'web/dist/fa');
			fs.mkdirSync(dest, { recursive: true });
			for (const style of FA_STYLES) {
				const from = path.join(source, style);
				const icons = {};
				for (const file of fs.readdirSync(from)) {
					if (!file.endsWith('.svg')) continue;
					// The license comment is kept on purpose (attribution, see LICENSE above)
					icons[file.slice(0, -4)] = fs.readFileSync(path.join(from, file), 'utf8').trim();
				}
				fs.writeFileSync(path.join(dest, `${style}.json`), JSON.stringify(icons));
			}
		},
	};
}

// https://vitejs.dev/config/
export default defineConfig(({command}) => ({
	base: command === 'serve' ? '' : '/dist/',
	build: {
		commonjsOptions: {
			transformMixedEsModules: true,
		},
		manifest: true,
		outDir: path.resolve(__dirname, 'web/dist/'),
		rollupOptions: {
			input: {
				app: path.resolve(__dirname, 'src/js/app.js'),
				// ICONS: the separate Font Awesome stylesheet entry (webfont CSS) was removed; icons are inline SVG now
				// (see fontAwesomeSvgs() above).
			}
		},
		sourcemap: true,
	},
	plugins: [
		tailwindcss(),
		fontAwesomeSvgs(), // ICONS: packs Font Awesome SVGs into web/dist/fa/<style>.json (see above)
		manifestSRI(),
		viteCompression({
			filter: /\.(js|mjs|json|css|map)$/i
		}),
		ViteRestart({
			reload: [
				'templates/**/*',
			],
		}),
	],
	publicDir: path.resolve(__dirname, 'src/public'),
	resolve: {
		alias: {
			'@': path.resolve(__dirname, 'src'),
			'@css': path.resolve(__dirname, 'src/css'),
			'@js': path.resolve(__dirname, 'src/js'),
		},
	},
	server: {
		// Allow cross-origin requests -- https://github.com/vitejs/vite/security/advisories/GHSA-vg6x-rcgg-rjx6
		allowedHosts: true,
		cors: {
			  origin: /(\.local|\.site|localhost)/
		},
		fs: {
			  strict: false
		},
		headers: {
			  "Access-Control-Allow-Private-Network": "true",
		},
		host: '0.0.0.0',
		// Vite prefixes asset URLs in CSS (url(...) for fonts, images) with `origin` while the dev server runs.
		// It was 'http://localhost:3000', which the browser can't reach from the https DDEV site (wrong host, and
		// http from an https page is blocked), so CSS-referenced files failed in dev only. Found when the
		// Font Awesome webfonts wouldn't load under HMR. It now matches the URL the page loads Vite from
		// (config/vite.php devServerPublic = site URL + :3000). DDEV_PRIMARY_URL is set inside the DDEV web container,
		// where Vite runs; the fallback keeps it working outside DDEV.
		origin: process.env.DDEV_PRIMARY_URL ? `${process.env.DDEV_PRIMARY_URL}:3000` : 'http://localhost:3000',
		port: 3000,
		strictPort: true,
	},
}));