import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from './helpers.mjs';
import { renderVisualGridHunt } from '../js/renderers.js';

const tiles = questions.filter((q) => q.type === 'visual_grid_hunt')
  .flatMap((q) => q.tiles.map((tile) => ({ name: `${q.id} ${tile.id}`, html: renderVisualGridHunt([tile], q) })));

test('picture tiles never leave text height to the browser, as Safari would lift the curly letters', () => {
  assert.ok(tiles.length > 100);
  for (const { name, html } of tiles) {
    assert.doesNotMatch(html, /dominant-baseline|alignment-baseline|baseline-shift/, name);
    assert.doesNotMatch(html, /NaN|undefined/, name);
  }
});
