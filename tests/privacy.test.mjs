import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const pages = readdirSync(root).filter((name) => name.endsWith('.html'));

test('pages load nothing from other sites, and every file they load exists', () => {
  for (const page of pages) {
    const html = read(page);
    const loaded = [
      ...html.matchAll(/<link\b[^>]*\bhref="([^"]+)"/g),
      ...html.matchAll(/<(?:script|img|iframe)\b[^>]*\bsrc="([^"]+)"/g)
    ].map((m) => m[1]);
    assert.ok(loaded.length > 0, page);
    for (const path of loaded) {
      assert.doesNotMatch(path, /^(?:[a-z]+:)?\/\//i, `${page} loads ${path}`);
      assert.ok(existsSync(new URL(path, root)), `${page} needs ${path}`);
    }
  }
});

test('stylesheets load nothing from other sites, and their fonts exist', () => {
  for (const sheet of ['css/theme.css', 'css/components.css', 'lib/katex/katex.min.css']) {
    const css = read(sheet);
    assert.doesNotMatch(css, /@import/, sheet);
    for (const [, path] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (/^(?:data:|#)/.test(path)) continue;
      assert.doesNotMatch(path, /^(?:[a-z]+:)?\/\//i, `${sheet} loads ${path}`);
      assert.ok(existsSync(new URL(path, new URL(sheet, root))), `${sheet} needs ${path}`);
    }
  }
});

test('the privacy notice is linked from the game and has its key details', () => {
  assert.equal(read('js/renderers.js').split('href="privacy.html"').length - 1, 2);
  const notice = read('privacy.html');
  for (const detail of ['Jordan Hunt', 'obsurd.support@gmail.com', 'right to object', 'If you report a bug', 'ico.org.uk/make-a-complaint']) {
    assert.ok(notice.includes(detail), detail);
  }
  assert.doesNotMatch(notice.replace(/<script>[\s\S]*?<\/script>/g, ''), /\[[^\]]+\]/, 'unfilled placeholder');
});
