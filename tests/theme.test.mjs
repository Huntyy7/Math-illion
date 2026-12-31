import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEME_KEY, getTheme } from '../js/theme.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('css/components.css');
const list = (block) => new Map([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
const light = list(css.match(/:root,\n\.visual-tile-graphic[^{]*\{([^}]+)\}/)[1]);
const dark = list(css.match(/:root\[data-theme='dark'\] \{([^}]+)\}/)[1]);

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test('every colour that changes has a light and a dark version', () => {
  assert.deepEqual([...light.keys()].filter((name) => !dark.has(name)), []);
  for (const [, name] of css.matchAll(/var\((--(?:grey|pink|gold|green|edge|veil|ink|slate|red|blue|purple|brown|crimson)-[\w-]+)/g)) {
    assert.ok(light.has(name), `${name} isn't defined`);
  }
});

test('text is easy to read in both modes', () => {
  for (const [mode, colours] of Object.entries({ light, dark })) {
    for (const [name, colour] of colours) {
      if (!/^--text|-text$/.test(name)) continue;
      const ratio = contrast(colour, colours.get('--surface'));
      assert.ok(ratio >= 4.5, `${name} in ${mode} mode: ${ratio.toFixed(2)}`);
    }
  }
});

test('both pages apply a saved dark mode before their styles load', () => {
  for (const page of ['index.html', 'privacy.html']) {
    const html = read(page);
    const at = html.indexOf(`localStorage.getItem('${THEME_KEY}') === 'dark'`);
    assert.ok(at > 0 && at < html.indexOf('<link rel="stylesheet"'), page);
  }
});

test('the game is light unless dark was chosen', () => {
  assert.equal(getTheme({ dataset: {} }), 'light');
  assert.equal(getTheme({ dataset: { theme: 'dark' } }), 'dark');
});

test('tapping quickly twice never zooms in, on any page', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.match(read('css/theme.css'), /\n\* \{\n  touch-action: manipulation;\n\}/);
  const others = `${read('css/theme.css')}${read('css/components.css')}`.match(/touch-action: (?!manipulation)[^;]+/g);
  assert.equal(others, null);
});
