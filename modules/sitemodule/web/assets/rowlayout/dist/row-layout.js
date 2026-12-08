/**
 * Row Layout field (fields/RowLayout.php): one tab per breakpoint. Each tab holds the row's column alignment
 * (Top / Middle / Bottom / Match heights) and its gutter (None … 4x, with a preview).
 *
 * Built like the Column Layout field (../columnlayout/dist/column-layout.js) and styled by its column-layout.css:
 * same tabs, "set here / inherited / default" states, notes and reset-with-undo footer. Only the controls differ.
 *
 * State lives in a hidden input as JSON: {"df":{"g":"base"},"md":{"a":"center","g":"2x"}}.
 * Anything a breakpoint doesn't set is inherited from the nearest smaller one; anything set nowhere uses the
 * stylesheet default (config.defaults: Match heights, 2x), shown as "Default".
 */
(function () {
	const ALIGN_LABELS = { start: 'Top', center: 'Middle', end: 'Bottom', stretch: 'Match heights' };
	const ALIGN_ORDER = ['start', 'center', 'end', 'stretch'];
	const GUTTER_LABELS = { 0: 'None', quarter: '¼', half: '½', base: '1×', '2x': '2×', '3x': '3×', '4x': '4×' };
	const GUTTER_NAMES = { 0: 'None', quarter: 'Quarter', half: 'Half', base: 'Base', '2x': '2x', '3x': '3x', '4x': '4x' };
	// Preview spacing in px, proportional to the --spacing-* scale (base = 1 unit), for the preview and tab indicators
	const GUTTER_UNITS = { 0: 0, quarter: 0.25, half: 0.5, base: 1, '2x': 2, '3x': 3, '4x': 4 };
	let uid = 0;

	const el = (tag, attrs = {}, ...children) => {
		const node = document.createElement(tag);
		for (const [key, value] of Object.entries(attrs)) {
			if (value === null || value === undefined || value === false) continue;
			if (key === 'class') node.className = value;
			else if (key === 'text') node.textContent = value;
			else if (key === 'html') node.innerHTML = value;
			else node.setAttribute(key, value === true ? '' : value);
		}
		node.append(...children);
		return node;
	};

	class RowLayoutField {
		constructor(id, config) {
			this.root = document.getElementById(id);
			if (!this.root || this.root.dataset.ready) return;
			this.root.dataset.ready = '1';

			this.config = config;
			this.bps = config.breakpoints;
			this.icons = config.icons || {};
			this.defaults = config.defaults || { a: 'stretch', g: '2x' };
			this.input = this.root.querySelector('.row-layout-field__value');
			this.disabled = this.input.disabled;
			this.value = this.parse(this.input.value);
			this.prefix = `${id}-${++uid}`;
			this.current = this.bps[0];

			const ui = this.root.querySelector('.row-layout-field__ui');
			ui.append(this.buildTabs(), this.buildPanel());
			this.update();
		}

		parse(json) {
			try {
				const value = JSON.parse(json || '{}');
				return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
			} catch (e) {
				return {};
			}
		}

		device(bp) {
			return this.config.devices?.[bp] || { name: bp, min: '', label: bp };
		}

		own(bp, key) {
			return this.value[bp]?.[key] ?? null;
		}

		/** Value in effect at bp, and the breakpoint it comes from (from: null = stylesheet default). */
		resolve(bp, key) {
			for (let i = this.bps.indexOf(bp); i >= 0; i--) {
				const v = this.value[this.bps[i]]?.[key];
				if (v !== undefined && v !== null) return { value: v, from: this.bps[i] };
			}
			return { value: this.defaults[key] ?? null, from: null };
		}

		set(key, v) {
			const bp = this.current;
			if (v === null || v === '') {
				if (this.value[bp]) {
					delete this.value[bp][key];
					if (!Object.keys(this.value[bp]).length) delete this.value[bp];
				}
			} else {
				this.value[bp] = this.value[bp] || {};
				this.value[bp][key] = v;
			}
			this.hideUndo();
			this.commit();
		}

		/** Writes the value to the hidden input, tells Craft it changed, and refreshes the UI. */
		commit() {
			this.input.value = JSON.stringify(this.value);
			// Let Craft's element editor notice the change (drafts, unsaved-changes prompt)
			this.input.dispatchEvent(new Event('input', { bubbles: true }));
			this.input.dispatchEvent(new Event('change', { bubbles: true }));
			if (window.jQuery) window.jQuery(this.input).trigger('change');
			this.update();
		}

		/* ---------- Tabs (same markup as Column Layout; the mini indicator shows the gutter) ---------- */

		buildTabs() {
			this.tabs = {};
			const list = el('div', { class: 'column-layout-field__tabs', role: 'tablist', 'aria-label': 'Screen sizes' });

			for (const bp of this.bps) {
				const d = this.device(bp);
				const icon = el('span', { class: `column-layout-field__tab-icon${d.rotate ? ' is-rotated' : ''}`, html: d.icon || '', 'aria-hidden': 'true' });
				// Gutter indicator: three small columns spaced by the gutter in effect there
				const gap = el('span', { class: 'row-layout-field__mini', 'aria-hidden': 'true' }, el('span'), el('span'), el('span'));
				const tab = el('button', {
					type: 'button',
					role: 'tab',
					id: `${this.prefix}-tab-${bp}`,
					'aria-controls': `${this.prefix}-panel`,
					class: 'column-layout-field__tab',
					title: d.label,
				},
					el('span', { class: 'column-layout-field__dot', 'aria-hidden': 'true' }),
					icon,
					el('span', { class: 'column-layout-field__tab-name', text: d.name }),
					el('span', { class: 'column-layout-field__tab-min', text: d.min }),
					gap,
				);
				tab.addEventListener('click', () => this.select(bp));
				tab.addEventListener('keydown', (e) => this.tabKey(e, bp));
				list.append(tab);
				this.tabs[bp] = { tab, gap };
			}
			return list;
		}

		select(bp, focus = false) {
			this.current = bp;
			this.update();
			if (focus) this.tabs[bp].tab.focus();
		}

		tabKey(e, bp) {
			const i = this.bps.indexOf(bp);
			const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: this.bps.length - 1 }[e.key];
			if (next === undefined) return;
			e.preventDefault();
			this.select(this.bps[(next + this.bps.length) % this.bps.length], true);
		}

		/* ---------- Panel ---------- */

		buildPanel() {
			const panel = el('div', { class: 'column-layout-field__panel', role: 'tabpanel', id: `${this.prefix}-panel` });
			panel.append(this.buildAlign(), this.buildGutter(), this.buildFooter());
			this.panel = panel;
			return panel;
		}

		section(label, control, aside) {
			return el('div', { class: 'column-layout-field__section' },
				el('span', { class: 'column-layout-field__label', text: label }),
				control,
				el('div', { class: 'column-layout-field__aside' }, aside),
			);
		}

		/** Toggle-button group: clicking the value set here clears it (inherit again). */
		buttonGroup(key, values, label, render) {
			const buttons = {};
			const group = el('div', { class: 'column-layout-field__controls', role: 'group' });
			for (const v of values) {
				const b = el('button', { type: 'button', class: 'btn small column-layout-field__opt', disabled: this.disabled, ...render(v) });
				if (!this.disabled) b.addEventListener('click', () => this.set(key, this.own(this.current, key) === v ? null : v));
				buttons[v] = b;
				group.append(b);
			}
			return { group, buttons, label };
		}

		buildAlign() {
			const values = ALIGN_ORDER.filter((x) => this.config.alignments.includes(x));
			this.align = this.buttonGroup('a', values, 'Alignment', (a) => ({
				class: 'btn small column-layout-field__opt column-layout-field__opt--icon',
				'aria-label': ALIGN_LABELS[a],
				html: this.icons[a] || ALIGN_LABELS[a],
			}));
			this.align.note = el('span', { class: 'column-layout-field__note' });
			return this.section('Align', this.align.group, this.align.note);
		}

		buildGutter() {
			this.gutter = this.buttonGroup('g', this.config.gutters, 'Gutter', (g) => ({
				'aria-label': `Gutter: ${GUTTER_NAMES[g]}`,
				text: GUTTER_LABELS[g] ?? g,
			}));
			this.gutter.note = el('span', { class: 'column-layout-field__note' });
			// Preview: three columns spaced by the gutter in effect on this tab
			this.gutter.preview = el('div', { class: 'row-layout-field__preview', 'aria-hidden': 'true' }, el('span'), el('span'), el('span'));
			const control = el('div', { class: 'row-layout-field__gutter' }, this.gutter.group, this.gutter.preview);
			return this.section('Gutter', control, this.gutter.note);
		}

		/* ---------- Reset this tab / reset all, with undo (same as Column Layout) ---------- */

		buildFooter() {
			const resetTab = el('button', { type: 'button', class: 'column-layout-field__link', disabled: this.disabled });
			const resetAll = el('button', { type: 'button', class: 'column-layout-field__link', text: 'Reset all', disabled: this.disabled });
			const message = el('span', { class: 'column-layout-field__status-text' });
			const undo = el('button', { type: 'button', class: 'column-layout-field__link column-layout-field__link--strong', text: 'Undo' });
			const status = el('span', { class: 'column-layout-field__status', role: 'status', 'aria-live': 'polite' }, message, undo);
			const footer = el('div', { class: 'column-layout-field__footer' }, resetTab, status, resetAll);

			if (!this.disabled) {
				resetTab.addEventListener('click', () => {
					const name = this.device(this.current).name;
					this.reset(() => delete this.value[this.current], `${name} reset`);
				});
				resetAll.addEventListener('click', () => this.reset(() => { this.value = {}; }, 'All settings cleared'));
				undo.addEventListener('click', () => {
					if (!this.snapshot) return;
					this.value = this.snapshot;
					this.hideUndo();
					this.commit();
					this.tabs[this.current].tab.focus();
				});
			}

			this.footer = { footer, resetTab, resetAll, status, message, undo };
			this.hideUndo();
			return footer;
		}

		reset(change, message) {
			this.snapshot = JSON.parse(JSON.stringify(this.value));
			change();
			this.commit();
			this.showUndo(message);
		}

		showUndo(message) {
			clearTimeout(this.undoTimer);
			this.footer.message.textContent = message;
			this.footer.status.hidden = false;
			this.update();
			this.footer.undo.focus();
			this.undoTimer = setTimeout(() => {
				const hadFocus = document.activeElement === this.footer.undo;
				this.hideUndo();
				this.update();
				if (hadFocus) this.tabs[this.current].tab.focus();
			}, 8000);
		}

		hideUndo() {
			clearTimeout(this.undoTimer);
			this.snapshot = null;
			if (!this.footer) return;
			this.footer.status.hidden = true;
			this.footer.message.textContent = '';
		}

		/* ---------- Refresh ---------- */

		note(res, names) {
			if (res.from === null) return `Default: ${names[res.value] ?? res.value}`;
			if (res.from === this.current) return 'Set here';
			return `From ${this.device(res.from).name}`;
		}

		/** Marks the button for the value in effect: filled if set here, dashed if inherited, plain if default. */
		mark(group, res, names) {
			const own = res.from === this.current;
			for (const [v, btn] of Object.entries(group.buttons)) {
				btn.classList.remove('is-own', 'is-inherited', 'is-default');
				if (res.value === v) btn.classList.add(own ? 'is-own' : res.from === null ? 'is-default' : 'is-inherited');
				btn.setAttribute('aria-pressed', String(own && res.value === v));
				btn.title = (names[v] ?? v) + (res.value === v && !own ? (res.from === null ? ' (default)' : ' (inherited)') : '');
			}
			group.group.setAttribute('aria-label', `${group.label} on ${this.device(this.current).name}`);
		}

		spacing(g, unitPx) {
			return `${(GUTTER_UNITS[g] ?? 2) * unitPx}px`;
		}

		update() {
			const bp = this.current;

			// Tabs: selection, "sets something" dot, gutter indicator
			for (const b of this.bps) {
				const { tab, gap } = this.tabs[b];
				const selected = b === bp;
				tab.classList.toggle('is-selected', selected);
				tab.classList.toggle('is-set', !!this.value[b]);
				tab.setAttribute('aria-selected', String(selected));
				tab.tabIndex = selected ? 0 : -1;
				const g = this.resolve(b, 'g');
				gap.style.gap = this.spacing(g.value, 2);
				gap.classList.toggle('is-inherited', g.from !== b);
				const bits = [this.device(b).label];
				if (this.value[b]) bits.push('has settings');
				tab.setAttribute('aria-label', bits.join(', '));
			}
			this.panel.setAttribute('aria-labelledby', this.tabs[bp].tab.id);

			// Align
			const a = this.resolve(bp, 'a');
			this.mark(this.align, a, ALIGN_LABELS);
			this.align.note.textContent = this.note(a, ALIGN_LABELS);

			// Gutter
			const g = this.resolve(bp, 'g');
			this.mark(this.gutter, g, GUTTER_NAMES);
			this.gutter.note.textContent = this.note(g, GUTTER_NAMES);
			this.gutter.preview.style.gap = this.spacing(g.value, 6);
			this.gutter.preview.classList.toggle('is-inherited', g.from !== bp);

			// Notes: full text on hover in case a narrow slideout cuts them off
			for (const n of [this.align.note, this.gutter.note]) n.title = n.textContent;

			// Footer: resets only when there's something to reset; while undo is offered, only that
			const undoing = !this.footer.status.hidden;
			this.footer.resetTab.textContent = `Reset ${this.device(bp).name}`;
			this.footer.resetTab.hidden = undoing || !this.value[bp];
			this.footer.resetAll.hidden = undoing || !Object.keys(this.value).length;
			this.footer.footer.hidden = !undoing && this.footer.resetTab.hidden && this.footer.resetAll.hidden;
		}
	}

	window.Craft = window.Craft || {};
	window.Craft.RowLayoutField = RowLayoutField;
})();
