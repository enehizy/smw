// "Photo framing" field for Sveltia CMS (widget: framing in src/lib/server/cms/config.yml).
// Shows the photo uploaded next to it: tap or drag on the photo to mark the part that must stay in
// view, and use the slider to zoom in. Saves one short value, "zoom x y" (e.g. "150 40 20"), which
// src/lib/content.ts reads. The uploaded photo itself is never changed.
// `createClass` and `h` (React) are provided by Sveltia.

const { CMS, createClass, h } = window;

const clamp = (n, min, max, fallback) =>
	Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;

const normal = (zoom, x, y) => ({
	zoom: clamp(Number(zoom), 100, 300, 100),
	x: clamp(Number(x), 0, 100, 50),
	y: clamp(Number(y), 0, 100, 50)
});

/** Reads "150 40 20", or the older { zoom, x, y } object. */
const parse = (value) => {
	if (value && typeof value === 'object') {
		const v = value.toJS ? value.toJS() : value;
		return normal(v.zoom, v.x, v.y);
	}
	if (typeof value === 'string' && value.trim()) {
		const [zoom, x, y] = value.trim().split(/\s+/);
		return normal(zoom, x, y);
	}
	return normal();
};

const format = ({ zoom, x, y }) => `${zoom} ${x} ${y}`;

/**
 * The photo this field frames: "photo" for "photoFraming", "backgroundImage" for
 * "backgroundFraming". An artist's home page photo falls back to the portrait, as on the site.
 */
const photoFor = (data, name) => {
	const base = name.replace(/Framing$/, '');
	const keys = [base, `${base}Image`];
	const queue = [data];
	while (queue.length) {
		const item = queue.shift();
		if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
		if (name in item || keys.some((k) => k in item)) {
			const key = keys.find((k) => typeof item[k] === 'string' && item[k]);
			if (key) return item[key];
			return base === 'banner' && typeof item.portrait === 'string' ? item.portrait : '';
		}
		queue.push(...Object.values(item));
	}
	return '';
};

const colors = {
	accent: 'var(--sui-primary-accent-color, #b71c2c)',
	line: 'var(--sui-secondary-border-color, #ccc)',
	muted: 'var(--sui-secondary-foreground-color, #777)'
};

const FramingControl = createClass({
	update(next) {
		this.props.onChange(format({ ...parse(this.props.value), ...next }));
	},

	pointAt(event) {
		const box = this.box?.getBoundingClientRect();
		if (!box?.width) return;
		this.update(
			normal(
				parse(this.props.value).zoom,
				((event.clientX - box.left) / box.width) * 100,
				((event.clientY - box.top) / box.height) * 100
			)
		);
	},

	onPointerDown(event) {
		event.preventDefault();
		event.currentTarget.setPointerCapture?.(event.pointerId);
		this.pointAt(event);
	},

	onPointerMove(event) {
		if (event.buttons) this.pointAt(event);
	},

	onKeyDown(event) {
		const { x, y, zoom } = parse(this.props.value);
		const step = event.shiftKey ? 10 : 5;
		const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
		const move = moves[event.key];
		if (!move) return;
		event.preventDefault();
		this.update(normal(zoom, x + move[0], y + move[1]));
	},

	render() {
		const { value, entry, getAsset, field, forID } = this.props;
		const { zoom, x, y } = parse(value);
		const name = (field?.get ? field.get('name') : field?.name) || '';
		const raw = entry?.get?.('data');
		const path = photoFor(raw?.toJS ? raw.toJS() : raw || {}, name);
		const asset = path && getAsset ? getAsset(path) : null;
		const src = asset ? String(asset.url || asset) : path;

		if (!src) {
			return h('p', { style: { margin: 0, color: colors.muted } }, 'Upload a photo above first, then frame it here.');
		}

		// Roughly what stays in view when zoomed (for a frame shaped like the photo).
		const shown = 100 / (zoom / 100);
		const view = {
			left: `${x * (1 - 100 / zoom)}%`,
			top: `${y * (1 - 100 / zoom)}%`,
			width: `${shown}%`,
			height: `${shown}%`
		};

		return h(
			'div',
			{ style: { display: 'grid', justifyItems: 'start', gap: '10px', maxWidth: '360px' } },
			h(
				'div',
				{
					ref: (el) => (this.box = el),
					role: 'slider',
					tabIndex: 0,
					'aria-label': 'Part of the photo to keep in view',
					'aria-valuetext': `${x}% from the left, ${y}% from the top`,
					onPointerDown: this.onPointerDown,
					onPointerMove: this.onPointerMove,
					onKeyDown: this.onKeyDown,
					// Sized to the photo, so a tap lines up with the same spot on it.
					style: {
						position: 'relative',
						display: 'inline-block',
						maxWidth: '100%',
						overflow: 'hidden',
						borderRadius: '8px',
						border: `1px solid ${colors.line}`,
						cursor: 'crosshair',
						touchAction: 'none',
						userSelect: 'none',
						lineHeight: 0
					}
				},
				h('img', {
					src,
					alt: '',
					draggable: false,
					style: { display: 'block', width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '320px' }
				}),
				zoom > 100 &&
					h('span', {
						'aria-hidden': true,
						style: {
							position: 'absolute',
							...view,
							border: '2px dashed #fff',
							boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.45)',
							pointerEvents: 'none'
						}
					}),
				h('span', {
					'aria-hidden': true,
					style: {
						position: 'absolute',
						left: `${x}%`,
						top: `${y}%`,
						width: '22px',
						height: '22px',
						marginLeft: '-11px',
						marginTop: '-11px',
						borderRadius: '50%',
						border: '3px solid #fff',
						background: colors.accent,
						boxShadow: '0 1px 4px rgb(0 0 0 / 0.5)',
						pointerEvents: 'none'
					}
				})
			),
			h(
				'label',
				{ htmlFor: forID, style: { display: 'flex', alignItems: 'center', gap: '10px', justifySelf: 'stretch' } },
				h('span', null, 'Zoom'),
				h('input', {
					id: forID,
					type: 'range',
					min: 100,
					max: 300,
					step: 5,
					value: zoom,
					onChange: (e) => this.update({ zoom: Number(e.target.value) }),
					style: { flex: 1, accentColor: colors.accent }
				}),
				h('span', { style: { minWidth: '3.5em', textAlign: 'right' } }, `${zoom}%`)
			),
			h(
				'div',
				{ style: { display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifySelf: 'stretch' } },
				h(
					'span',
					{ style: { flex: 1, fontSize: '13px', color: colors.muted } },
					'Tap or drag on the photo to choose the part that stays in view.'
				),
				h(
					'button',
					{
						type: 'button',
						onClick: () => this.props.onChange(''),
						disabled: zoom === 100 && x === 50 && y === 50,
						style: {
							padding: '4px 12px',
							borderRadius: '6px',
							border: `1px solid ${colors.line}`,
							background: 'transparent',
							color: 'inherit',
							cursor: 'pointer'
						}
					},
					'Reset'
				)
			)
		);
	}
});

if (CMS && createClass && h) CMS.registerFieldType('framing', FramingControl);
