#!/usr/bin/env node
/**
 * COLOR SCHEME SWATCHES: generates one preview image (an SVG data URL) per color scheme defined in
 * src/css/app-theme-project.css and writes it into the matching option of each Button Box scheme field in
 * FIELD_HANDLES below: "Color Scheme" and "Page Header Color Scheme" (config/project/fields/<handle>--*.yaml).
 * Used by the color-scheme-swatches skill (SKILL.md next to this file).
 *
 * Each swatch is a 40×40 rounded tile (Button Box draws it at 48×48 in swatch view):
 *   - tile fill   = the scheme's --color-bg-primary
 *   - large "Aa"  = the scheme's --color-text
 *   - small "Link"= the scheme's --color-link
 *   - bottom bar  = the default button background (whatever .btn/.btn-standard uses in
 *                   src/css/components/button.css, resolved for that scheme; currently --color-link)
 *   - hairline border #c8ccd2 drawn last so it stays crisp and dark tiles stand out on the CP background
 *
 * Usage (run from the project root, on the host; it only reads/writes files, no DDEV needed):
 *   node .claude/skills/color-scheme-swatches/generate.mjs              # dry run: prints what would change
 *   node .claude/skills/color-scheme-swatches/generate.mjs --write      # writes the field YAML
 *   node .claude/skills/color-scheme-swatches/generate.mjs --write --add                # also adds options for
 *                                                                                       # schemes the field lacks
 *   node .claude/skills/color-scheme-swatches/generate.mjs --write --add --label color-theme-brand="Brand Mode"
 *   node .claude/skills/color-scheme-swatches/generate.mjs --preview out.html   # HTML page showing every swatch
 * After --write, apply it: `ddev mutagen sync && ddev craft project-config/apply`.
 *
 * Why text edits instead of a YAML library: Craft writes this file in a fixed format, and editing only the
 * imageUrl line (or appending one option block in the same format) keeps the diff minimal and needs no
 * dependency that might not be installed.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const THEME_FILES = ['src/css/app-theme-global.css', 'src/css/app-theme-project.css']; // where --color-* tokens live
const SCHEME_FILE = 'src/css/app-theme-project.css';   // where the .color-theme-* rules live
const BUTTON_FILE = 'src/css/components/button.css';   // default button style (.btn, .btn-standard)
const FIELD_DIR = 'config/project/fields';
// PAGE HEADER: the Page Header Color Scheme field was converted from Pickture to the same Button Box Visual Choice
// setup as Color Scheme, so both get the same swatches. Add any future scheme-picker field's handle here.
const FIELD_HANDLES = ['colorScheme', 'pageHeaderColorScheme'];
// Classes that are aliases for another scheme (same rule, required names), not schemes of their own.
const ALIAS_CLASSES = ['color-theme-default', 'color-theme-page-header-default'];
const BORDER = '#c8ccd2';

// ---- CLI flags ----
const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const ADD = args.includes('--add');
const previewIdx = args.indexOf('--preview');
const PREVIEW = previewIdx > -1 ? args[previewIdx + 1] : null;
const labels = {}; // --label color-theme-x="Label" (labels for options --add creates)
args.forEach((a, i) => {
  if (a === '--label' && args[i + 1]) {
    const [k, ...v] = args[i + 1].split('=');
    labels[k] = v.join('=').replace(/^["']|["']$/g, '');
  }
});

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

// ---- 1. Global color tokens: every `--name: value;` inside an @theme block ----
// Tailwind's @theme holds the palette (--color-white, --color-red-700…). Scheme rules point at these with var().
const tokens = {};
for (const f of THEME_FILES) {
  if (!fs.existsSync(path.join(ROOT, f))) continue;
  const css = stripComments(read(f));
  for (const m of css.matchAll(/@theme[^{]*\{([\s\S]*?)\n\}/g)) {
    for (const d of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) tokens[d[1]] = d[2].trim();
  }
}

// ---- 2. Schemes: rules whose selector list contains a .color-theme-* class ----
// The first non-alias class in the selector is the scheme's value (what the field stores, e.g. color-theme-light).
const schemes = [];
const schemeCss = stripComments(read(SCHEME_FILE));
for (const m of schemeCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const classes = [...m[1].matchAll(/\.(color-theme-[\w-]+)/g)].map(c => c[1]);
  if (!classes.length) continue;
  const value = classes.find(c => !ALIAS_CLASSES.includes(c));
  if (!value) continue;
  const vars = {};
  for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[d[1]] = d[2].trim();
  schemes.push({ value, vars });
}
if (!schemes.length) throw new Error(`No .color-theme-* rules found in ${SCHEME_FILE}`);

// ---- 3. Which variable the default button uses for its background ----
// Reads the first `background-color:` in the `.btn, .btn-standard {` rule; falls back to --color-link.
let buttonVar = '--color-link';
const btnRule = stripComments(read(BUTTON_FILE)).match(/\.btn\s*,\s*\.btn-standard\s*\{([\s\S]*?)(?:&|\})/);
const btnBg = btnRule && btnRule[1].match(/background-color\s*:\s*var\((--[\w-]+)\)/);
if (btnBg) buttonVar = btnBg[1];

// Resolves var(--x) chains: scheme vars first, then the global @theme tokens.
function resolve(value, scope, depth = 0) {
  if (depth > 10) throw new Error(`var() loop resolving ${value}`);
  return value.replace(/var\((--[\w-]+)(?:\s*,\s*([^)]+))?\)/g, (_, name, fallback) => {
    const next = scope[name] ?? tokens[name] ?? fallback;
    if (next === undefined) throw new Error(`Can't resolve ${name}`);
    return resolve(next.trim(), scope, depth + 1);
  });
}
const color = (scheme, name) => {
  const raw = scheme.vars[name];
  if (!raw) throw new Error(`${scheme.value} has no ${name}`);
  return resolve(raw, scheme.vars);
};

// ---- 4. Build the SVG and encode it like the hand-made Transparent swatch (quotes %27, # %23, spaces %20) ----
const font = `font-family='system-ui,-apple-system,sans-serif' text-anchor='middle' font-weight='600'`;
const svg = c =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'>` +
  `<rect x='.5' y='.5' width='39' height='39' rx='5' fill='${c.bg}'/>` +
  // bar: full width, 6 tall; its bottom corners follow the tile's rx=5 so it stays inside the rounded border
  `<path d='M.5 33.5h39v1a5 5 0 0 1-5 5h-29a5 5 0 0 1-5-5z' fill='${c.button}'/>` +
  `<text x='20' y='19' ${font} font-size='16' fill='${c.text}'>Aa</text>` +
  `<text x='20' y='29' ${font} font-size='8' fill='${c.link}'>Link</text>` +
  `<rect x='.5' y='.5' width='39' height='39' rx='5' fill='none' stroke='${BORDER}'/>` +
  `</svg>`;
const dataUrl = s =>
  'data:image/svg+xml,' + s.replace(/[<>#% "]/g, ch => encodeURIComponent(ch)).replace(/'/g, '%27');

const swatches = schemes.map(s => {
  const c = {
    bg: color(s, '--color-bg-primary'),
    text: color(s, '--color-text'),
    link: color(s, '--color-link'),
    button: color(s, buttonVar),
  };
  return { ...s, colors: c, url: dataUrl(svg(c)) };
});

// ---- 5. Update each field's YAML ----
// Same swatches for every field in FIELD_HANDLES (see the top of the file); each field is matched on option values.
console.log(`Default button background: ${buttonVar}`);
for (const s of swatches) console.log(`  .${s.value}: bg ${s.colors.bg}, text ${s.colors.text}, link ${s.colors.link}, button ${s.colors.button}`);

const yamlStr = v => `'${String(v).replace(/'/g, "''")}'`;
const valueOf = b => (b.match(/- value\n\s+- '?([^'\n]*)'?/) || [])[1];

for (const handle of FIELD_HANDLES) {
  const fieldFile = fs.readdirSync(path.join(ROOT, FIELD_DIR)).find(f => f.startsWith(`${handle}--`));
  if (!fieldFile) throw new Error(`No ${FIELD_DIR}/${handle}--*.yaml`);
  const fieldPath = path.join(FIELD_DIR, fieldFile);
  const yaml = read(fieldPath);
  if (!/type: verbb\\buttonbox\\fields\\VisualChoice/.test(yaml)) {
    throw new Error(`${fieldPath} is not a Button Box Visual Choice field`);
  }

  // Craft writes each option as an `__assoc__` list of [key, value] pairs. Split the options list into blocks.
  const optStart = yaml.indexOf('\n  options:\n');
  const optEnd = yaml.slice(optStart + 1).search(/\n  [a-zA-Z]/) + optStart + 1; // next top-level settings key
  const optionsText = yaml.slice(optStart, optEnd);
  const blocks = optionsText.split(/(?=\n    -\n      __assoc__:)/).slice(1); // first chunk is the "options:" line

  const report = [];
  const newBlocks = blocks.map(b => {
    const v = valueOf(b);
    const sw = swatches.find(s => s.value === v);
    if (!sw) { report.push(`  keep   ${v} (no matching .${v} rule in ${SCHEME_FILE}; left unchanged)`); return b; }
    // Set the option to an image visual with the generated URL.
    const nb = b
      .replace(/(- visualType\n\s+- ).*/, `$1image`)
      .replace(/(- imageUrl\n\s+- ).*/, `$1${yamlStr(sw.url)}`);
    report.push(`  ${nb === b ? 'same  ' : 'update'} ${v}`);
    return nb;
  });

  const missing = swatches.filter(s => !blocks.some(b => valueOf(b) === s.value));
  for (const s of missing) {
    if (!ADD) { report.push(`  MISSING ${s.value} (scheme has no field option; rerun with --add to create it)`); continue; }
    // Default label: "color-theme-high-contrast" → "High Contrast Mode" (override with --label).
    const label = labels[s.value] ||
      s.value.replace(/^color-theme-/, '').split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') + ' Mode';
    const pairs = [['label', yamlStr(label)], ['value', s.value], ['description', "''"], ['visualType', 'image'],
      ['icon', "''"], ['imageUrl', yamlStr(s.url)], ['imageAlt', "''"], ['surfaceValue', "''"],
      ['surfaceSecondary', "''"], ['surfaceAngle', "''"], ['category', "''"], ['explanation', "''"],
      ['default', "''"], ['disabled', "''"]];
    newBlocks.push('\n    -\n      __assoc__:' + pairs.map(([k, v]) => `\n        -\n          - ${k}\n          - ${v}`).join(''));
    report.push(`  add    ${s.value} as "${label}"`);
  }

  const newYaml = yaml.slice(0, optStart) + optionsText.split(/(?=\n    -\n      __assoc__:)/)[0] + newBlocks.join('') + yaml.slice(optEnd);

  console.log(`\n${fieldPath}:`);
  console.log(report.join('\n'));
  if (WRITE) {
    if (newYaml !== yaml) {
      fs.writeFileSync(path.join(ROOT, fieldPath), newYaml);
      console.log('  Written.');
    } else {
      console.log('  No changes needed.');
    }
  } else {
    console.log(`  Dry run${newYaml !== yaml ? ' (changes pending)' : ' (already up to date)'}.`);
  }
}
console.log(WRITE
  ? '\nApply with: ddev mutagen sync && ddev craft project-config/apply'
  : '\nAdd --write to save.');

// ---- 6. Optional preview page ----
if (PREVIEW) {
  const cells = swatches.map(s =>
    `<figure><img src="${s.url}" width="48" height="48" alt=""><img src="${s.url}" width="160" height="160" alt="">` +
    `<figcaption>${s.value}</figcaption></figure>`).join('');
  fs.writeFileSync(PREVIEW, `<!doctype html><meta charset="utf-8"><title>Color Scheme Swatches</title>` +
    `<style>body{font:13px system-ui;margin:24px;background:#f3f5f7}figure{display:inline-flex;flex-direction:column;` +
    `align-items:center;gap:10px;margin:0 40px 24px 0}</style>${cells}`);
  console.log(`Preview: ${PREVIEW}`);
}
