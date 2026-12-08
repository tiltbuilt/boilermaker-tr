/**
 * Split Layout field (fields/SplitLayout.php): the layout of a Side by Side Media section, one tab per breakpoint.
 *
 * - Phone tab (df): the two sides stack. Order (content or media first; also the HTML order), plus the media frame
 *   and media position.
 * - Tablet and up: side by side. Content width (ruler; the media side gets the rest), content side, content
 *   alignment, plus frame and position.
 *
 * Built like the Column Layout / Row Layout fields and styled by the shared column-layout.css: same tabs, "set here /
 * inherited / default" states, notes and reset-with-undo footer.
 *
 * State lives in a hidden input as JSON: {"df":{"o":"media","f":"video"},"md":{"w":5,"s":"right"}}.
 * Anything a breakpoint doesn't set is inherited from the nearest smaller one; anything set nowhere uses the default
 * (config.defaults). The content side's default follows the phone order: content first → left.
 */
(function () {
	const COLUMNS = 12;
	const FRACTIONS = { 2: '1/6', 3: '1/4', 4: '1/3', 5: '5/12', 6: '1/2', 7: '7/12', 8: '2/3', 9: '3/4', 10: '5/6' };
	const ORDER_LABELS = { content: 'Content first', media: 'Media first' };
	const SIDE_LABELS = { left: 'Left', right: 'Right' };
	const ALIGN_LABELS = { start: 'Top', center: 'Middle', end: 'Bottom' };
	const FRAME_LABELS = { auto: 'Auto', square: '1:1', video: '16:9', '4/3': '4:3', '3/2': '3:2', '2/1': '2:1', '3/1': '3:1', '4/1': '4:1' };
	const FRAME_NAMES = { auto: 'the media\'s own ratio', square: 'square (1:1)', video: '16:9', '4/3': '4:3', '3/2': '3:2', '2/1': '2:1', '3/1': '3:1', '4/1': '4:1' };
	const POSITION_LABELS = {
		'left-top': 'Top left', top: 'Top', 'right-top': 'Top right',
		left: 'Left', center: 'Center', right: 'Right',
		'left-bottom': 'Bottom left', bottom: 'Bottom', 'right-bottom': 'Bottom right',
	};
	const widthLabel = (w) => FRACTIONS[w] || `${w}/12`;
	let uid = 0;

	/* TOOLTIPS: help text for each control, shown in Craft's standard info icon (ⓘ) next to the control's label.
	   Each <span class="info"> is turned into an icon with a popover by Craft's infoicon plugin (see constructor). */
	const HELP = {
		o: 'On phones the content and the media stack. This sets which one comes first. On larger screens, where they sit side by side, it also sets the default side: content first puts the content on the left.',
		w: 'How much of the section’s width the content takes on this screen size and larger; the media takes the rest. Drag or click the ruler, or use the arrow keys. “Override” sets a width for this screen size; “Inherit” goes back to the width from the smaller size (1/2 if none is set).',
		s: 'Which side the content sits on, with the media on the other side. If not set, it follows the phone order: content first puts the content on the left.',
		a: 'Where the content sits vertically when the media side is taller than the content.',
		f: 'The minimum shape of the media side. The photo or video always fills its side completely; this stops the side getting shorter than this shape when there is little content. With more content, the side grows taller and the media is cropped to fit. “Auto” uses the photo or video’s own shape.',
		p: 'Which part of the photo or video stays in view when it is cropped to fill its side. Pick the area that matters most, like a face.',
	};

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

	class SplitLayoutField {
		constructor(id, config) {
			this.root = document.getElementById(id);
			if (!this.root || this.root.dataset.ready) return;
			this.root.dataset.ready = '1';

			this.config = config;
			this.bps = config.breakpoints;
			this.icons = config.icons || {};
			this.defaults = config.defaults || {};
			this.minW = config.minWidth || 2;
			this.maxW = config.maxWidth || 10;
			this.input = this.root.querySelector('.split-layout-field__value');
			this.disabled = this.input.disabled;
			this.value = this.parse(this.input.value);
			this.prefix = `${id}-${++uid}`;
			this.current = this.bps[0];

			const ui = this.root.querySelector('.split-layout-field__ui');
			ui.append(this.buildTabs(), this.buildPanel());
			// TOOLTIPS: turn the help spans into Craft info icons. They're created after Craft's own initUiElements
			// pass over the page, so they need initialising here.
			if (window.jQuery && window.jQuery.fn.infoicon) window.jQuery('.info', ui).infoicon();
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

		stacked(bp) {
			return bp === this.bps[0];
		}

		own(bp, key) {
			return this.value[bp]?.[key] ?? null;
		}

		/** Value in effect at bp and where it comes from (from: null = default). */
		resolve(bp, key) {
			for (let i = this.bps.indexOf(bp); i >= 0; i--) {
				const v = this.value[this.bps[i]]?.[key];
				if (v !== undefined && v !== null) return { value: v, from: this.bps[i] };
			}
			if (key === 's') {
				// Content side follows the phone order unless set: content first → left
				return { value: this.resolve(this.bps[0], 'o').value === 'media' ? 'right' : 'left', from: null, follows: true };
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

		/* ---------- Tabs: the mini bar shows the content column's width and side ---------- */

		buildTabs() {
			this.tabs = {};
			const list = el('div', { class: 'column-layout-field__tabs', role: 'tablist', 'aria-label': 'Screen sizes' });

			for (const bp of this.bps) {
				const d = this.device(bp);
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
					el('span', { class: 'column-layout-field__tab-icon', html: d.icon || '', 'aria-hidden': 'true' }),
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
			this.orderSection = this.buildChoice('o', 'Order', Object.keys(ORDER_LABELS), (v) => ({ text: ORDER_LABELS[v] }), ORDER_LABELS);
			this.widthSection = this.buildWidth();
			this.sideSection = this.buildChoice('s', 'Content', Object.keys(SIDE_LABELS), (v) => ({
				class: 'btn small column-layout-field__opt',
				html: `${this.icons[v] || ''}<span>${SIDE_LABELS[v]}</span>`,
				'aria-label': `Content on the ${v}`,
			}), SIDE_LABELS);
			this.alignSection = this.buildChoice('a', 'Align', Object.keys(ALIGN_LABELS), (v) => ({
				class: 'btn small column-layout-field__opt column-layout-field__opt--icon',
				html: this.icons[v] || ALIGN_LABELS[v],
				'aria-label': `Content: ${ALIGN_LABELS[v]}`,
			}), ALIGN_LABELS);
			this.frameSection = this.buildChoice('f', 'Frame', this.config.frames, (v) => ({
				text: FRAME_LABELS[v] ?? v,
				'aria-label': `Minimum frame: ${FRAME_NAMES[v] ?? v}`,
			}), FRAME_LABELS);
			this.positionSection = this.buildPosition();
			panel.append(
				this.orderSection.section, this.widthSection.section, this.sideSection.section, this.alignSection.section,
				this.frameSection.section, this.positionSection.section, this.buildFooter(),
			);
			this.panel = panel;
			return panel;
		}

		/** One row of the panel: label (with its help icon), the control, and a note or button on the right. */
		section(label, control, aside, key) {
			const labelEl = el('span', { class: 'column-layout-field__label' }, label);
			// TOOLTIPS: help icon after the label (textContent, so the help text is never parsed as HTML)
			if (HELP[key]) {
				const info = el('span', { class: 'info split-layout-field__info' });
				info.textContent = HELP[key];
				labelEl.append(info);
			}
			return el('div', { class: 'column-layout-field__section' },
				labelEl,
				control,
				el('div', { class: 'column-layout-field__aside' }, aside),
			);
		}

		/** Toggle-button group: clicking the value set here clears it (inherit again). */
		buildChoice(key, label, values, render, names) {
			const buttons = {};
			const group = el('div', { class: 'column-layout-field__controls', role: 'group' });
			for (const v of values) {
				const attrs = render(v);
				// TOOLTIPS: hover text on every button (its accessible name, e.g. "Minimum frame: 4:3")
				const b = el('button', { type: 'button', class: 'btn small column-layout-field__opt', disabled: this.disabled, title: attrs['aria-label'] || attrs.text || null, ...attrs });
				if (!this.disabled) b.addEventListener('click', () => this.set(key, this.own(this.current, key) === v ? null : v));
				buttons[v] = b;
				group.append(b);
			}
			const note = el('span', { class: 'column-layout-field__note' });
			return { key, label, group, buttons, names, note, section: this.section(label, group, note, key) };
		}

		buildPosition() {
			const buttons = {};
			const grid = el('div', { class: 'split-layout-field__positions', role: 'group' });
			for (const p of this.config.positions) {
				const b = el('button', {
					type: 'button',
					class: 'split-layout-field__position',
					'aria-label': `Media position: ${POSITION_LABELS[p]}`,
					title: POSITION_LABELS[p],
					disabled: this.disabled,
				}, el('span'));
				if (!this.disabled) b.addEventListener('click', () => this.set('p', this.own(this.current, 'p') === p ? null : p));
				buttons[p] = b;
				grid.append(b);
			}
			const note = el('span', { class: 'column-layout-field__note' });
			const section = this.section('Position', grid, note, 'p');
			return { key: 'p', label: 'Media position', group: grid, buttons, names: POSITION_LABELS, note, section };
		}

		/* ---------- Content width ruler (same markup and styles as Column Layout's) ---------- */

		buildWidth() {
			const track = el('div', { class: 'column-layout-field__track', role: 'slider', tabindex: this.disabled ? '-1' : '0', 'aria-valuemin': String(this.minW), 'aria-valuemax': String(this.maxW) });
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
					else this.set('w', this.resolve(bp, 'w').value);
				});
			}

			this.width = { track, bar, barText, toggle };
			return { section: this.section('Content width', track, toggle, 'w') };
		}

		clampW(w) {
			return Math.max(this.minW, Math.min(this.maxW, w));
		}

		drag(e, track) {
			if (e.button !== 0) return;
			e.preventDefault();
			track.focus();
			const rect = track.getBoundingClientRect();
			const setFrom = (x) => {
				const w = this.clampW(Math.round(((x - rect.left) / rect.width) * COLUMNS));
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
			const current = this.resolve(bp, 'w').value;
			const map = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: this.minW, End: this.maxW };
			if (e.key in map) {
				e.preventDefault();
				this.set('w', this.clampW(map[e.key]));
			} else if ((e.key === 'Delete' || e.key === 'Backspace') && this.own(bp, 'w') !== null) {
				e.preventDefault();
				this.set('w', null);
			}
		}

		/* ---------- Reset this tab / reset all, with undo (same as the other layout fields) ---------- */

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
			if (res.from === null) {
				if (res.follows) return `Default: follows phone order (${names[res.value]})`;
				return `Default: ${names[res.value] ?? res.value}`;
			}
			if (res.from === this.current) return 'Set here';
			return `From ${this.device(res.from).name}`;
		}

		/** Marks the button for the value in effect: filled if set here, dashed if inherited, outlined if default. */
		mark(choice) {
			const res = this.resolve(this.current, choice.key);
			const own = res.from === this.current;
			for (const [v, btn] of Object.entries(choice.buttons)) {
				btn.classList.remove('is-own', 'is-inherited', 'is-default');
				if (String(res.value) === v) btn.classList.add(own ? 'is-own' : res.from === null ? 'is-default' : 'is-inherited');
				btn.setAttribute('aria-pressed', String(own && String(res.value) === v));
			}
			choice.group.setAttribute('aria-label', `${choice.label} on ${this.device(this.current).name}`);
			choice.note.textContent = this.note(res, choice.names);
			choice.note.title = choice.note.textContent;
		}

		update() {
			const bp = this.current;
			const stacked = this.stacked(bp);

			// Tabs: selection, "sets something" dot, mini bar = content width and side (full width on phones)
			for (const b of this.bps) {
				const { tab, miniBar } = this.tabs[b];
				const selected = b === bp;
				tab.classList.toggle('is-selected', selected);
				tab.classList.toggle('is-set', !!this.value[b]);
				tab.setAttribute('aria-selected', String(selected));
				tab.tabIndex = selected ? 0 : -1;
				const w = this.stacked(b) ? { value: COLUMNS, from: b } : this.resolve(b, 'w');
				const side = this.stacked(b) ? 'left' : this.resolve(b, 's').value;
				miniBar.style.width = `${(w.value / COLUMNS) * 100}%`;
				miniBar.style.left = side === 'right' ? 'auto' : '0';
				miniBar.style.right = side === 'right' ? '0' : 'auto';
				miniBar.classList.toggle('is-inherited', !this.value[b]);
				const bits = [this.device(b).label];
				if (this.value[b]) bits.push('has settings');
				tab.setAttribute('aria-label', bits.join(', '));
			}
			this.panel.setAttribute('aria-labelledby', this.tabs[bp].tab.id);

			// Which controls apply on this tab: order only stacked; width, side and alignment only side by side
			this.orderSection.section.hidden = !stacked;
			for (const s of [this.widthSection, this.sideSection, this.alignSection]) s.section.hidden = stacked;

			if (stacked) {
				this.mark(this.orderSection);
			} else {
				const w = this.resolve(bp, 'w');
				const ownW = w.from === bp;
				this.width.bar.style.width = `calc(${(w.value / COLUMNS) * 100}% - 6px)`;
				this.width.bar.classList.toggle('is-inherited', !ownW);
				this.width.barText.textContent = `${widthLabel(w.value)} · media ${widthLabel(COLUMNS - w.value)}` + (w.from === null ? ' (default)' : '');
				this.width.track.setAttribute('aria-label', `Content width on ${this.device(bp).name}`);
				this.width.track.setAttribute('aria-valuenow', String(w.value));
				this.width.track.setAttribute('aria-valuetext', `${widthLabel(w.value)}${ownW ? '' : ', inherited'}`);
				this.width.toggle.textContent = ownW ? 'Inherit' : 'Override';
				this.mark(this.sideSection);
				this.mark(this.alignSection);
			}
			this.mark(this.frameSection);
			this.mark(this.positionSection);

			// Footer: resets only when there's something to reset; while undo is offered, only that
			const undoing = !this.footer.status.hidden;
			this.footer.resetTab.textContent = `Reset ${this.device(bp).name}`;
			this.footer.resetTab.hidden = undoing || !this.value[bp];
			this.footer.resetAll.hidden = undoing || !Object.keys(this.value).length;
			this.footer.footer.hidden = !undoing && this.footer.resetTab.hidden && this.footer.resetAll.hidden;
		}
	}

	window.Craft = window.Craft || {};
	window.Craft.SplitLayoutField = SplitLayoutField;
})();
