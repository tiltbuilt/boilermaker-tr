/**
 * Column Layout field: one tab per breakpoint. Each tab holds a 12-step width ruler, an order control
 * (First, a 1–n stepper, Last) and alignment buttons.
 *
 * State lives in a hidden input as JSON: {"df":{"w":12},"md":{"w":6,"o":"last"}}.
 * Anything a breakpoint doesn't set is inherited from the nearest smaller one.
 */
(function () {
	const COLUMNS = 12;
	const FRACTIONS = { 2: '1/6', 3: '1/4', 4: '1/3', 5: '5/12', 6: '1/2', 7: '7/12', 8: '2/3', 9: '3/4', 10: '5/6', 12: 'Full' };
	const ALIGN_LABELS = { start: 'Top', center: 'Middle', end: 'Bottom', stretch: 'Match heights' };
	const ALIGN_ORDER = ['start', 'center', 'end', 'stretch'];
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

	const widthLabel = (w) => FRACTIONS[w] || `${w}/12`;
	const orderLabel = (o) => (o === 'first' ? 'First' : o === 'last' ? 'Last' : `Position ${o}`);

	class ColumnLayoutField {
		constructor(id, config) {
			this.root = document.getElementById(id);
			if (!this.root || this.root.dataset.ready) return;
			this.root.dataset.ready = '1';

			this.config = config;
			this.bps = config.breakpoints;
			this.icons = config.icons || {};
			this.maxOrder = config.maxOrder || COLUMNS;
			this.input = this.root.querySelector('.column-layout-field__value');
			this.disabled = this.input.disabled;
			this.value = this.parse(this.input.value);
			this.prefix = `${id}-${++uid}`;
			this.current = this.bps[0];

			const ui = this.root.querySelector('.column-layout-field__ui');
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

		/** Value in effect at bp, and the breakpoint it comes from. */
		resolve(bp, key) {
			for (let i = this.bps.indexOf(bp); i >= 0; i--) {
				const v = this.value[this.bps[i]]?.[key];
				if (v !== undefined && v !== null) return { value: v, from: this.bps[i] };
			}
			return { value: null, from: null };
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
			// A new edit makes a pending undo stale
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

		/* ---------- Tabs ---------- */

		buildTabs() {
			this.tabs = {};
			const list = el('div', { class: 'column-layout-field__tabs', role: 'tablist', 'aria-label': 'Screen sizes' });

			for (const bp of this.bps) {
				const d = this.device(bp);
				const icon = el('span', { class: `column-layout-field__tab-icon${d.rotate ? ' is-rotated' : ''}`, html: d.icon || '', 'aria-hidden': 'true' });
				const mini = el('span', { class: 'column-layout-field__mini', 'aria-hidden': 'true' });
				const miniBar = el('span');
				mini.append(miniBar);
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
					mini,
				);
				tab.addEventListener('click', () => this.select(bp));
				tab.addEventListener('keydown', (e) => this.tabKey(e, bp));
				list.append(tab);
				this.tabs[bp] = { tab, miniBar };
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
			panel.append(this.buildWidth(), this.buildOrder(), this.buildAlign(), this.buildFooter());
			this.panel = panel;
			return panel;
		}

		/* ---------- Reset this tab / reset all, with undo ---------- */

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
			// The reset button just disappeared, so keep focus somewhere useful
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

		section(label, control, aside) {
			return el('div', { class: 'column-layout-field__section' },
				el('span', { class: 'column-layout-field__label', text: label }),
				control,
				el('div', { class: 'column-layout-field__aside' }, aside),
			);
		}

		buildWidth() {
			const track = el('div', { class: 'column-layout-field__track', role: 'slider', tabindex: this.disabled ? '-1' : '0', 'aria-valuemin': '1', 'aria-valuemax': String(COLUMNS) });
			for (let i = 1; i < COLUMNS; i++) {
				track.append(el('span', { class: 'column-layout-field__tick', style: `left:${(i / COLUMNS) * 100}%` }));
			}
			const bar = el('span', { class: 'column-layout-field__bar' });
			const barText = el('span', { class: 'column-layout-field__bar-text' });
			bar.append(barText, el('span', { class: 'column-layout-field__grip' }));
			track.append(bar);

			const toggle = el('button', { type: 'button', class: 'btn small column-layout-field__toggle', disabled: this.disabled });

			if (!this.disabled) {
				track.addEventListener('pointerdown', (e) => this.drag(e, track));
				track.addEventListener('keydown', (e) => this.widthKey(e));
				toggle.addEventListener('click', () => {
					const bp = this.current;
					if (this.own(bp, 'w') !== null) this.set('w', null);
					else this.set('w', this.resolve(bp, 'w').value ?? COLUMNS);
				});
			}

			this.width = { track, bar, barText, toggle };
			return this.section('Width', track, toggle);
		}

		drag(e, track) {
			if (e.button !== 0) return;
			e.preventDefault();
			track.focus();
			const rect = track.getBoundingClientRect();
			const setFrom = (x) => {
				const w = Math.max(1, Math.min(COLUMNS, Math.round(((x - rect.left) / rect.width) * COLUMNS)));
				if (w !== this.own(this.current, 'w')) this.set('w', w);
			};
			setFrom(e.clientX);
			const move = (ev) => setFrom(ev.clientX);
			const up = () => {
				window.removeEventListener('pointermove', move);
				window.removeEventListener('pointerup', up);
			};
			window.addEventListener('pointermove', move);
			window.addEventListener('pointerup', up);
		}

		widthKey(e) {
			const bp = this.current;
			const current = this.resolve(bp, 'w').value ?? COLUMNS;
			const map = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: 1, End: COLUMNS };
			if (e.key in map) {
				e.preventDefault();
				this.set('w', Math.max(1, Math.min(COLUMNS, map[e.key])));
			} else if ((e.key === 'Delete' || e.key === 'Backspace') && this.own(bp, 'w') !== null) {
				e.preventDefault();
				this.set('w', null);
			}
		}

		buildOrder() {
			const first = el('button', { type: 'button', class: 'btn small column-layout-field__opt', text: 'First', disabled: this.disabled });
			const last = el('button', { type: 'button', class: 'btn small column-layout-field__opt', text: 'Last', disabled: this.disabled });
			const minus = el('button', { type: 'button', class: 'column-layout-field__step', 'aria-label': 'Earlier', html: this.icons.minus || '−', disabled: this.disabled });
			const plus = el('button', { type: 'button', class: 'column-layout-field__step', 'aria-label': 'Later', html: this.icons.plus || '+', disabled: this.disabled });
			const number = el('input', {
				type: 'number',
				class: 'column-layout-field__number',
				min: '1',
				max: String(this.maxOrder),
				step: '1',
				placeholder: '–',
				inputmode: 'numeric',
				'aria-label': `Position, 1 to ${this.maxOrder}`,
				disabled: this.disabled,
			});
			const stepper = el('span', { class: 'column-layout-field__stepper', role: 'group', 'aria-label': 'Position' }, minus, number, plus);
			const clear = el('button', { type: 'button', class: 'column-layout-field__clear', 'aria-label': 'Clear order', title: 'Clear (inherit)', html: this.icons.clear || '×', disabled: this.disabled });
			const note = el('span', { class: 'column-layout-field__note' });

			const clamp = (n) => String(Math.max(1, Math.min(this.maxOrder, n)));
			const currentNumber = () => {
				const v = this.resolve(this.current, 'o').value;
				return v && /^\d+$/.test(v) ? parseInt(v, 10) : null;
			};

			if (!this.disabled) {
				const toggle = (v) => this.set('o', this.own(this.current, 'o') === v ? null : v);
				first.addEventListener('click', () => toggle('first'));
				last.addEventListener('click', () => toggle('last'));
				// From empty (or First/Last), either button starts at 1; − stops at 1
				minus.addEventListener('click', () => {
					const n = currentNumber();
					this.set('o', clamp(n === null ? 1 : n - 1));
				});
				plus.addEventListener('click', () => {
					const n = currentNumber();
					this.set('o', clamp(n === null ? 1 : n + 1));
				});
				number.addEventListener('change', () => {
					const n = parseInt(number.value, 10);
					this.set('o', Number.isNaN(n) ? null : clamp(n));
				});
				clear.addEventListener('click', () => this.set('o', null));
			}

			this.order = { first, last, minus, plus, number, stepper, clear, note };
			const control = el('div', { class: 'column-layout-field__controls' }, first, stepper, last, clear);
			return this.section('Order', control, note);
		}

		buildAlign() {
			const buttons = {};
			const group = el('div', { class: 'column-layout-field__controls', role: 'group' });
			for (const a of ALIGN_ORDER.filter((x) => this.config.alignments.includes(x))) {
				const b = el('button', {
					type: 'button',
					class: 'btn small column-layout-field__opt column-layout-field__opt--icon',
					'aria-label': ALIGN_LABELS[a],
					html: this.icons[a] || ALIGN_LABELS[a],
					disabled: this.disabled,
				});
				if (!this.disabled) {
					b.addEventListener('click', () => this.set('a', this.own(this.current, 'a') === a ? null : a));
				}
				buttons[a] = b;
				group.append(b);
			}
			const note = el('span', { class: 'column-layout-field__note' });
			this.align = { group, buttons, note };
			return this.section('Align', group, note);
		}

		/* ---------- Refresh ---------- */

		note(res) {
			if (res.value === null) return 'Not set';
			if (res.from === this.current) return 'Set here';
			return `From ${this.device(res.from).name}`;
		}

		update() {
			const bp = this.current;
			const d = this.device(bp);

			// Tabs: selection, "sets something" dot, mini width bar
			for (const b of this.bps) {
				const { tab, miniBar } = this.tabs[b];
				const selected = b === bp;
				tab.classList.toggle('is-selected', selected);
				tab.classList.toggle('is-set', !!this.value[b]);
				tab.setAttribute('aria-selected', String(selected));
				tab.tabIndex = selected ? 0 : -1;
				const w = this.resolve(b, 'w');
				miniBar.style.width = `${((w.value ?? COLUMNS) / COLUMNS) * 100}%`;
				miniBar.classList.toggle('is-inherited', w.from !== b);
				const bits = [this.device(b).label];
				if (this.value[b]) bits.push('has settings');
				tab.setAttribute('aria-label', bits.join(', '));
			}
			this.panel.setAttribute('aria-labelledby', this.tabs[bp].tab.id);

			// Width
			const w = this.resolve(bp, 'w');
			const span = w.value ?? COLUMNS;
			const ownW = w.from === bp;
			this.width.bar.style.width = `calc(${(span / COLUMNS) * 100}% - 6px)`;
			this.width.bar.classList.toggle('is-inherited', !ownW);
			this.width.barText.textContent = widthLabel(span) + (w.value === null ? ' (default)' : '');
			this.width.track.setAttribute('aria-label', `Width on ${d.name}`);
			this.width.track.setAttribute('aria-valuenow', String(span));
			this.width.track.setAttribute('aria-valuetext', `${widthLabel(span)}${ownW ? '' : ', inherited'}`);
			if (bp === this.bps[0]) {
				this.width.toggle.textContent = 'Clear';
				this.width.toggle.hidden = !ownW;
			} else {
				this.width.toggle.hidden = false;
				this.width.toggle.textContent = ownW ? 'Inherit' : 'Override';
			}

			// Order
			const o = this.resolve(bp, 'o');
			const ownO = o.from === bp;
			const state = (v) => (o.value === v ? (ownO ? 'is-own' : 'is-inherited') : '');
			const isNumber = o.value !== null && /^\d+$/.test(o.value);
			for (const [v, btn] of [['first', this.order.first], ['last', this.order.last]]) {
				btn.classList.remove('is-own', 'is-inherited');
				if (state(v)) btn.classList.add(state(v));
				btn.setAttribute('aria-pressed', String(ownO && o.value === v));
			}
			this.order.stepper.classList.remove('is-own', 'is-inherited');
			if (isNumber) this.order.stepper.classList.add(ownO ? 'is-own' : 'is-inherited');
			if (document.activeElement !== this.order.number) this.order.number.value = isNumber ? o.value : '';
			const n = isNumber ? parseInt(o.value, 10) : null;
			this.order.minus.disabled = this.disabled || n === 1;
			this.order.plus.disabled = this.disabled || n === this.maxOrder;
			this.order.clear.hidden = !ownO;
			this.order.note.textContent = this.note(o);
			this.order.stepper.setAttribute('aria-label', `Position on ${d.name}${o.value !== null && !ownO ? `, inherited: ${orderLabel(o.value)}` : ''}`);

			// Align
			const a = this.resolve(bp, 'a');
			const ownA = a.from === bp;
			for (const [v, btn] of Object.entries(this.align.buttons)) {
				btn.classList.remove('is-own', 'is-inherited');
				if (a.value === v) btn.classList.add(ownA ? 'is-own' : 'is-inherited');
				btn.setAttribute('aria-pressed', String(ownA && a.value === v));
				btn.title = ALIGN_LABELS[v] + (a.value === v && !ownA ? ' (inherited)' : '');
			}
			this.align.group.setAttribute('aria-label', `Alignment on ${d.name}`);
			this.align.note.textContent = this.note(a);

			// Notes: full text on hover in case a narrow slideout cuts them off
			for (const n of [this.order.note, this.align.note]) n.title = n.textContent;

			// Footer: resets only when there's something to reset; while undo is offered, only that
			const undoing = !this.footer.status.hidden;
			this.footer.resetTab.textContent = `Reset ${d.name}`;
			this.footer.resetTab.hidden = undoing || !this.value[bp];
			this.footer.resetAll.hidden = undoing || !Object.keys(this.value).length;
			this.footer.footer.hidden = !undoing && this.footer.resetTab.hidden && this.footer.resetAll.hidden;
		}
	}

	window.Craft = window.Craft || {};
	window.Craft.ColumnLayoutField = ColumnLayoutField;
})();
