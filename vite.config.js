import {defineConfig} from 'vite';
import tailwindcss from '@tailwindcss/vite';
//import critical from 'rollup-plugin-critical';
import manifestSRI from 'vite-plugin-manifest-sri';
import path from 'path';
import viteCompression from 'vite-plugin-compression2';
import ViteRestart from 'vite-plugin-restart';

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
				// ICONS: Font Awesome Pro is its own entry (its own stylesheet) instead of being part of app.css.
				// Its CSS maps every Pro icon name to a glyph (~60KB gzipped). Inside app.css that would block the
				// first paint on every page; as a separate file the layout loads it without blocking rendering
				// (craft.vite.script(…, true) in genericPageLayout.twig), the same way the old deferred kit did.
				fontawesome: path.resolve(__dirname, 'src/css/app-fontawesome.css'),
			}
		},
		sourcemap: true,
	},
	plugins: [
		tailwindcss(),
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